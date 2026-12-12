import type dgram from "node:dgram";
import { replace } from "../../client/shared/patch";
import type {
	Driver,
	DriverStatus,
	SectorTime,
	TrackStatus,
	TyreCompound,
} from "../../client/shared/types";
import { log } from "../logger";
import {
	F1_PACKET_FORMAT_2024,
	F1_PACKET_FORMAT_2025,
	F1_PACKET_FORMAT_2026,
	F1_TRACKS,
	F1_VISUAL_TYRES,
	type F1CarStatus,
	type F1CarTelemetry,
	type F1LapData,
	F1PacketId,
	type F1Participant,
	type F1SessionData,
	isRaceSession,
	parseCarStatusPacket,
	parseCarTelemetryPacket,
	parseEventPacket,
	parseHeader,
	parseLapDataPacket,
	parseParticipantsPacket,
	parseSessionPacket,
	sessionSegment,
	sessionTypeName,
	teamInfo,
} from "./f1-udp-spec";
import { driverCode, formatGap, formatLapTime } from "./lmu-transform";
import { UdpConnector } from "./UdpConnector";

const FLUSH_INTERVAL_MS = 200;

// Result statuses worth showing in the tower (active/finished/dnf/dsq/nc/retired)
const VISIBLE_RESULT_STATUSES = new Set([2, 3, 4, 5, 6, 7]);

interface CarTiming {
	bestLapMs: number | null;
	/** completed sectors of the lap currently being driven (ms) */
	liveSectors: [number | null, number | null];
	/** sectors of the last completed lap, [s1, s2, s3] in ms */
	lastLapSectors: [number | null, number | null, number | null];
	bestSectorsMs: [number | null, number | null, number | null];
	lastSeenLapNum: number;
	retired: boolean;
}

const emptyTiming = (): CarTiming => ({
	bestLapMs: null,
	liveSectors: [null, null],
	lastLapSectors: [null, null, null],
	bestSectorsMs: [null, null, null],
	lastSeenLapNum: 0,
	retired: false,
});

function formatSector(ms: number): string {
	return (ms / 1000).toFixed(3);
}

function clockFromSeconds(total: number): string {
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = Math.floor(total % 60);
	if (h > 0)
		return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
	return `${m}:${s.toString().padStart(2, "0")}`;
}

function titleCase(word: string): string {
	const first = word[0];
	if (!first) return word;
	return first.toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Connector for the F1 24/25/26 (EA/Codemasters) UDP telemetry broadcast.
 *
 * In-game: Settings → Telemetry Settings → UDP Telemetry On, format
 * 2024/2025/2026, pointed at this machine on the configured port (default
 * 20777).
 */
export class F1UdpConnector extends UdpConnector {
	private sessionUID: bigint = 0n;
	private session: F1SessionData | null = null;
	private participants: F1Participant[] = [];
	private lapData: F1LapData[] = [];
	private carStatus: F1CarStatus[] = [];
	private telemetry: F1CarTelemetry[] = [];
	private timing: CarTiming[] = [];

	// Session-wide bests for purple sectors / fastest lap
	private overallBestLapMs: number | null = null;
	private overallBestLapCarIdx = -1;
	private overallBestSectorsMs: [
		number | null,
		number | null,
		number | null,
	] = [null, null, null];

	// Flag state driven by event packets
	private redFlag = false;
	private chequered = false;
	private safetyCarEnding = false;

	private lastFlushAt = 0;
	private lastRankingSessionType: number | null = null;
	private badFormatLogged = false;
	private codeByIdx = new Map<number, string>();
	private usedCodes = new Set<string>();

	private codeFor(idx: number, p: F1Participant): string {
		const existing = this.codeByIdx.get(idx);
		if (existing) return existing;
		const base = driverCode(p.name || `#${p.raceNumber}`);
		let code = base;
		let n = 2;
		while (this.usedCodes.has(code)) {
			code = `${base.slice(0, 2)}${n}`;
			n++;
		}
		this.codeByIdx.set(idx, code);
		this.usedCodes.add(code);
		return code;
	}

	protected override handlePacket(
		msg: Buffer,
		_rinfo: dgram.RemoteInfo,
	): void {
		const view = new DataView(msg.buffer, msg.byteOffset, msg.byteLength);
		const header = parseHeader(view);
		if (!header) return;
		if (
			header.packetFormat !== F1_PACKET_FORMAT_2024 &&
			header.packetFormat !== F1_PACKET_FORMAT_2025 &&
			header.packetFormat !== F1_PACKET_FORMAT_2026
		) {
			if (!this.badFormatLogged) {
				this.badFormatLogged = true;
				log.warn("F1UdpConnector: unsupported packet format", {
					format: header.packetFormat,
					hint: "set UDP Format to 2024, 2025, or 2026 in the game's telemetry settings",
				});
			}
			return;
		}

		if (header.sessionUID !== this.sessionUID) {
			this.sessionUID = header.sessionUID;
			this.resetSessionState();
		}

		switch (header.packetId) {
			case F1PacketId.Session: {
				const s = parseSessionPacket(view);
				if (s) {
					this.session = s;
					if (s.safetyCarStatus === 0) this.safetyCarEnding = false;
					this.flush();
				}
				break;
			}
			case F1PacketId.LapData: {
				const laps = parseLapDataPacket(view, header.packetFormat);
				if (laps) {
					this.updateTiming(laps);
					this.lapData = laps;
					this.flush();
				}
				break;
			}
			case F1PacketId.Participants: {
				const p = parseParticipantsPacket(view, header.packetFormat);
				if (p) this.participants = p;
				break;
			}
			case F1PacketId.CarTelemetry: {
				const t = parseCarTelemetryPacket(view, header.packetFormat);
				if (t) this.telemetry = t;
				break;
			}
			case F1PacketId.CarStatus: {
				const cs = parseCarStatusPacket(view, header.packetFormat);
				if (cs) this.carStatus = cs;
				break;
			}
			case F1PacketId.Event:
				this.handleEvent(view);
				break;
		}
	}

	override stop(): void {
		super.stop();
		this.resetSessionState();
		this.sessionUID = 0n;
	}

	private resetSessionState(): void {
		this.session = null;
		this.participants = [];
		this.lapData = [];
		this.carStatus = [];
		this.telemetry = [];
		this.timing = [];
		this.overallBestLapMs = null;
		this.overallBestLapCarIdx = -1;
		this.overallBestSectorsMs = [null, null, null];
		this.redFlag = false;
		this.chequered = false;
		this.safetyCarEnding = false;
		this.codeByIdx.clear();
		this.usedCodes.clear();
	}

	private handleEvent(view: DataView): void {
		const ev = parseEventPacket(view);
		if (!ev) return;
		log.debug("F1UdpConnector: event", { code: ev.code });
		switch (ev.code) {
			case "SSTA":
				this.redFlag = false;
				this.chequered = false;
				this.safetyCarEnding = false;
				break;
			case "RDFL":
				this.redFlag = true;
				break;
			case "CHQF":
			case "SEND":
				this.chequered = true;
				break;
			case "FTLP": {
				const e = ev as { vehicleIdx: number; lapTimeSec: number };
				this.overallBestLapMs = Math.round(e.lapTimeSec * 1000);
				this.overallBestLapCarIdx = e.vehicleIdx;
				break;
			}
			case "RTMT": {
				const e = ev as { vehicleIdx: number };
				this.carTiming(e.vehicleIdx).retired = true;
				break;
			}
			case "SCAR": {
				// eventType 1 = returning (in this lap), 2/3 = gone
				const e = ev as { eventType: number };
				this.safetyCarEnding = e.eventType === 1;
				break;
			}
		}
		this.flush(true);
	}

	private carTiming(idx: number): CarTiming {
		let t = this.timing[idx];
		if (!t) {
			t = emptyTiming();
			this.timing[idx] = t;
		}
		return t;
	}

	/**
	 * Per lap-data packet: detect completed laps and sectors, and roll the
	 * live sector splits into per-car and session bests.
	 */
	private updateTiming(laps: F1LapData[]): void {
		laps.forEach((lap, idx) => {
			if (!VISIBLE_RESULT_STATUSES.has(lap.resultStatus)) return;
			const t = this.carTiming(idx);

			if (lap.currentLapNum > t.lastSeenLapNum) {
				// Lap rolled over — lastLapTimeMs is the lap whose s1/s2 we
				// captured live; derive s3 from the remainder.
				if (t.lastSeenLapNum > 0 && lap.lastLapTimeMs > 0) {
					const [s1, s2] = t.liveSectors;
					const s3 =
						s1 !== null && s2 !== null
							? lap.lastLapTimeMs - s1 - s2
							: null;
					t.lastLapSectors = [s1, s2, s3 && s3 > 0 ? s3 : null];
					for (const s of [0, 1, 2] as const) {
						const v = t.lastLapSectors[s];
						if (v === null) continue;
						const personal = t.bestSectorsMs[s];
						if (personal === null || v < personal)
							t.bestSectorsMs[s] = v;
						const overall = this.overallBestSectorsMs[s];
						if (overall === null || v < overall)
							this.overallBestSectorsMs[s] = v;
					}
					if (t.bestLapMs === null || lap.lastLapTimeMs < t.bestLapMs)
						t.bestLapMs = lap.lastLapTimeMs;
					if (
						this.overallBestLapMs === null ||
						lap.lastLapTimeMs < this.overallBestLapMs
					) {
						this.overallBestLapMs = lap.lastLapTimeMs;
						this.overallBestLapCarIdx = idx;
					}
				}
				t.lastSeenLapNum = lap.currentLapNum;
				t.liveSectors = [null, null];
			}

			if (lap.sector >= 1 && lap.sector1Ms > 0)
				t.liveSectors[0] = lap.sector1Ms;
			if (lap.sector >= 2 && lap.sector2Ms > 0)
				t.liveSectors[1] = lap.sector2Ms;
		});
	}

	// ── Building the AppState patch ──────────────────────────────────────────

	private flush(force = false): void {
		if (!this.session || this.lapData.length === 0) return;
		const now = Date.now();
		if (!force && now - this.lastFlushAt < FLUSH_INTERVAL_MS) return;
		this.lastFlushAt = now;

		const s = this.session;
		const race = isRaceSession(s.sessionType);
		const syncRanking = this.lastRankingSessionType !== s.sessionType;
		if (syncRanking) this.lastRankingSessionType = s.sessionType;
		const drivers = this.buildDrivers(race);
		const leaderLap = race
			? Math.max(
					0,
					...this.lapData
						.filter((l) =>
							VISIBLE_RESULT_STATUSES.has(l.resultStatus),
						)
						.map((l) => l.currentLapNum),
				)
			: null;

		this.applyPatch({
			session: {
				name: sessionTypeName(s.sessionType),
				type: race ? "laps" : "timed",
				lap: leaderLap,
				totalLaps: race ? s.totalLaps : null,
				timeRemaining: race
					? null
					: clockFromSeconds(s.sessionTimeLeft),
				circuitKey: F1_TRACKS[s.trackId] ?? "",
				sessionSegment: sessionSegment(s.sessionType),
				isFinalLap:
					race && leaderLap !== null && s.totalLaps > 0
						? leaderLap >= s.totalLaps
						: false,
			},
			drivers,
			...(syncRanking
				? {
						graphics: {
							tower: {
								ranking: race ? "distance" : "laptime",
							},
						},
					}
				: {}),
			trackStatus: this.buildTrackStatus(),
			safetyCar: {
				deployed: s.safetyCarStatus === 1 || s.safetyCarStatus === 2,
				type:
					s.safetyCarStatus === 1
						? "sc"
						: s.safetyCarStatus === 2
							? "vsc"
							: null,
				ending: this.safetyCarEnding,
			},
			trackMap: {
				miniSectorFlags: s.marshalZoneFlags.map((f) =>
					f === 4 ? "red" : f === 3 ? "yellow" : "green",
				),
				// Rebuilt from scratch each tick — replace() rather than merge,
				// so a driver who drops out loses their track-map dot instead
				// of it lingering forever at its last position.
				driverPositions: replace(this.buildTrackPositions()),
			},
		});
	}

	private buildTrackStatus(): TrackStatus {
		const s = this.session;
		if (!s) return "green";
		if (this.redFlag) return "red";
		if (this.chequered) return "chequered";
		if (s.safetyCarStatus === 1)
			return this.safetyCarEnding ? "safety_car_ending" : "safety_car";
		if (s.safetyCarStatus === 2)
			return this.safetyCarEnding ? "vsc_ending" : "vsc";
		const zoneYellows = s.marshalZoneFlags.filter((f) => f === 3).length;
		if (zoneYellows >= 2) return "fcy";
		if (zoneYellows === 1 || this.carStatus.some((c) => c.fiaFlags === 3))
			return "yellow";
		return "green";
	}

	private buildDrivers(race: boolean): Driver[] {
		const rows: Array<{
			idx: number;
			lap: F1LapData;
			p: F1Participant;
		}> = [];
		this.lapData.forEach((lap, idx) => {
			if (!VISIBLE_RESULT_STATUSES.has(lap.resultStatus)) return;
			const p = this.participants[idx];
			if (!p) return;
			if (lap.carPosition === 0) return;
			rows.push({ idx, lap, p });
		});
		rows.sort((a, b) => a.lap.carPosition - b.lap.carPosition);

		const leaderLapNum = rows[0]?.lap.currentLapNum ?? 0;
		// In non-race sessions positions are ordered by best lap, so gaps are
		// deltas between best laps rather than the race time deltas.
		const sessionBestMs = this.overallBestLapMs;
		let prevBestMs: number | null = null;

		return rows.map(({ idx, lap, p }, rowIdx) => {
			const cs = this.carStatus[idx];
			const tel = this.telemetry[idx];
			const t = this.carTiming(idx);
			const team = teamInfo(p.teamId);
			const isLeader = rowIdx === 0;

			let gap: string;
			let interval: string;
			if (race) {
				const lapsDown = leaderLapNum - lap.currentLapNum;
				if (isLeader) {
					gap = "LEADER";
					interval = "---";
				} else if (lapsDown > 0) {
					gap = `+${lapsDown} LAP${lapsDown > 1 ? "S" : ""}`;
					interval = formatGap(lap.deltaToCarInFrontMs / 1000, false);
				} else {
					gap = formatGap(lap.deltaToRaceLeaderMs / 1000, false);
					interval = formatGap(lap.deltaToCarInFrontMs / 1000, false);
				}
			} else {
				const best = t.bestLapMs;
				if (isLeader || best === null || sessionBestMs === null) {
					gap = isLeader ? "LEADER" : "---";
					interval = "---";
				} else {
					gap = formatGap((best - sessionBestMs) / 1000, false);
					interval =
						prevBestMs === null
							? "---"
							: formatGap((best - prevBestMs) / 1000, false);
				}
				if (t.bestLapMs !== null) prevBestMs = t.bestLapMs;
			}

			let status: DriverStatus = "racing";
			if (lap.pitStatus === 1 || lap.pitStatus === 2) status = "pit_in";
			else if (lap.driverStatus === 3) status = "pit_out";
			if (lap.resultStatus === 4 || lap.resultStatus === 7 || t.retired)
				status = "dnf";
			else if (lap.resultStatus === 5) status = "dsq";
			else if (lap.resultStatus === 6) status = "out";

			const penalties: Driver["penalties"] = [];
			if (lap.penaltiesSec > 0)
				penalties.push({ type: `+${lap.penaltiesSec}s`, active: true });
			for (let i = 0; i < lap.numUnservedDriveThroughPens; i++)
				penalties.push({ type: "DT", active: true });
			for (let i = 0; i < lap.numUnservedStopGoPens; i++)
				penalties.push({ type: "S&G", active: true });

			const nameParts = p.name.split(/\s+/).filter(Boolean);
			const lastName = titleCase(
				nameParts[nameParts.length - 1] ?? p.name,
			);
			const firstName = nameParts.slice(0, -1).map(titleCase).join(" ");

			return {
				position: lap.carPosition,
				code: this.codeFor(idx, p),
				number: p.raceNumber,
				firstName,
				lastName,
				teamName: team.name,
				teamColour: team.colour,
				tyre: (F1_VISUAL_TYRES[cs?.visualTyreCompound ?? -1] ??
					"medium") as TyreCompound,
				tyreAge: cs?.tyresAgeLaps ?? 0,
				tyreIsNew: (cs?.tyresAgeLaps ?? 0) === 0,
				gap,
				interval,
				lastLap: formatLapTime(lap.lastLapTimeMs / 1000),
				fastestLap:
					t.bestLapMs !== null
						? formatLapTime(t.bestLapMs / 1000)
						: null,
				isFastestLap: idx === this.overallBestLapCarIdx,
				sectors: this.buildSectors(lap, t),
				drs: tel?.drsOpen
					? "active"
					: cs?.drsAllowed
						? "available"
						: "off",
				status,
				pitStops: lap.numPitStops,
				positionChange:
					race && lap.gridPosition > 0
						? lap.gridPosition - lap.carPosition
						: 0,
				penalties,
				inFight: null,
			};
		});
	}

	private buildSectors(lap: F1LapData, t: CarTiming): SectorTime[] {
		// Show the in-progress lap's sectors as they complete; fall back to
		// the last completed lap so the tower isn't blank between laps.
		const values: Array<number | null> = [
			t.liveSectors[0] ?? t.lastLapSectors[0],
			t.liveSectors[1] ?? t.lastLapSectors[1],
			t.lastLapSectors[2],
		];
		return values.map((v, s) => {
			if (v === null) return { time: null, status: "grey" as const };
			let status: SectorTime["status"] = "white";
			const overallBest = this.overallBestSectorsMs[s] ?? null;
			const personalBest = t.bestSectorsMs[s] ?? null;
			if (overallBest !== null && v <= overallBest) status = "purple";
			else if (personalBest !== null && v <= personalBest)
				status = "green";
			else if (lap.currentLapInvalid) status = "yellow";
			return { time: formatSector(v), status };
		});
	}

	private buildTrackPositions(): Record<string, number> {
		const s = this.session;
		if (!s?.trackLength) return {};
		const positions: Record<string, number> = {};
		this.lapData.forEach((lap, idx) => {
			const p = this.participants[idx];
			if (!p || !VISIBLE_RESULT_STATUSES.has(lap.resultStatus)) return;
			const frac = lap.lapDistance / s.trackLength;
			positions[this.codeFor(idx, p)] = ((frac % 1) + 1) % 1;
		});
		return positions;
	}
}
