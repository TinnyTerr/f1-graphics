import type { AppState, DeepPartial } from "../../client/shared/types";
import { log } from "../logger";
import type { ReplayEvent } from "../replay/ReplayManager";
import type { StateManager } from "../state/StateManager";
import {
	acFlagToTrackStatus,
	acSessionType,
	acSessionTypeName,
	snapshotToDrivers,
} from "./ac-transform";
import type {
	AcConfig,
	AcRecordingDriverInfo,
	AcSnapshot,
	AcStatus,
} from "./ac-types";
import {
	classColor,
	driverCode,
	formatCheckpointTime,
	formatTimeRemaining,
} from "./lmu-transform";

// A snapshot older than this means the in-game script has stopped sending.
const STALE_MS = 5000;

interface RecordingState {
	sessionName: string;
	driverInfo: Map<number, AcRecordingDriverInfo>;
	driverCheckpoints: Map<number, string[]>;
	startEventTimeMs: number;
	lastCheckpointEventTimeMs: number;
	events: ReplayEvent[];
	lastFlag: string | null;
	lastLap: number | null;
	inPitByIndex: Map<number, boolean>;
	retiredByIndex: Map<number, boolean>;
}

/**
 * Ingests telemetry snapshots POSTed by the in-game Assetto Corsa CSP Lua app
 * and turns them into live AppState patches. Mirrors `LmuConnector`, including
 * the recording → replay-file export pipeline (`src/schemas/replay.ts`).
 */
export class AcConnector {
	private lastSnapshot: AcSnapshot | null = null;
	private lastSnapshotAt = 0;
	private lastApplyAt = 0;
	private driverCount = 0;
	/** Active WebSocket count from the in-game app. */
	private wsConnections = 0;

	// Stable driver identity. AC car `index` is the durable key for a slot; we
	// assign each one a unique code once and reuse it, so codes never collide
	// (which would duplicate code-keyed overlay rows) and identity stays put
	// even as positions shuffle. Reset when the session changes.
	private codeByIndex = new Map<number, string>();
	private usedCodes = new Set<string>();
	private sessionKey = "";
	private pendingRankingSync = false;

	private recording: RecordingState | null = null;
	private _isRecording = false;
	private recordingStats = { drivers: 0, checkpoints: 0 };

	config: AcConfig = {
		autoApply: true,
		checkpointIntervalSec: 10,
		applyMinIntervalMs: 200,
	};

	constructor(private sm: StateManager) {}

	get connected(): boolean {
		// Trust the live socket; fall back to snapshot staleness for HTTP ingest.
		return (
			this.wsConnections > 0 ||
			Date.now() - this.lastSnapshotAt < STALE_MS
		);
	}

	/** Called when the in-game app opens / closes its WebSocket. */
	handleWsOpen(): void {
		this.wsConnections++;
		log.info("AcConnector: in-game socket connected");
	}

	handleWsClose(): void {
		this.wsConnections = Math.max(0, this.wsConnections - 1);
		log.info("AcConnector: in-game socket disconnected");
	}

	/**
	 * Resolve a car's stable, unique driver code. Disambiguates collisions by
	 * trimming the base and appending a counter (e.g. VER, VE2, VE3).
	 */
	private codeFor(index: number, name: string): string {
		const existing = this.codeByIndex.get(index);
		if (existing) return existing;
		const base = driverCode(name);
		let code = base;
		let n = 2;
		while (this.usedCodes.has(code)) {
			code = `${base.slice(0, 2)}${n}`;
			n++;
		}
		this.codeByIndex.set(index, code);
		this.usedCodes.add(code);
		return code;
	}

	/** Drop all assigned identities (new session / track / connect). */
	private resetIdentities(): void {
		this.codeByIndex.clear();
		this.usedCodes.clear();
	}

	get status(): AcStatus {
		const s = this.lastSnapshot?.session;
		return {
			connected: this.connected,
			config: { ...this.config },
			sessionName: s
				? s.sessionName || acSessionTypeName(s.sessionType)
				: null,
			sessionType: s ? acSessionTypeName(s.sessionType) : null,
			trackName: s?.trackName ?? null,
			driverCount: this.driverCount,
			flagColor: s?.flagColor ?? null,
			isRecording: this._isRecording,
			recordingStats: { ...this.recordingStats },
		};
	}

	/** Entry point for both the WebSocket feed and `POST /api/external/ac/ingest`. */
	ingest(snapshot: AcSnapshot): void {
		if (
			!snapshot ||
			typeof snapshot !== "object" ||
			!snapshot.session ||
			!Array.isArray(snapshot.cars)
		) {
			log.warn("AcConnector: malformed snapshot ignored");
			return;
		}

		// New session/track invalidates assigned identities.
		const key = `${snapshot.session.trackId}|${snapshot.session.sessionType}`;
		if (key !== this.sessionKey) {
			this.sessionKey = key;
			this.pendingRankingSync = true;
			this.resetIdentities();
		}

		this.lastSnapshot = snapshot;
		this.lastSnapshotAt = Date.now();
		this.driverCount = snapshot.cars.filter((c) => c.connected).length;

		this.handleRecording(snapshot);
		this.applyLive(snapshot);
	}

	private applyLive(snapshot: AcSnapshot): void {
		if (!this.config.autoApply) return;

		// Throttle live applies so a high snapshot rate can't flood every client
		// with full driver-array patches.
		const now = Date.now();
		if (now - this.lastApplyAt < this.config.applyMinIntervalMs) return;
		this.lastApplyAt = now;

		const s = snapshot.session;
		const drivers = snapshotToDrivers(snapshot, (c) =>
			this.codeFor(c.index, c.driverName),
		);
		const isLaps = acSessionType(s.sessionType, s.isTimedRace) === "laps";
		const isRace = s.sessionType === 3;
		const syncRanking = this.pendingRankingSync;
		this.pendingRankingSync = false;

		const patch: DeepPartial<AppState> = {
			drivers,
			session: {
				name: s.trackName || acSessionTypeName(s.sessionType),
				type: isLaps ? "laps" : "timed",
				lap: isLaps ? s.leaderLap : null,
				totalLaps: isLaps && s.totalLaps > 0 ? s.totalLaps : null,
				timeRemaining:
					s.timeLeftMs >= 0
						? formatTimeRemaining(0, s.timeLeftMs / 1000)
						: null,
				clockStartedAt: null,
				clockTotalMs: null,
			},
			trackStatus: acFlagToTrackStatus(s.flagColor),
			...(syncRanking
				? {
						graphics: {
							tower: {
								ranking: isRace ? "distance" : "laptime",
							},
						},
					}
				: {}),
		};
		this.sm.patch(patch);
	}

	startRecording(): void {
		const startEventTimeMs = this.lastSnapshot?.session.eventTimeMs ?? 0;
		this.recording = {
			sessionName: this.lastSnapshot?.session.trackName ?? "AC Session",
			driverInfo: new Map(),
			driverCheckpoints: new Map(),
			startEventTimeMs,
			lastCheckpointEventTimeMs: startEventTimeMs,
			events: [],
			lastFlag: null,
			lastLap: null,
			inPitByIndex: new Map(),
			retiredByIndex: new Map(),
		};
		this._isRecording = true;
		this.recordingStats = { drivers: 0, checkpoints: 0 };
		log.info("AcConnector: recording started", {
			session: this.recording.sessionName,
			t: startEventTimeMs,
		});
	}

	stopRecording(): void {
		this._isRecording = false;
		log.info("AcConnector: recording stopped");
	}

	/** Build a replay file matching the replay schema, or null if nothing recorded. */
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
			.map(([index, info]) => ({
				number: info.number,
				code: info.code,
				firstName: info.firstName,
				lastName: info.lastName,
				teamName: info.teamName,
				teamColour: info.teamColour,
				checkpoints: rec.driverCheckpoints.get(index) ?? [],
			}));

		return { sessionName: rec.sessionName, cars, events: rec.events };
	}

	private handleRecording(snapshot: AcSnapshot): void {
		if (!this._isRecording || !this.recording) return;
		const rec = this.recording;
		const eventTimeMs = snapshot.session.eventTimeMs;
		const elapsedMs = eventTimeMs - rec.startEventTimeMs;
		const timeStr = () =>
			formatCheckpointTime(Math.max(0, elapsedMs / 1000));

		for (const c of snapshot.cars) {
			if (!c.connected || !c.driverName?.trim()) continue;
			if (!rec.driverInfo.has(c.index)) {
				const parts = c.driverName.trim().split(/\s+/);
				const firstName =
					parts.length > 1 ? parts.slice(0, -1).join(" ") : "";
				const lastName = parts[parts.length - 1] ?? c.driverName;
				rec.driverInfo.set(c.index, {
					code: this.codeFor(c.index, c.driverName),
					number: c.number || c.index,
					firstName,
					lastName,
					teamName: c.teamName || c.carName,
					teamColour: classColor("", c.teamName || c.carName),
				});
				rec.driverCheckpoints.set(c.index, []);
			}
		}

		if (elapsedMs >= 0) {
			// Track status / flag changes (covers safety car, VSC, red/yellow, etc.)
			const flag = acFlagToTrackStatus(snapshot.session.flagColor);
			if (flag !== rec.lastFlag) {
				rec.lastFlag = flag;
				rec.events.push({ time: timeStr(), flag });
				log.debug("AcConnector: recorded flag change", { flag });
			}

			// Pit / retired transitions per car.
			for (const c of snapshot.cars) {
				if (!c.connected || !c.driverName?.trim()) continue;
				const code = this.codeFor(c.index, c.driverName);

				const wasInPit = rec.inPitByIndex.get(c.index);
				if (wasInPit === undefined) {
					rec.inPitByIndex.set(c.index, c.isInPit);
				} else if (wasInPit !== c.isInPit) {
					rec.inPitByIndex.set(c.index, c.isInPit);
					rec.events.push({
						time: timeStr(),
						car: code,
						inPit: c.isInPit,
					});
				}

				const wasRetired = rec.retiredByIndex.get(c.index);
				if (wasRetired === undefined) {
					rec.retiredByIndex.set(c.index, c.isRetired);
				} else if (wasRetired !== c.isRetired) {
					rec.retiredByIndex.set(c.index, c.isRetired);
					rec.events.push({
						time: timeStr(),
						car: code,
						retired: c.isRetired,
					});
				}
			}

			// Leader lap changes (session progress).
			if (
				rec.lastLap !== null &&
				snapshot.session.leaderLap !== rec.lastLap
			) {
				rec.events.push({
					time: timeStr(),
					state: {
						session: {
							lap: snapshot.session.leaderLap,
							totalLaps:
								snapshot.session.totalLaps > 0
									? snapshot.session.totalLaps
									: null,
						},
					},
				});
			}
			rec.lastLap = snapshot.session.leaderLap;
		}

		const intervalMs = this.config.checkpointIntervalSec * 1000;
		if (
			elapsedMs >= 0 &&
			eventTimeMs - rec.lastCheckpointEventTimeMs >= intervalMs
		) {
			rec.lastCheckpointEventTimeMs = eventTimeMs;
			for (const c of snapshot.cars) {
				if (!c.connected || !c.driverName?.trim()) continue;
				const gapSec =
					c.gapToLeaderMs >= 0 ? c.gapToLeaderMs / 1000 : 0;
				const cpSec = elapsedMs / 1000 + gapSec;
				rec.driverCheckpoints
					.get(c.index)
					?.push(formatCheckpointTime(cpSec));
			}
			// Sample time-remaining alongside checkpoints — cheap and gives the
			// replay a periodic clock update without an event per snapshot.
			if (snapshot.session.timeLeftMs >= 0) {
				rec.events.push({
					time: timeStr(),
					state: {
						session: {
							timeRemaining: formatTimeRemaining(
								0,
								snapshot.session.timeLeftMs / 1000,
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
		this.stopRecording();
	}
}
