// REST polling only — MQTT live streaming is handled browser-side in OpenF1Panel.tsx
import type {
	AppState,
	DeepPartial,
	TrackStatus,
} from "../../client/shared/types";
import { log } from "../logger";
import type { StateManager } from "../state/StateManager";
import {
	bestLapPerDriver,
	buildDrivers,
	flagToTrackStatus,
	lastLapPerDriver,
	latestPerDriver,
	latestStintPerDriver,
	openf1SessionToInfo,
	rcMessageFromOpenF1,
} from "./openf1-transform";
import type {
	OpenF1Config,
	OpenF1Driver,
	OpenF1Interval,
	OpenF1Lap,
	OpenF1Position,
	OpenF1RaceControl,
	OpenF1Session,
	OpenF1Status,
	OpenF1Stint,
} from "./openf1-types";

const DEFAULT_API_BASE = "https://api.openf1.org/v1";
const DEFAULT_TOKEN_URL = "https://api.openf1.org/token";

export class OpenF1Connector {
	private pollTimer: ReturnType<typeof setInterval> | null = null;
	private _polling = false;
	private accessToken: string | null = null;
	private tokenRefreshTimer: ReturnType<typeof setTimeout> | null = null;
	private runEpoch = 0;
	private pollInFlight = false;

	private sessionKey: number | null = null;
	private sessionInfo: OpenF1Session | null = null;
	private drivers: OpenF1Driver[] = [];
	private stints: OpenF1Stint[] = [];
	private laps: OpenF1Lap[] = [];
	private seenRcIds = new Set<string>();
	private lastPollAt: number | null = null;
	private error: string | null = null;

	config: OpenF1Config = {
		apiBase: DEFAULT_API_BASE,
		tokenUrl: DEFAULT_TOKEN_URL,
		pollIntervalMs: 5000,
		sessionKey: "latest",
		autoApply: true,
		email: "",
		password: "",
	};

	constructor(private sm: StateManager) {}

	get polling(): boolean {
		return this._polling;
	}

	get status(): OpenF1Status {
		return {
			polling: this._polling,
			config: {
				...this.config,
				password: this.config.password ? "••••••" : "",
			},
			sessionKey: this.sessionKey,
			sessionName: this.sessionInfo?.session_name ?? null,
			trackName: this.sessionInfo
				? `${this.sessionInfo.location} – ${this.sessionInfo.circuit_short_name}`
				: null,
			year: this.sessionInfo?.year ?? null,
			driverCount: this.drivers.length,
			lastPollAt: this.lastPollAt,
			error: this.error,
		};
	}

	/** Fetch an OAuth2 token and return it, for use by external callers (e.g. browser token proxy). */
	async fetchToken(): Promise<{
		access_token: string;
		expires_in: number;
	} | null> {
		try {
			const params = new URLSearchParams();
			params.append("username", this.config.email);
			params.append("password", this.config.password);
			const res = await fetch(this.config.tokenUrl, {
				method: "POST",
				headers: {
					"Content-Type": "application/x-www-form-urlencoded",
				},
				body: params,
			});
			if (!res.ok) {
				this.error = `Token fetch failed: HTTP ${res.status}`;
				log.warn("OpenF1Connector: token fetch failed", {
					status: res.status,
				});
				return null;
			}
			const data = (await res.json()) as {
				access_token: string;
				expires_in: number;
			};
			log.info("OpenF1Connector: token obtained", {
				expiresIn: data.expires_in,
			});
			return data;
		} catch (err) {
			this.error = `Token fetch error: ${String(err)}`;
			log.warn("OpenF1Connector: token fetch error", {
				err: String(err),
			});
			return null;
		}
	}

	start(): void {
		this.stop();
		this.error = null;
		const epoch = this.runEpoch;
		this._startPoll(epoch).catch((err) => {
			if (this.runEpoch !== epoch) return;
			this.error = String(err);
			log.warn("OpenF1Connector: start failed", { err: String(err) });
		});
	}

	stop(): void {
		this.runEpoch++;
		if (this.pollTimer !== null) {
			clearInterval(this.pollTimer);
			this.pollTimer = null;
		}
		if (this.tokenRefreshTimer !== null) {
			clearTimeout(this.tokenRefreshTimer);
			this.tokenRefreshTimer = null;
		}
		this._polling = false;
		this.pollInFlight = false;
		log.info("OpenF1Connector: stopped");
	}

	destroy(): void {
		this.stop();
	}

	private async _startPoll(epoch: number): Promise<void> {
		if (this.config.email && this.config.password) {
			log.info("OpenF1Connector: fetching token for REST polling");
			const data = await this.fetchToken();
			if (this.runEpoch !== epoch) return;
			if (!data) return;
			this.accessToken = data.access_token;
			this._scheduleTokenRefresh(data.expires_in, epoch);
		}

		if (this.runEpoch !== epoch) return;
		this._polling = true;
		this.sessionKey = null;
		this.sessionInfo = null;
		this.drivers = [];
		this.stints = [];
		this.laps = [];
		this.seenRcIds.clear();

		log.info("OpenF1Connector: REST polling started", {
			sessionKey: this.config.sessionKey,
		});

		const runPoll = () => {
			if (this.pollInFlight || this.runEpoch !== epoch) return;
			this.pollInFlight = true;
			this._poll(epoch)
				.catch((err) => {
					if (this.runEpoch !== epoch) return;
					this.error = String(err);
					log.warn("OpenF1Connector: poll failed", {
						err: String(err),
					});
				})
				.finally(() => {
					if (this.runEpoch === epoch) this.pollInFlight = false;
				});
		};

		runPoll();
		this.pollTimer = setInterval(runPoll, this.config.pollIntervalMs);
	}

	private async _get<T>(path: string): Promise<T> {
		const url = `${this.config.apiBase}${path}`;
		const headers: Record<string, string> = {};
		if (this.accessToken)
			headers.Authorization = `Bearer ${this.accessToken}`;
		const res = await fetch(url, { headers });
		if (!res.ok) throw new Error(`OpenF1 ${path} → HTTP ${res.status}`);
		return res.json() as Promise<T>;
	}

	private async _poll(epoch: number): Promise<void> {
		const skParam =
			this.config.sessionKey === "latest"
				? "latest"
				: String(this.config.sessionKey);

		const sessions = await this._get<OpenF1Session[]>(
			`/sessions?session_key=${skParam}`,
		);
		if (this.runEpoch !== epoch) return;
		const session = sessions[sessions.length - 1] ?? null;
		if (!session) {
			this.error = "No session data returned";
			return;
		}
		this.error = null;

		const sessionChanged = session.session_key !== this.sessionKey;
		this.sessionKey = session.session_key;
		this.sessionInfo = session;
		const sKey = session.session_key;

		if (sessionChanged) {
			log.info("OpenF1Connector: session changed", {
				key: sKey,
				name: session.session_name,
			});
			this.drivers = [];
			this.stints = [];
			this.laps = [];
			this.seenRcIds.clear();

			const [drivers, stints, laps] = await Promise.all([
				this._get<OpenF1Driver[]>(`/drivers?session_key=${sKey}`),
				this._get<OpenF1Stint[]>(`/stints?session_key=${sKey}`),
				this._get<OpenF1Lap[]>(`/laps?session_key=${sKey}`),
			]);
			this.drivers = drivers;
			this.stints = stints;
			this.laps = laps;
		} else {
			const [stints, laps] = await Promise.all([
				this._get<OpenF1Stint[]>(`/stints?session_key=${sKey}`),
				this._get<OpenF1Lap[]>(`/laps?session_key=${sKey}`),
			]);
			this.stints = stints;
			this.laps = laps;
		}

		const [positions, intervals, rcMsgs] = await Promise.all([
			this._get<OpenF1Position[]>(`/position?session_key=${sKey}`),
			this._get<OpenF1Interval[]>(`/intervals?session_key=${sKey}`),
			this._get<OpenF1RaceControl[]>(`/race_control?session_key=${sKey}`),
		]);
		if (this.runEpoch !== epoch) return;

		this.lastPollAt = Date.now();

		if (!this.config.autoApply || this.drivers.length === 0) return;

		const latestPositions = latestPerDriver(positions);
		const latestIntervals = latestPerDriver(intervals);
		const latestStints = latestStintPerDriver(this.stints);
		const bestLaps = bestLapPerDriver(this.laps);
		const lastLaps = lastLapPerDriver(this.laps);

		const drivers = buildDrivers(
			this.drivers,
			latestPositions,
			latestIntervals,
			latestStints,
			this.stints,
			bestLaps,
			lastLaps,
		);

		let trackStatus: TrackStatus = "green";
		const flagMsgs = rcMsgs.filter((m) => m.category === "Flag" && m.flag);
		const latestFlag = flagMsgs[flagMsgs.length - 1];
		if (latestFlag) trackStatus = flagToTrackStatus(latestFlag.flag);

		const scMsgs = rcMsgs.filter((m) => m.category === "SafetyCar");
		const latestSc = scMsgs[scMsgs.length - 1];
		if (latestSc && (!latestFlag || latestSc.date >= latestFlag.date)) {
			const scMsg = latestSc.message?.toUpperCase() ?? "";
			if (scMsg.includes("VIRTUAL SAFETY CAR ENDING"))
				trackStatus = "vsc_ending";
			else if (scMsg.includes("VIRTUAL SAFETY CAR")) trackStatus = "vsc";
			else if (scMsg.includes("IN THIS LAP"))
				trackStatus = "safety_car_ending";
			else if (scMsg.includes("DEPLOYED")) trackStatus = "safety_car";
		}

		const newRc = rcMsgs
			.filter((m) => {
				const key = `${m.date}-${m.message}`;
				if (this.seenRcIds.has(key)) return false;
				this.seenRcIds.add(key);
				return true;
			})
			.map(rcMessageFromOpenF1);

		const maxLap =
			this.laps.length > 0
				? Math.max(...this.laps.map((l) => l.lap_number))
				: null;

		const sessionInfo = openf1SessionToInfo(session);
		const patch: DeepPartial<AppState> = {
			session: { ...sessionInfo, lap: maxLap },
			drivers,
			trackStatus,
			...(sessionChanged
				? {
						graphics: {
							tower: {
								ranking:
									sessionInfo.type === "laps"
										? "distance"
										: "laptime",
							},
						},
					}
				: {}),
		};
		if (newRc.length > 0) patch.raceControl = newRc;

		this.sm.patch(patch);
		log.debug("OpenF1Connector: poll state applied", {
			drivers: drivers.length,
			lap: maxLap,
			trackStatus,
		});
	}

	private _scheduleTokenRefresh(expiresIn: number, epoch: number): void {
		if (this.tokenRefreshTimer !== null)
			clearTimeout(this.tokenRefreshTimer);
		const refreshInMs = Math.max(60_000, (expiresIn - 120) * 1000);
		this.tokenRefreshTimer = setTimeout(async () => {
			if (this.runEpoch !== epoch) return;
			log.info("OpenF1Connector: refreshing token");
			const data = await this.fetchToken();
			if (this.runEpoch !== epoch) return;
			if (data) {
				this.accessToken = data.access_token;
				this._scheduleTokenRefresh(data.expires_in, epoch);
			}
		}, refreshInMs);
	}
}
