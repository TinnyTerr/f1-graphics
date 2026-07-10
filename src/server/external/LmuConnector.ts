import type {
	AppState,
	DeepPartial,
	RaceControlMessage,
	TrackStatus,
} from "../../client/shared/types";
import { log } from "../logger";
import type { ReplayEvent } from "../replay/ReplayManager";
import type { StateManager } from "../state/StateManager";
import {
	classColor,
	driverCode,
	formatCheckpointTime,
	formatGap,
	formatTimeRemaining,
	gpStringToTrackStatus,
	mostSevereTrackStatus,
	overlayStateToTrackStatus,
	sessionInfoToTrackStatus,
	sessionTypeFromLmu,
	standingsToDrivers,
} from "./lmu-transform";
import type {
	LmuConfig,
	LmuOverlayState,
	LmuRecordingDriverInfo,
	LmuSessionInfo,
	LmuStandingsBody,
	LmuStatus,
	LmuVehicle,
} from "./lmu-types";

const DEFAULT_WS_URL = "ws://localhost:6398/websocket/controlpanel";
const DEFAULT_HTTP_BASE = "http://localhost:6397";

interface RecordingState {
	sessionName: string;
	driverInfo: Map<number, LmuRecordingDriverInfo>;
	driverCheckpoints: Map<number, string[]>;
	startEventTime: number;
	lastCheckpointEventTime: number;
	events: ReplayEvent[];
	lastFlag: string | null;
	lastLap: number | null;
	pittingBySlot: Map<number, boolean>;
	retiredBySlot: Map<number, boolean>;
}

export class LmuConnector {
	private ws: WebSocket | null = null;
	private pollTimer: ReturnType<typeof setInterval> | null = null;
	private vehicleMap = new Map<string, LmuVehicle>();
	private _connected = false;
	private sessionInfo: LmuSessionInfo | null = null;
	private driverCount = 0;
	private recording: RecordingState | null = null;
	private _isRecording = false;
	private recordingStats = { drivers: 0, checkpoints: 0 };

	private trackStatusSources: {
		standings: TrackStatus;
		sessionInfo: TrackStatus;
		overlay: TrackStatus;
	} = { standings: "green", sessionInfo: "green", overlay: "green" };

	private lastStandingsApply = 0;
	private lastDriverApply = new Map<number, number>();

	config: LmuConfig = {
		wsUrl: DEFAULT_WS_URL,
		httpBase: DEFAULT_HTTP_BASE,
		pollIntervalMs: 3000,
		standingsMinIntervalMs: 0,
		perDriverMinIntervalMs: 0,
		autoApply: true,
	};

	constructor(private sm: StateManager) {}

	get connected(): boolean {
		return this._connected;
	}

	get status(): LmuStatus {
		return {
			connected: this._connected,
			config: { ...this.config },
			sessionName: this.sessionInfo?.session ?? null,
			sessionType: this.sessionInfo?.session
				? sessionTypeFromLmu(this.sessionInfo.session)
				: null,
			trackName: this.sessionInfo?.trackName ?? null,
			driverCount: this.driverCount,
			yellowFlagState: this.sessionInfo?.yellowFlagState ?? null,
			sectorFlags: this.sessionInfo?.sectorFlag ?? [],
			isRecording: this._isRecording,
			recordingStats: { ...this.recordingStats },
		};
	}

	connect(): void {
		if (this.ws) {
			this.ws.close();
			this.ws = null;
		}
		log.info("LmuConnector: connecting", { url: this.config.wsUrl });

		const ws = new WebSocket(this.config.wsUrl, {
			headers: { Origin: this.config.httpBase },
		} as unknown as string[]);
		this.ws = ws;

		ws.onopen = () => {
			this._connected = true;
			log.info("LmuConnector: connected to LMU");
			this.fetchVehicles();
			this.startPolling();
		};

		ws.onmessage = (e: MessageEvent) => {
			try {
				const msg = JSON.parse(e.data as string);
				this.handlePacket(msg);
			} catch (err) {
				log.warn("LmuConnector: WS parse error", { err: String(err) });
			}
		};

		ws.onclose = (e: CloseEvent) => {
			this._connected = false;
			this.stopPolling();
			log.info("LmuConnector: disconnected", {
				code: e.code,
				reason: e.reason,
			});
		};

		ws.onerror = () => {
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

	startRecording(): void {
		const startEventTime = this.sessionInfo?.currentEventTime ?? 0;
		this.recording = {
			sessionName: this.sessionInfo?.trackName ?? "LMU Session",
			driverInfo: new Map(),
			driverCheckpoints: new Map(),
			startEventTime,
			lastCheckpointEventTime: startEventTime,
			events: [],
			lastFlag: null,
			lastLap: null,
			pittingBySlot: new Map(),
			retiredBySlot: new Map(),
		};
		this._isRecording = true;
		this.recordingStats = { drivers: 0, checkpoints: 0 };
		log.info("LmuConnector: recording started", {
			session: this.recording.sessionName,
			t: startEventTime,
		});
	}

	stopRecording(): void {
		this._isRecording = false;
		log.info("LmuConnector: recording stopped");
	}

	exportRecording(): object | null {
		const rec = this.recording;
		if (!rec || rec.driverInfo.size === 0) return null;

		const parseTs = (t: string): number => {
			const [m, rest] = t.split(":");
			const [s, cs] = (rest ?? "0.0").split(".");
			return (
				parseInt(m ?? "0", 10) * 60 +
				parseInt(s ?? "0", 10) +
				parseInt(cs ?? "0", 10) / 100
			);
		};

		const cars = Array.from(rec.driverInfo.entries())
			.sort(([aId], [bId]) => {
				const aCps = rec.driverCheckpoints.get(aId) ?? [];
				const bCps = rec.driverCheckpoints.get(bId) ?? [];
				const aLast = aCps[aCps.length - 1];
				const bLast = bCps[bCps.length - 1];
				if (!aLast && !bLast) return 0;
				if (!aLast) return 1;
				if (!bLast) return -1;
				return parseTs(aLast) - parseTs(bLast);
			})
			.map(([slotID, info]) => ({
				number: info.number,
				code: info.code,
				firstName: info.firstName,
				lastName: info.lastName,
				teamName: info.teamName,
				teamColour: info.teamColour,
				...(info.class
					? { class: info.class, classColor: info.classColor }
					: {}),
				checkpoints: rec.driverCheckpoints.get(slotID) ?? [],
			}));

		return { sessionName: rec.sessionName, cars, events: rec.events };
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
			const patch: DeepPartial<AppState> = { trackStatus };
			if (data?.raceControlMessage) {
				const rcMsg: RaceControlMessage = {
					id: `lmu-rc-${Date.now()}`,
					source: "race_control",
					message: data.raceControlMessage,
					priority: "info",
					timestamp: Date.now(),
				};
				patch.raceControl = [rcMsg];
			}
			this.applyPatch(patch);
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
				this.handleRecording(bodies);
				break;
			}

			case "sessionInfo": {
				const info = packet.body as LmuSessionInfo;
				this.sessionInfo = info;
				this.trackStatusSources.sessionInfo =
					sessionInfoToTrackStatus(info);
				const trackStatus = mostSevereTrackStatus(
					...(Object.values(
						this.trackStatusSources,
					) as TrackStatus[]),
				);
				const patch: DeepPartial<AppState> = {
					session: {
						name: info.trackName ?? "",
						type: sessionTypeFromLmu(info.session ?? ""),
						timeRemaining: formatTimeRemaining(
							info.currentEventTime,
							info.endEventTime,
						),
						clockStartedAt: null,
						clockTotalMs: null,
						lap: null,
						totalLaps: null,
					},
					trackStatus,
				};
				this.applyPatch(patch);
				break;
			}

			case "standingsHistory":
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
			applyBodies = bodies.filter((b) => {
				const last = this.lastDriverApply.get(b.slotID) ?? 0;
				if (now - last < this.config.perDriverMinIntervalMs)
					return false;
				this.lastDriverApply.set(b.slotID, now);
				return true;
			});
		}

		if (applyBodies.length === 0) return;

		this.driverCount = bodies.length;
		const { drivers, classNames } = standingsToDrivers(
			applyBodies,
			this.vehicleMap,
		);

		const gp = bodies[0]?.gamePhase ?? "";
		this.trackStatusSources.standings = gpStringToTrackStatus(gp);
		const trackStatus = mostSevereTrackStatus(
			...(Object.values(this.trackStatusSources) as TrackStatus[]),
		);

		const existingClasses = this.sm.state.classes;
		const updatedClasses = classNames.map((name) => {
			const existing = existingClasses.find((c) => c.name === name);
			return {
				name,
				color: existing?.color ?? classColor(name, name),
				driverLimit: existing?.driverLimit ?? 0,
			};
		});

		this.applyPatch({ drivers, trackStatus, classes: updatedClasses });
	}

	private handleRecording(bodies: LmuStandingsBody[]): void {
		if (!this._isRecording || !this.recording) return;
		const rec = this.recording;
		const currentEventTime = this.sessionInfo?.currentEventTime ?? -1;
		const elapsed =
			currentEventTime >= 0 ? currentEventTime - rec.startEventTime : -1;
		const timeStr = () => formatCheckpointTime(Math.max(0, elapsed));

		for (const b of bodies) {
			if (!b.driverName?.trim()) continue;
			if (!rec.driverInfo.has(b.slotID)) {
				const vehicle = this.vehicleMap.get(b.vehicleFilename);
				const parts = b.driverName.trim().split(/\s+/);
				const firstName = parts.slice(0, -1).join(" ") || "";
				const lastName = parts[parts.length - 1] || b.driverName;
				rec.driverInfo.set(b.slotID, {
					code: driverCode(b.driverName),
					number: Number(b.carNumber) || b.slotID,
					firstName,
					lastName,
					teamName: vehicle?.fullTeam ?? b.fullTeamName,
					teamColour: classColor(b.carClass, b.fullTeamName),
					class: b.carClass || undefined,
					classColor: b.carClass
						? classColor(b.carClass, b.fullTeamName)
						: undefined,
				});
				rec.driverCheckpoints.set(b.slotID, []);
			}
		}

		if (elapsed >= 0) {
			// Track status / flag changes — combines standings gamePhase and the
			// latest sessionInfo/overlay sources, same as the live-applied status.
			const flag = mostSevereTrackStatus(
				...(Object.values(this.trackStatusSources) as TrackStatus[]),
			);
			if (flag !== rec.lastFlag) {
				rec.lastFlag = flag;
				rec.events.push({ time: timeStr(), flag });
				log.debug("LmuConnector: recorded flag change", { flag });
			}

			// Pit / retired transitions per car.
			for (const b of bodies) {
				if (!b.driverName?.trim()) continue;
				const code = driverCode(b.driverName);

				const wasPitting = rec.pittingBySlot.get(b.slotID);
				if (wasPitting === undefined) {
					rec.pittingBySlot.set(b.slotID, b.pitting);
				} else if (wasPitting !== b.pitting) {
					rec.pittingBySlot.set(b.slotID, b.pitting);
					rec.events.push({
						time: timeStr(),
						car: code,
						inPit: b.pitting,
					});
				}

				const isRetired =
					b.finishStatus === "FSTAT_DNF" ||
					b.finishStatus === "FSTAT_DQ";
				const wasRetired = rec.retiredBySlot.get(b.slotID);
				if (wasRetired === undefined) {
					rec.retiredBySlot.set(b.slotID, isRetired);
				} else if (wasRetired !== isRetired) {
					rec.retiredBySlot.set(b.slotID, isRetired);
					rec.events.push({
						time: timeStr(),
						car: code,
						retired: isRetired,
					});
				}
			}

			// Leader lap changes (session progress).
			const leaderLap = bodies.reduce(
				(max, b) => Math.max(max, b.lapsCompleted ?? 0),
				0,
			);
			if (rec.lastLap !== null && leaderLap !== rec.lastLap) {
				rec.events.push({
					time: timeStr(),
					state: { session: { lap: leaderLap } },
				});
			}
			rec.lastLap = leaderLap;
		}

		const CHECKPOINT_INTERVAL = 10;
		if (
			elapsed >= 0 &&
			currentEventTime - rec.lastCheckpointEventTime >=
				CHECKPOINT_INTERVAL
		) {
			rec.lastCheckpointEventTime = currentEventTime;
			for (const b of bodies) {
				if (!b.driverName?.trim()) continue;
				const cpTime = elapsed + (b.timeBehindLeader ?? 0);
				rec.driverCheckpoints
					.get(b.slotID)
					?.push(formatCheckpointTime(cpTime));
			}
			// Sample time-remaining alongside checkpoints — cheap and gives the
			// replay a periodic clock update without an event per snapshot.
			if (this.sessionInfo) {
				rec.events.push({
					time: timeStr(),
					state: {
						session: {
							timeRemaining: formatTimeRemaining(
								this.sessionInfo.currentEventTime,
								this.sessionInfo.endEventTime,
							),
						},
					},
				});
			}
		}

		const totalCps = Array.from(rec.driverCheckpoints.values()).reduce(
			(n, cps) => n + cps.length,
			0,
		);
		this.recordingStats = {
			drivers: rec.driverInfo.size,
			checkpoints: totalCps,
		};
	}

	destroy(): void {
		this.disconnect();
	}
}
