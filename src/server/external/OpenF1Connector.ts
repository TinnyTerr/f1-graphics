import mqtt from "mqtt";
import type { MqttClient } from "mqtt";
import type { AppState, DeepPartial, TrackStatus } from "../../client/shared/types";
import { log } from "../logger";
import type { StateManager } from "../state/StateManager";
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

const DEFAULT_API_BASE = "https://api.openf1.org/v1";
const DEFAULT_MQTT_URL = "wss://mqtt.openf1.org:8084/mqtt";
const DEFAULT_TOKEN_URL = "https://api.openf1.org/token";

const MQTT_TOPICS = [
	"v1/sessions",
	"v1/drivers",
	"v1/position",
	"v1/intervals",
	"v1/laps",
	"v1/stints",
	"v1/race_control",
] as const;

interface LiveState {
	sessionKey: number | null;
	sessionInfo: OpenF1Session | null;
	drivers: Map<number, OpenF1Driver>;
	positions: Map<number, OpenF1Position>;
	intervals: Map<number, OpenF1Interval>;
	lastLaps: Map<number, OpenF1Lap>;
	bestLaps: Map<number, OpenF1Lap>;
	stints: Map<number, OpenF1Stint>;
	seenRcIds: Set<string>;
}

function emptyLiveState(): LiveState {
	return {
		sessionKey: null,
		sessionInfo: null,
		drivers: new Map(),
		positions: new Map(),
		intervals: new Map(),
		lastLaps: new Map(),
		bestLaps: new Map(),
		stints: new Map(),
		seenRcIds: new Set(),
	};
}

export class OpenF1Connector {
	private _mode: "idle" | "mqtt" | "poll" = "idle";
	private mqttClient: MqttClient | null = null;
	private pollTimer: ReturnType<typeof setInterval> | null = null;
	private tokenRefreshTimer: ReturnType<typeof setTimeout> | null = null;
	private rebuildTimer: ReturnType<typeof setTimeout> | null = null;
	private accessToken: string | null = null;
	private live: LiveState = emptyLiveState();

	// REST poll mode state
	private pollSessionKey: number | null = null;
	private pollSessionInfo: OpenF1Session | null = null;
	private pollDrivers: OpenF1Driver[] = [];
	private pollStints: OpenF1Stint[] = [];
	private pollLaps: OpenF1Lap[] = [];
	private pollSeenRcIds = new Set<string>();
	private lastPollAt: number | null = null;

	private error: string | null = null;

	config: OpenF1Config = {
		apiBase: DEFAULT_API_BASE,
		mqttUrl: DEFAULT_MQTT_URL,
		tokenUrl: DEFAULT_TOKEN_URL,
		pollIntervalMs: 5000,
		sessionKey: "latest",
		autoApply: true,
		email: "",
		password: "",
	};

	constructor(private sm: StateManager) {}

	get mode(): "idle" | "mqtt" | "poll" {
		return this._mode;
	}

	get status(): OpenF1Status {
		const s = this.live;
		const sessionInfo = this._mode === "mqtt" ? s.sessionInfo : this.pollSessionInfo;
		const sessionKey = this._mode === "mqtt" ? s.sessionKey : this.pollSessionKey;
		const driverCount =
			this._mode === "mqtt" ? s.drivers.size : this.pollDrivers.length;

		return {
			mode: this._mode,
			mqttConnected: this.mqttClient?.connected ?? false,
			config: { ...this.config, password: this.config.password ? "••••••" : "" },
			sessionKey,
			sessionName: sessionInfo?.session_name ?? null,
			trackName: sessionInfo
				? `${sessionInfo.location} – ${sessionInfo.circuit_short_name}`
				: null,
			year: sessionInfo?.year ?? null,
			driverCount,
			lastPollAt: this.lastPollAt,
			error: this.error,
		};
	}

	start(): void {
		this.stop();
		this.error = null;
		if (this.config.email && this.config.password) {
			this._startMqtt();
		} else {
			this._startPoll();
		}
	}

	stop(): void {
		this._stopMqtt();
		this._stopPoll();
		this._mode = "idle";
		log.info("OpenF1Connector: stopped");
	}

	destroy(): void {
		this.stop();
	}

	// ── MQTT mode ────────────────────────────────────────────────────────────

	private async _startMqtt(): Promise<void> {
		log.info("OpenF1Connector: fetching token", { tokenUrl: this.config.tokenUrl });
		const token = await this._fetchToken();
		if (!token) return; // error already set in _fetchToken
		this.accessToken = token;
		this._connectMqtt();
	}

	private _connectMqtt(): void {
		this._mode = "mqtt";
		this.live = emptyLiveState();

		const client = mqtt.connect(this.config.mqttUrl, {
			username: this.config.email,
			password: this.accessToken!,
			reconnectPeriod: 5000,
			connectTimeout: 15000,
		});
		this.mqttClient = client;

		client.on("connect", () => {
			log.info("OpenF1Connector: MQTT connected");
			this.error = null;
			for (const topic of MQTT_TOPICS) {
				client.subscribe(topic, (err) => {
					if (err)
						log.warn("OpenF1Connector: subscribe failed", {
							topic,
							err: String(err),
						});
				});
			}
		});

		client.on("message", (topic: string, payload: Buffer) => {
			try {
				const msg = JSON.parse(payload.toString()) as Record<string, unknown>;
				this._handleMqttMessage(topic, msg);
			} catch (err) {
				log.warn("OpenF1Connector: MQTT message parse error", {
					err: String(err),
				});
			}
		});

		client.on("error", (err: Error) => {
			log.warn("OpenF1Connector: MQTT error", { err: String(err) });
			this.error = String(err);
		});

		client.on("close", () => {
			log.info("OpenF1Connector: MQTT connection closed");
		});

		client.on("reconnect", () => {
			log.info("OpenF1Connector: MQTT reconnecting…");
		});
	}

	private _stopMqtt(): void {
		if (this.mqttClient) {
			this.mqttClient.end(true);
			this.mqttClient = null;
		}
		if (this.tokenRefreshTimer !== null) {
			clearTimeout(this.tokenRefreshTimer);
			this.tokenRefreshTimer = null;
		}
		if (this.rebuildTimer !== null) {
			clearTimeout(this.rebuildTimer);
			this.rebuildTimer = null;
		}
	}

	private _handleMqttMessage(topic: string, msg: Record<string, unknown>): void {
		const msgSessionKey = msg.session_key as number | undefined;

		// Session filter for non-"latest" mode
		if (
			this.config.sessionKey !== "latest" &&
			msgSessionKey !== this.config.sessionKey
		)
			return;

		if (topic === "v1/sessions") {
			const session = msg as unknown as OpenF1Session;
			if (session.session_key !== this.live.sessionKey) {
				log.info("OpenF1Connector: MQTT session changed", {
					key: session.session_key,
					name: session.session_name,
				});
				this.live = emptyLiveState();
				this.live.sessionKey = session.session_key;
			}
			this.live.sessionInfo = session;
			this._scheduleBuild();
			return;
		}

		// After session detection, skip messages not for our session
		if (
			this.config.sessionKey === "latest" &&
			this.live.sessionKey !== null &&
			msgSessionKey !== this.live.sessionKey
		)
			return;

		switch (topic) {
			case "v1/drivers": {
				const d = msg as unknown as OpenF1Driver;
				this.live.drivers.set(d.driver_number, d);
				break;
			}

			case "v1/position": {
				const p = msg as unknown as OpenF1Position;
				const existing = this.live.positions.get(p.driver_number);
				if (!existing || p.date > existing.date)
					this.live.positions.set(p.driver_number, p);
				break;
			}

			case "v1/intervals": {
				const i = msg as unknown as OpenF1Interval;
				const existing = this.live.intervals.get(i.driver_number);
				if (!existing || i.date > existing.date)
					this.live.intervals.set(i.driver_number, i);
				break;
			}

			case "v1/laps": {
				const l = msg as unknown as OpenF1Lap;
				if (l.lap_duration !== null && !l.is_pit_out_lap) {
					const existingLast = this.live.lastLaps.get(l.driver_number);
					if (!existingLast || l.lap_number > existingLast.lap_number)
						this.live.lastLaps.set(l.driver_number, l);
					const existingBest = this.live.bestLaps.get(l.driver_number);
					if (!existingBest?.lap_duration || l.lap_duration < existingBest.lap_duration)
						this.live.bestLaps.set(l.driver_number, l);
				}
				break;
			}

			case "v1/stints": {
				const s = msg as unknown as OpenF1Stint;
				const existing = this.live.stints.get(s.driver_number);
				if (!existing || s.stint_number >= existing.stint_number)
					this.live.stints.set(s.driver_number, s);
				break;
			}

			case "v1/race_control": {
				const rc = msg as unknown as OpenF1RaceControl;
				const key = `${rc.date}-${rc.message}`;
				if (!this.live.seenRcIds.has(key)) {
					this.live.seenRcIds.add(key);
					if (this.config.autoApply) {
						this.sm.patch({ raceControl: [rcMessageFromOpenF1(rc)] });
						if (rc.category === "Flag" && rc.flag)
							this.sm.patch({ trackStatus: flagToTrackStatus(rc.flag) });
					}
				}
				return; // RC messages applied immediately; no need for full rebuild
			}
		}

		this._scheduleBuild();
	}

	private _scheduleBuild(): void {
		if (this.rebuildTimer !== null) clearTimeout(this.rebuildTimer);
		this.rebuildTimer = setTimeout(() => this._buildAndApply(), 200);
	}

	private _buildAndApply(): void {
		const s = this.live;
		if (s.drivers.size === 0) return;

		const allStints = Array.from(s.stints.values());
		const drivers = buildDrivers(
			Array.from(s.drivers.values()),
			s.positions,
			s.intervals,
			s.stints,
			allStints,
			s.bestLaps,
			s.lastLaps,
		);

		const maxLap =
			s.lastLaps.size > 0
				? Math.max(...Array.from(s.lastLaps.values()).map((l) => l.lap_number))
				: null;

		const patch: DeepPartial<AppState> = { drivers };
		if (s.sessionInfo) {
			patch.session = { ...openf1SessionToInfo(s.sessionInfo), lap: maxLap };
		}

		if (this.config.autoApply) this.sm.patch(patch);
		log.debug("OpenF1Connector: MQTT state applied", {
			drivers: drivers.length,
			lap: maxLap,
		});
	}

	private async _fetchToken(): Promise<string | null> {
		try {
			const params = new URLSearchParams();
			params.append("username", this.config.email);
			params.append("password", this.config.password);
			const res = await fetch(this.config.tokenUrl, {
				method: "POST",
				headers: { "Content-Type": "application/x-www-form-urlencoded" },
				body: params,
			});
			if (!res.ok) {
				this.error = `Token fetch failed: HTTP ${res.status}`;
				log.warn("OpenF1Connector: token fetch failed", { status: res.status });
				return null;
			}
			const data = (await res.json()) as { access_token: string; expires_in: number };
			log.info("OpenF1Connector: token obtained", { expiresIn: data.expires_in });
			this._scheduleTokenRefresh(data.expires_in);
			return data.access_token;
		} catch (err) {
			this.error = `Token fetch error: ${String(err)}`;
			log.warn("OpenF1Connector: token fetch error", { err: String(err) });
			return null;
		}
	}

	private _scheduleTokenRefresh(expiresIn: number): void {
		if (this.tokenRefreshTimer !== null) clearTimeout(this.tokenRefreshTimer);
		// Refresh 2 minutes before expiry
		const refreshInMs = Math.max(60_000, (expiresIn - 120) * 1000);
		this.tokenRefreshTimer = setTimeout(async () => {
			log.info("OpenF1Connector: refreshing token");
			const token = await this._fetchToken();
			if (token && this.mqttClient) {
				this.accessToken = token;
				// Reconnect with new token — mqtt.js reconnect will use updated options
				this.mqttClient.end(true, () => this._connectMqtt());
			}
		}, refreshInMs);
	}

	// ── REST poll mode (fallback when no credentials) ────────────────────────

	private _startPoll(): void {
		this._mode = "poll";
		this.pollSessionKey = null;
		this.pollSessionInfo = null;
		this.pollDrivers = [];
		this.pollStints = [];
		this.pollLaps = [];
		this.pollSeenRcIds.clear();
		log.info("OpenF1Connector: REST polling started", {
			sessionKey: this.config.sessionKey,
		});
		this._poll().catch((err) => {
			this.error = String(err);
			log.warn("OpenF1Connector: initial poll failed", { err: String(err) });
		});
		this.pollTimer = setInterval(() => {
			this._poll().catch((err) => {
				this.error = String(err);
				log.warn("OpenF1Connector: poll failed", { err: String(err) });
			});
		}, this.config.pollIntervalMs);
	}

	private _stopPoll(): void {
		if (this.pollTimer !== null) {
			clearInterval(this.pollTimer);
			this.pollTimer = null;
		}
	}

	private async _get<T>(path: string): Promise<T> {
		const url = `${this.config.apiBase}${path}`;
		const res = await fetch(url);
		if (!res.ok) throw new Error(`OpenF1 ${path} → HTTP ${res.status}`);
		return res.json() as Promise<T>;
	}

	private async _poll(): Promise<void> {
		const skParam =
			this.config.sessionKey === "latest"
				? "latest"
				: String(this.config.sessionKey);

		const sessions = await this._get<OpenF1Session[]>(
			`/sessions?session_key=${skParam}`,
		);
		const session = sessions[sessions.length - 1] ?? null;
		if (!session) {
			this.error = "No session data returned";
			return;
		}
		this.error = null;

		const sessionChanged = session.session_key !== this.pollSessionKey;
		this.pollSessionKey = session.session_key;
		this.pollSessionInfo = session;
		const sKey = session.session_key;

		if (sessionChanged) {
			log.info("OpenF1Connector: poll session changed", {
				key: sKey,
				name: session.session_name,
			});
			this.pollDrivers = [];
			this.pollStints = [];
			this.pollLaps = [];
			this.pollSeenRcIds.clear();

			const [drivers, stints, laps] = await Promise.all([
				this._get<OpenF1Driver[]>(`/drivers?session_key=${sKey}`),
				this._get<OpenF1Stint[]>(`/stints?session_key=${sKey}`),
				this._get<OpenF1Lap[]>(`/laps?session_key=${sKey}`),
			]);
			this.pollDrivers = drivers;
			this.pollStints = stints;
			this.pollLaps = laps;
		} else {
			const [stints, laps] = await Promise.all([
				this._get<OpenF1Stint[]>(`/stints?session_key=${sKey}`),
				this._get<OpenF1Lap[]>(`/laps?session_key=${sKey}`),
			]);
			this.pollStints = stints;
			this.pollLaps = laps;
		}

		const [positions, intervals, rcMsgs] = await Promise.all([
			this._get<OpenF1Position[]>(`/position?session_key=${sKey}`),
			this._get<OpenF1Interval[]>(`/intervals?session_key=${sKey}`),
			this._get<OpenF1RaceControl[]>(`/race_control?session_key=${sKey}`),
		]);

		this.lastPollAt = Date.now();

		if (!this.config.autoApply || this.pollDrivers.length === 0) return;

		const latestPositions = latestPerDriver(positions);
		const latestIntervals = latestPerDriver(intervals);
		const latestStints = latestStintPerDriver(this.pollStints);
		const bestLaps = bestLapPerDriver(this.pollLaps);
		const lastLaps = lastLapPerDriver(this.pollLaps);

		const drivers = buildDrivers(
			this.pollDrivers,
			latestPositions,
			latestIntervals,
			latestStints,
			this.pollStints,
			bestLaps,
			lastLaps,
		);

		// Track status from latest flag message
		let trackStatus: TrackStatus = "green";
		const flagMsgs = rcMsgs.filter((m) => m.category === "Flag" && m.flag);
		const latestFlag = flagMsgs[flagMsgs.length - 1];
		if (latestFlag) trackStatus = flagToTrackStatus(latestFlag.flag);

		const scMsgs = rcMsgs.filter((m) => m.category === "SafetyCar");
		if (scMsgs.length > 0) {
			const latestSc = scMsgs[scMsgs.length - 1];
			const scMsg = latestSc?.message?.toUpperCase() ?? "";
			if (scMsg.includes("DEPLOYED")) trackStatus = "safety_car";
			else if (scMsg.includes("IN THIS LAP")) trackStatus = "safety_car_ending";
			else if (scMsg.includes("VIRTUAL SAFETY CAR")) trackStatus = "vsc";
		}

		const newRc = rcMsgs
			.filter((m) => {
				const key = `${m.date}-${m.message}`;
				if (this.pollSeenRcIds.has(key)) return false;
				this.pollSeenRcIds.add(key);
				return true;
			})
			.map(rcMessageFromOpenF1);

		const maxLap =
			this.pollLaps.length > 0
				? Math.max(...this.pollLaps.map((l) => l.lap_number))
				: null;

		const patch: DeepPartial<AppState> = {
			session: { ...openf1SessionToInfo(session), lap: maxLap },
			drivers,
			trackStatus,
		};
		if (newRc.length > 0) patch.raceControl = newRc;

		this.sm.patch(patch);
		log.debug("OpenF1Connector: poll state applied", {
			drivers: drivers.length,
			lap: maxLap,
			trackStatus,
		});
	}
}
