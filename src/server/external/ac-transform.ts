import type {
	Driver,
	SectorTime,
	TrackStatus,
	TyreCompound,
} from "../../client/shared/types";
import type { AcCarSnapshot, AcSnapshot } from "./ac-types";
import { classColor, formatLapTime } from "./lmu-transform";

/** Map AC's numeric `ac.SessionType` to the overlay's session category. */
export function acSessionType(
	type: number,
	isTimed: boolean,
): "laps" | "timed" {
	// 3 = Race. A lapped race is "laps"; everything else is timed.
	if (type === 3 && !isTimed) return "laps";
	return "timed";
}

const SESSION_TYPE_NAMES: Record<number, string> = {
	0: "Session",
	1: "Practice",
	2: "Qualifying",
	3: "Race",
	4: "Hotlap",
	5: "Time Attack",
	6: "Drift",
	7: "Drag",
};

export function acSessionTypeName(type: number): string {
	return SESSION_TYPE_NAMES[type] ?? "Session";
}

/** Best-effort tyre compound classification from AC's short compound name. */
export function tyreCompound(name: string): TyreCompound {
	const n = name.toLowerCase();
	if (n.includes("wet") || n === "w") return "wet";
	if (n.includes("inter") || n === "i") return "inter";
	if (n.includes("hard") || n.startsWith("h")) return "hard";
	if (n.includes("medium") || n.startsWith("m")) return "medium";
	if (n.includes("soft") || n.startsWith("s")) return "soft";
	return "medium";
}

/** AC flag colour → overlay TrackStatus. */
export function acFlagToTrackStatus(flag: string): TrackStatus {
	switch (flag.toLowerCase()) {
		case "yellow":
			return "yellow";
		case "red":
			return "red";
		case "white":
			return "green";
		case "checkered":
		case "chequered":
		case "checkard":
			return "chequered";
		default:
			return "green";
	}
}

function emptySectors(): SectorTime[] {
	return [
		{ time: null, status: "grey" },
		{ time: null, status: "grey" },
		{ time: null, status: "grey" },
	];
}

/**
 * Build overlay `Driver` rows from an AC snapshot. Cars are ordered by their
 * reported `position`; gap is taken from `gapToLeaderMs` (falling back to a
 * leader-relative computation), and interval is the delta to the car ahead.
 *
 * `codeFor` maps a car's stable `index` to a unique driver code — the connector
 * owns this so codes never collide (AC grids routinely repeat surnames), which
 * would otherwise duplicate code-keyed overlay rows and thrash React.
 */
export function snapshotToDrivers(
	snapshot: AcSnapshot,
	codeFor: (car: AcCarSnapshot) => string,
): Driver[] {
	const cars = snapshot.cars
		.filter((c) => c.connected)
		.slice()
		.sort((a, b) => a.position - b.position);

	const leader = cars[0];
	if (!leader) return [];

	const isRace = snapshot.session.sessionType === 3;

	// Gap to leader in seconds: prefer the reported value, otherwise derive
	// from total race time (race) or best-lap delta (qual/practice).
	const gapSecOf = (c: AcCarSnapshot): number => {
		if (c.gapToLeaderMs >= 0) return c.gapToLeaderMs / 1000;
		if (isRace && c.totalTimeMs > 0 && leader.totalTimeMs > 0)
			return (c.totalTimeMs - leader.totalTimeMs) / 1000;
		if (!isRace && c.bestLapMs > 0 && leader.bestLapMs > 0)
			return (c.bestLapMs - leader.bestLapMs) / 1000;
		return -1;
	};

	const gaps = cars.map(gapSecOf);

	// Fastest lap of the field (purple highlight).
	let fastestMs = Number.POSITIVE_INFINITY;
	for (const c of cars)
		if (c.bestLapMs > 0 && c.bestLapMs < fastestMs) fastestMs = c.bestLapMs;

	return cars.map((c, i) => {
		const parts = c.driverName.trim().split(/\s+/);
		const firstName = parts.length > 1 ? parts.slice(0, -1).join(" ") : "";
		const lastName = parts[parts.length - 1] ?? c.driverName;
		const gapSec = gaps[i] ?? -1;
		const aheadGap = i > 0 ? (gaps[i - 1] ?? -1) : -1;
		const intervalSec =
			gapSec >= 0 && aheadGap >= 0 ? gapSec - aheadGap : -1;

		const status: Driver["status"] = c.isRetired
			? "dnf"
			: c.isInPit
				? "pit_in"
				: c.isInPitlane
					? "pit_out"
					: "racing";

		const bestLap =
			c.bestLapMs > 0 ? formatLapTime(c.bestLapMs / 1000) : null;

		return {
			position: c.position,
			code: codeFor(c),
			number: c.number,
			firstName,
			lastName,
			teamName: c.teamName || c.carName,
			teamColour: classColor("", c.teamName || c.carName),
			tyre: tyreCompound(c.compound),
			tyreAge: 0,
			tyreIsNew: false,
			gap:
				i === 0
					? "LEADER"
					: gapSec >= 0
						? `+${gapSec.toFixed(3)}`
						: "---",
			interval:
				i === 0
					? "LEADER"
					: intervalSec >= 0
						? `+${intervalSec.toFixed(3)}`
						: "---",
			lastLap: c.lastLapMs > 0 ? formatLapTime(c.lastLapMs / 1000) : null,
			fastestLap: bestLap,
			isFastestLap: c.bestLapMs > 0 && c.bestLapMs === fastestMs,
			sectors: emptySectors(),
			drs: "off",
			status,
			pitStops: 0,
			positionChange: 0,
			penalties: [],
			inFight: null,
		};
	});
}
