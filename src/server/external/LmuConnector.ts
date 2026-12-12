import { clockRemainingMs } from "../../client/shared/clock";
import type {
	AppState,
	DeepPartial,
	RaceControlMessage,
	TrackStatus,
} from "../../client/shared/types";
import { log } from "../logger";
import type { StateManager } from "../state/StateManager";
import {
	classColor,
	driverCode,
	gpStringToTrackStatus,
	isLmuRaceSession,
	mostSevereTrackStatus,
	overlayStateToTrackStatus,
	sessionInfoToTrackStatus,
	sessionTypeFromLmu,
	standingsToDrivers,
} from "./lmu-transform";
import type {
	LmuConfig,
	LmuOverlayState,
	LmuSessionInfo,
	LmuStandingsBody,
	LmuStatus,
	LmuVehicle,
} from "./lmu-types";

const DEFAULT_WS_URL = "ws://localhost:6398/websocket/controlpanel";
const DEFAULT_HTTP_BASE = "http://localhost:6397";

// Re-sync the state clock only when it drifts from LMU's countdown by more
// than this — the overlay ticks the clock itself in between.
const CLOCK_DRIFT_TOLERANCE_MS = 2000;

export class LmuConnector {
	private ws: WebSocket | null = null;
	private pollTimer: ReturnType<typeof setInterval> | null = null;
	private vehicleMap = new Map<string, LmuVehicle>();
	private _connected = false;
	private sessionInfo: LmuSessionInfo | null = null;
	private driverCount = 0;
	/** Recording status provider — wired to the global ReplayRecorder. */
	recordingStatus: () => { isRecording: boolean; events: number } = () => ({
		isRecording: false,
		events: 0,
	});

	private trackStatusSources: {
		standings: TrackStatus;
		sessionInfo: TrackStatus;
		overlay: TrackStatus;
	} = { standings: "green", sessionInfo: "green", overlay: "green" };

	private lastStandingsApply = 0;
	private lastDriverApply = new Map<number, number>();
	private cachedBodiesBySlot = new Map<number, LmuStandingsBody>();
	private lastRcMessage: string | null = null;
	private lastAppliedTrackStatus: TrackStatus | null = null;
	private lastSessionSig = "";
	private lastClassesSig = "";
	private sessionIdentityKey = "";
	// Stable unique driver codes per LMU slotID so colliding surnames
	// (e.g. multiple "HAR" or "AND" drivers in a 43-car grid) never produce
	// duplicate keys in the overlay TimingTower.
	private codeBySlot = new Map<number, string>();
	private usedCodes = new Set<string>();

	config: LmuConfig = {
		wsUrl: DEFAULT_WS_URL,
		httpBase: DEFAULT_HTTP_BASE,
		pollIntervalMs: 3000,
		standingsMinIntervalMs: 250,
		perDriverMinIntervalMs: 0,
		autoApply: true,
	};

	constructor(private sm: StateManager) {}

	get connected(): boolean {
		return this._connected;
	}

	get status(): LmuStatus {
		const rec = this.recordingStatus();
		return {
			connected: this._connected,
			config: { ...this.config },
			sessionName: this.sessionInfo?.session ?? null,
			sessionType: this.sessionInfo
				? sessionTypeFromLmu(this.sessionInfo)
				: null,
			trackName: this.sessionInfo?.trackName ?? null,
			driverCount: this.driverCount,
			yellowFlagState: this.sessionInfo?.yellowFlagState ?? null,
			sectorFlags: this.sessionInfo?.sectorFlag ?? [],
			isRecording: rec.isRecording,
			recordingStats: {
				drivers: this.driverCount,
				checkpoints: rec.events,
			},
		};
	}

	private codeFor(slotID: number, driverName: string): string {
		const existing = this.codeBySlot.get(slotID);
		if (existing) return existing;
		const base = driverCode(driverName);
		let code = base;
		let n = 2;
		while (this.usedCodes.has(code)) {
			code = `${base.slice(0, 2)}${n}`;
			n++;
		}
		this.codeBySlot.set(slotID, code);
		this.usedCodes.add(code);
		return code;
	}

	private resetIdentities(): void {
		this.codeBySlot.clear();
		this.usedCodes.clear();
		this.lastAppliedTrackStatus = null;
		this.lastSessionSig = "";
		this.lastClassesSig = "";
	}

	connect(): void {
		if (this.ws) {
			const prev = this.ws;
			this.ws = null;
			prev.close();
		}
		this.cachedBodiesBySlot.clear();
		this.lastRcMessage = null;
		this.resetIdentities();
		log.info("LmuConnector: connecting", { url: this.config.wsUrl });

		let ws: WebSocket;
		try {
			ws = new WebSocket(this.config.wsUrl, {
				headers: { Origin: this.config.httpBase },
			} as unknown as string[]);
		} catch (err) {
			this._connected = false;
			log.warn("LmuConnector: invalid WebSocket URL", {
				url: this.config.wsUrl,
				err: String(err),
			});
			return;
		}
		this.ws = ws;

		ws.onopen = () => {
			if (this.ws !== ws) return;
			this._connected = true;
			log.info("LmuConnector: connected to LMU");
			this.fetchVehicles();
			this.startPolling();
		};

		ws.onmessage = (e: MessageEvent) => {
			if (this.ws !== ws) return;
			try {
				const msg = JSON.parse(e.data as string);
				this.handlePacket(msg);
			} catch (err) {
				log.warn("LmuConnector: WS parse error", { err: String(err) });
			}
		};

		ws.onclose = (e: CloseEvent) => {
			if (this.ws !== ws) return;
			this._connected = false;
			this.stopPolling();
			log.info("LmuConnector: disconnected", {
				code: e.code,
				reason: e.reason,
			});
		};

		ws.onerror = () => {
			if (this.ws !== ws) return;
			this._connected = false;
			log.warn("LmuConnector: WebSocket error");
		};
	}

	disconnect(): void {
		this.ws?.close();
		this.ws = null;
		this._connected = false;
		this.stopPolling();
		log.info("LmuConnector: disconnected by request");
	}

	private applyPatch(patch: DeepPartial<AppState>): void {
		if (!this.config.autoApply) return;
		this.sm.patch(patch);
	}

	private async fetchVehicles(): Promise<void> {
		try {
			const res = await fetch(
				`${this.config.httpBase}/rest/sessions/getAllVehicles`,
			);
			if (!res.ok) {
				log.warn("LmuConnector: getAllVehicles failed", {
					status: res.status,
				});
				return;
			}
			const vehicles = (await res.json()) as LmuVehicle[];
			this.vehicleMap.clear();
			for (const v of vehicles) this.vehicleMap.set(v.id, v);
			log.info("LmuConnector: vehicle map loaded", {
				count: vehicles.length,
			});
		} catch (err) {
			log.warn("LmuConnector: vehicle fetch failed", {
				err: String(err),
			});
		}
	}

	private async pollOverlayState(): Promise<void> {
		try {
			const res = await fetch(
				`${this.config.httpBase}/webdata/overlays/state`,
			);
			if (!res.ok) return;
			const data = (await res.json()) as LmuOverlayState | null;
			this.trackStatusSources.overlay = data
				? overlayStateToTrackStatus(data)
				: "green";
			const trackStatus = mostSevereTrackStatus(
				...(Object.values(this.trackStatusSources) as TrackStatus[]),
			);
			const patch: DeepPartial<AppState> = {};
			if (trackStatus !== this.lastAppliedTrackStatus) {
				this.lastAppliedTrackStatus = trackStatus;
				patch.trackStatus = trackStatus;
			}
			if (
				data?.raceControlMessage &&
				data.raceControlMessage !== this.lastRcMessage
			) {
				this.lastRcMessage = data.raceControlMessage;
				const rcMsg: RaceControlMessage = {
					id: `lmu-rc-${Date.now()}`,
					source: "race_control",
					message: data.raceControlMessage,
					priority: "info",
					timestamp: Date.now(),
				};
				patch.raceControl = [rcMsg];
			} else if (!data?.raceControlMessage) {
				this.lastRcMessage = null;
			}
			if (Object.keys(patch).length > 0) this.applyPatch(patch);
		} catch {
			// LMU may not be running; silent fail
		}
	}

	private startPolling(): void {
		this.stopPolling();
		this.pollOverlayState();
		this.pollTimer = setInterval(
			() => this.pollOverlayState(),
			this.config.pollIntervalMs,
		);
	}

	private stopPolling(): void {
		if (this.pollTimer !== null) {
			clearInterval(this.pollTimer);
			this.pollTimer = null;
		}
	}

	private handlePacket(msg: unknown): void {
		if (
			typeof msg !== "object" ||
			msg === null ||
			!("type" in msg) ||
			!("body" in msg)
		)
			return;

		const packet = msg as { type: string; body: unknown };

		switch (packet.type) {
			case "standings": {
				const bodies = packet.body as LmuStandingsBody[];
				if (!Array.isArray(bodies)) return;

				this.handleStandings(bodies);
				break;
			}

			case "sessionInfo": {
				const info = packet.body as LmuSessionInfo;
				this.sessionInfo = info;
				const idKey = `${info.trackName ?? ""}|${info.session ?? ""}`;
				const sessionChanged = idKey !== this.sessionIdentityKey;
				if (sessionChanged) {
					this.sessionIdentityKey = idKey;
					this.resetIdentities();
				}
				this.trackStatusSources.sessionInfo =
					sessionInfoToTrackStatus(info);
				const trackStatus = mostSevereTrackStatus(
					...(Object.values(
						this.trackStatusSources,
					) as TrackStatus[]),
				);
				const clock = this.clockPatch(info);
				const sessionType = sessionTypeFromLmu(info);
				const totalLaps =
					sessionType === "laps" &&
					typeof info.maximumLaps === "number" &&
					info.maximumLaps > 0 &&
					info.maximumLaps < 100_000
						? info.maximumLaps
						: null;
				const sig = `${idKey}|${sessionType}|${trackStatus}`;
				// Skip redundant sessionInfo packets when nothing changed and
				// the clock hasn't drifted past tolerance.
				if (
					sig === this.lastSessionSig &&
					Object.keys(clock).length === 0
				)
					break;
				this.lastSessionSig = sig;
				const trackStatusChanged =
					trackStatus !== this.lastAppliedTrackStatus;
				if (trackStatusChanged)
					this.lastAppliedTrackStatus = trackStatus;
				const patch: DeepPartial<AppState> = {
					session: {
						name: info.trackName ?? "",
						type: sessionType,
						...(sessionType === "timed"
							? { lap: null, totalLaps: null }
							: totalLaps !== null
								? { totalLaps }
								: {}),
						// Drive the shared countdown clock instead of pushing a
						// timeRemaining string on every packet — the overlay
						// (and any recording) ticks the clock itself.
						...clock,
					},
					...(trackStatusChanged ? { trackStatus } : {}),
					...(sessionChanged
						? {
								graphics: {
									tower: {
										ranking: isLmuRaceSession(
											info.session ?? "",
										)
											? "distance"
											: "laptime",
									},
								},
							}
						: {}),
				};
				this.applyPatch(patch);
				break;
			}

			default:
				break;
		}
	}

	private handleStandings(bodies: LmuStandingsBody[]): void {
		const now = Date.now();
		if (
			this.config.standingsMinIntervalMs > 0 &&
			now - this.lastStandingsApply < this.config.standingsMinIntervalMs
		)
			return;
		this.lastStandingsApply = now;

		let applyBodies = bodies;
		if (this.config.perDriverMinIntervalMs > 0) {
			const activeSlots = new Set(bodies.map((b) => b.slotID));
			for (const slot of this.cachedBodiesBySlot.keys()) {
				if (!activeSlots.has(slot))
					this.cachedBodiesBySlot.delete(slot);
			}
			let anyUpdated = false;
			for (const b of bodies) {
				const last = this.lastDriverApply.get(b.slotID) ?? 0;
				if (
					!this.cachedBodiesBySlot.has(b.slotID) ||
					now - last >= this.config.perDriverMinIntervalMs
				) {
					this.lastDriverApply.set(b.slotID, now);
					this.cachedBodiesBySlot.set(b.slotID, b);
					anyUpdated = true;
				}
			}
			if (!anyUpdated) return;
			applyBodies = Array.from(this.cachedBodiesBySlot.values());
		}

		if (applyBodies.length === 0) return;

		this.driverCount = bodies.length;
		const existingByCode = new Map(
			this.sm.state.drivers.map((d) => [d.code, d]),
		);
		const { drivers, classNames } = standingsToDrivers(
			applyBodies,
			this.vehicleMap,
			(b) => this.codeFor(b.slotID, b.driverName),
			existingByCode,
		);

		const gp = bodies[0]?.gamePhase ?? "";
		this.trackStatusSources.standings = gpStringToTrackStatus(gp);
		const trackStatus = mostSevereTrackStatus(
			...(Object.values(this.trackStatusSources) as TrackStatus[]),
		);

		const patch: DeepPartial<AppState> = {
			drivers,
		};
		if (trackStatus !== this.lastAppliedTrackStatus) {
			this.lastAppliedTrackStatus = trackStatus;
			patch.trackStatus = trackStatus;
		}

		const classesSig = classNames.join("|");
		if (classesSig !== this.lastClassesSig) {
			this.lastClassesSig = classesSig;
			const existingClasses = this.sm.state.classes.list;
			patch.classes = {
				list: classNames.map((name) => {
					const existing = existingClasses.find(
						(c) => c.name === name,
					);
					return {
						name,
						color: existing?.color ?? classColor(name, name),
						driverLimit: existing?.driverLimit ?? 0,
					};
				}),
			};
		}

		// Populate leader lap in lap-based races so the tower header shows the
		// current lap instead of an empty placeholder.
		if (
			this.sessionInfo &&
			sessionTypeFromLmu(this.sessionInfo) === "laps"
		) {
			let maxCompleted = -1;
			for (const b of bodies) {
				if (b.lapsCompleted > maxCompleted)
					maxCompleted = b.lapsCompleted;
			}
			if (maxCompleted >= 0) {
				patch.session = { lap: maxCompleted + 1 };
			}
		}

		this.applyPatch(patch);
	}

	/**
	 * Sync the shared session countdown to LMU's clock. Once running, the
	 * clock ticks client-side — only genuine drift (pause, session skip,
	 * server restart) triggers a re-sync patch.
	 */
	private clockPatch(info: LmuSessionInfo): DeepPartial<AppState["session"]> {
		const remainingMs = Math.round(
			(info.endEventTime - info.currentEventTime) * 1000,
		);
		if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
			return {
				clockStartedAt: null,
				clockTotalMs: null,
				timeRemaining: null,
			};
		}
		const projected = clockRemainingMs(this.sm.state.session);
		if (
			projected !== null &&
			Math.abs(projected - remainingMs) < CLOCK_DRIFT_TOLERANCE_MS
		)
			return {};
		return {
			clockStartedAt: Date.now(),
			clockTotalMs: remainingMs,
			timeRemaining: null,
		};
	}

	destroy(): void {
		this.disconnect();
	}
}
