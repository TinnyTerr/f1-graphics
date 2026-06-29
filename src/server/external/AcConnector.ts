import type { AppState, DeepPartial } from "../../client/shared/types";
import { log } from "../logger";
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
}

/**
 * Ingests telemetry snapshots POSTed by the in-game Assetto Corsa CSP Lua app
 * and turns them into live AppState patches. Mirrors `LmuConnector`, including
 * the recording → replay-file export pipeline (`replay.schema.json`).
 */
export class AcConnector {
	private lastSnapshot: AcSnapshot | null = null;
	private lastSnapshotAt = 0;
	private driverCount = 0;

	private recording: RecordingState | null = null;
	private _isRecording = false;
	private recordingStats = { drivers: 0, checkpoints: 0 };

	config: AcConfig = {
		autoApply: true,
		checkpointIntervalSec: 10,
	};

	constructor(private sm: StateManager) {}

	get connected(): boolean {
		return Date.now() - this.lastSnapshotAt < STALE_MS;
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

	/** Entry point for `POST /api/external/ac/ingest`. */
	ingest(snapshot: AcSnapshot): void {
		if (!snapshot || typeof snapshot !== "object" || !snapshot.session) {
			log.warn("AcConnector: malformed snapshot ignored");
			return;
		}
		this.lastSnapshot = snapshot;
		this.lastSnapshotAt = Date.now();
		this.driverCount = snapshot.cars.filter((c) => c.connected).length;

		this.handleRecording(snapshot);
		this.applyLive(snapshot);
	}

	private applyLive(snapshot: AcSnapshot): void {
		if (!this.config.autoApply) return;

		const s = snapshot.session;
		const drivers = snapshotToDrivers(snapshot);
		const isLaps = acSessionType(s.sessionType, s.isTimedRace) === "laps";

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

	/** Build a replay file matching `replay.schema.json`, or null if nothing recorded. */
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
				team: info.teamName,
				teamColor: info.teamColour,
				checkpoints: rec.driverCheckpoints.get(index) ?? [],
			}));

		return { sessionName: rec.sessionName, cars };
	}

	private handleRecording(snapshot: AcSnapshot): void {
		if (!this._isRecording || !this.recording) return;
		const rec = this.recording;
		const eventTimeMs = snapshot.session.eventTimeMs;

		for (const c of snapshot.cars) {
			if (!c.connected || !c.driverName?.trim()) continue;
			if (!rec.driverInfo.has(c.index)) {
				const parts = c.driverName.trim().split(/\s+/);
				const firstName =
					parts.length > 1 ? parts.slice(0, -1).join(" ") : "";
				const lastName = parts[parts.length - 1] ?? c.driverName;
				rec.driverInfo.set(c.index, {
					code: driverCode(c.driverName),
					number: c.number || c.index,
					firstName,
					lastName,
					teamName: c.teamName || c.carName,
					teamColour: classColor("", c.teamName || c.carName),
				});
				rec.driverCheckpoints.set(c.index, []);
			}
		}

		const intervalMs = this.config.checkpointIntervalSec * 1000;
		const elapsedMs = eventTimeMs - rec.startEventTimeMs;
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
