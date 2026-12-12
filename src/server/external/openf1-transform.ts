import type {
	Driver,
	RaceControlMessage,
	SectorTime,
	SessionInfo,
	TrackStatus,
	TyreCompound,
} from "../../client/shared/types";
import type {
	OpenF1Driver,
	OpenF1Interval,
	OpenF1Lap,
	OpenF1Position,
	OpenF1RaceControl,
	OpenF1Session,
	OpenF1Stint,
} from "./openf1-types";

export function formatLapTime(secs: number | null): string | null {
	if (secs === null || secs <= 0) return null;
	const m = Math.floor(secs / 60);
	const s = secs - m * 60;
	return `${m}:${s.toFixed(3).padStart(6, "0")}`;
}

export function tyreCompound(compound: string): TyreCompound {
	switch (compound.toUpperCase()) {
		case "SOFT":
			return "soft";
		case "MEDIUM":
			return "medium";
		case "HARD":
			return "hard";
		case "INTERMEDIATE":
			return "inter";
		case "WET":
			return "wet";
		default:
			return "medium";
	}
}

export function openf1SessionToInfo(s: OpenF1Session): Partial<SessionInfo> {
	const name = s.session_name;
	const isRace = name === "Race" || name === "Sprint";
	let sessionSegment: SessionInfo["sessionSegment"] = null;
	if (name === "Qualifying 1") sessionSegment = "Q1";
	else if (name === "Qualifying 2") sessionSegment = "Q2";
	else if (name === "Qualifying 3") sessionSegment = "Q3";

	return {
		name: `${s.meeting_name} – ${s.session_name}`,
		type: isRace ? "laps" : "timed",
		circuitKey: String(s.circuit_key),
		sessionSegment,
		isFinalLap: false,
	};
}

export function latestPerDriver<
	T extends { driver_number: number; date: string },
>(items: T[]): Map<number, T> {
	const map = new Map<number, T>();
	for (const item of items) {
		const existing = map.get(item.driver_number);
		if (!existing || item.date > existing.date)
			map.set(item.driver_number, item);
	}
	return map;
}

export function latestStintPerDriver(
	stints: OpenF1Stint[],
): Map<number, OpenF1Stint> {
	const map = new Map<number, OpenF1Stint>();
	for (const s of stints) {
		const existing = map.get(s.driver_number);
		if (!existing || s.stint_number > existing.stint_number)
			map.set(s.driver_number, s);
	}
	return map;
}

export function bestLapPerDriver(laps: OpenF1Lap[]): Map<number, OpenF1Lap> {
	const map = new Map<number, OpenF1Lap>();
	for (const lap of laps) {
		if (lap.lap_duration === null || lap.is_pit_out_lap) continue;
		const existing = map.get(lap.driver_number);
		if (!existing?.lap_duration || lap.lap_duration < existing.lap_duration)
			map.set(lap.driver_number, lap);
	}
	return map;
}

export function lastLapPerDriver(laps: OpenF1Lap[]): Map<number, OpenF1Lap> {
	const map = new Map<number, OpenF1Lap>();
	for (const lap of laps) {
		if (lap.lap_duration === null) continue;
		const existing = map.get(lap.driver_number);
		if (!existing || lap.lap_number > existing.lap_number)
			map.set(lap.driver_number, lap);
	}
	return map;
}

function pitStopsFromStints(
	stints: OpenF1Stint[],
	driverNumber: number,
): number {
	const ds = stints.filter((s) => s.driver_number === driverNumber);
	if (ds.length === 0) return 0;
	return Math.max(...ds.map((s) => s.stint_number)) - 1;
}

function segmentsToSectors(
	seg1: number[] | null,
	seg2: number[] | null,
	seg3: number[] | null,
	dur1: number | null,
	dur2: number | null,
	dur3: number | null,
): SectorTime[] {
	// OpenF1 segment values: 2049=purple, 2048=green, 2051=yellow/slow
	const segStatus = (segs: number[] | null): SectorTime["status"] => {
		if (!segs || segs.length === 0) return "grey";
		const has = (v: number) => segs.includes(v);
		if (has(2049)) return "purple";
		if (has(2048)) return "green";
		return "yellow";
	};
	return [
		{ time: formatLapTime(dur1), status: dur1 ? segStatus(seg1) : "grey" },
		{ time: formatLapTime(dur2), status: dur2 ? segStatus(seg2) : "grey" },
		{ time: formatLapTime(dur3), status: dur3 ? segStatus(seg3) : "grey" },
	];
}

export function buildDrivers(
	of1Drivers: OpenF1Driver[],
	positions: Map<number, OpenF1Position>,
	intervals: Map<number, OpenF1Interval>,
	stints: Map<number, OpenF1Stint>,
	allStints: OpenF1Stint[],
	bestLaps: Map<number, OpenF1Lap>,
	lastLaps: Map<number, OpenF1Lap>,
): Driver[] {
	// Find overall fastest lap for isFastestLap flag
	let overallFastestDriver: number | null = null;
	let overallFastestTime = Number.POSITIVE_INFINITY;
	for (const [dn, lap] of bestLaps) {
		if (
			lap.lap_duration !== null &&
			lap.lap_duration < overallFastestTime
		) {
			overallFastestTime = lap.lap_duration;
			overallFastestDriver = dn;
		}
	}

	const formatGap = (
		val: number | string | null | undefined,
		isLeader: boolean,
	): string => {
		if (isLeader) return "LEADER";
		if (typeof val === "string") return val;
		if (typeof val !== "number" || !Number.isFinite(val)) return "---";
		if (val === 0) return "LEADER";
		return `+${val.toFixed(3)}`;
	};

	const drivers: Driver[] = of1Drivers.map((d) => {
		const pos = positions.get(d.driver_number);
		const intv = intervals.get(d.driver_number);
		const stint = stints.get(d.driver_number);
		const bestLap = bestLaps.get(d.driver_number);
		const lastLap = lastLaps.get(d.driver_number);
		const pitStops = pitStopsFromStints(allStints, d.driver_number);

		const sectors = lastLap
			? segmentsToSectors(
					lastLap.segments_sector_1,
					lastLap.segments_sector_2,
					lastLap.segments_sector_3,
					lastLap.duration_sector_1,
					lastLap.duration_sector_2,
					lastLap.duration_sector_3,
				)
			: [];

		const position = pos?.position ?? 99;
		const isLeader = position === 1;

		return {
			position,
			code: d.name_acronym,
			number: d.driver_number,
			firstName: d.first_name,
			lastName: d.last_name,
			teamName: d.team_name,
			teamColour: d.team_colour ? `#${d.team_colour}` : "#666666",
			tyre: stint ? tyreCompound(stint.compound) : "medium",
			tyreAge: stint
				? stint.tyre_age_at_start +
					(lastLap?.lap_number ?? stint.lap_start) -
					stint.lap_start
				: 0,
			tyreIsNew: false,
			gap: formatGap(intv?.gap_to_leader, isLeader),
			interval: isLeader ? "---" : formatGap(intv?.interval, false),
			lastLap: formatLapTime(lastLap?.lap_duration ?? null),
			fastestLap: formatLapTime(bestLap?.lap_duration ?? null),
			isFastestLap: overallFastestDriver === d.driver_number,
			sectors,
			drs: "off",
			status: "racing",
			pitStops,
			positionChange: 0,
			penalties: [],
			inFight: null,
		};
	});

	return drivers.sort((a, b) => a.position - b.position);
}

export function flagToTrackStatus(flag: string | null): TrackStatus {
	if (!flag) return "green";
	switch (flag.toUpperCase()) {
		case "GREEN":
		case "CLEAR":
			return "green";
		case "YELLOW":
			return "yellow";
		case "DOUBLE YELLOW":
		case "DOUBLE_YELLOW":
			return "fcy";
		case "RED":
			return "red";
		case "CHEQUERED":
			return "chequered";
		case "SC":
		case "SAFETY CAR":
			return "safety_car";
		case "VSC":
		case "VIRTUAL SAFETY CAR":
			return "vsc";
		default:
			return "green";
	}
}

export function rcMessageFromOpenF1(
	msg: OpenF1RaceControl,
): RaceControlMessage {
	const cat = msg.category?.toUpperCase() ?? "";
	const flag = msg.flag?.toUpperCase() ?? "";
	let priority: RaceControlMessage["priority"] = "info";
	if (flag === "RED" || cat === "INCIDENT") priority = "critical";
	else if (
		flag === "YELLOW" ||
		flag === "DOUBLE YELLOW" ||
		cat === "SAFETYCAR"
	)
		priority = "warning";

	return {
		id: `openf1-${msg.session_key}-${msg.date}-${msg.message.slice(0, 20)}`,
		source: "race_control",
		message: msg.message,
		priority,
		timestamp: new Date(msg.date).getTime(),
	};
}
