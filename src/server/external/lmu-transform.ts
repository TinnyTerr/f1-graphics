import type {
	Driver,
	DriverStatus,
	TrackStatus,
} from "../../client/shared/types";
import type {
	LmuOverlayState,
	LmuSessionInfo,
	LmuStandingsBody,
	LmuVehicle,
} from "./lmu-types";

const CLASS_COLOURS: Record<string, string> = {
	Hyper: "#e10600",
	LMH: "#e10600",
	LMP2: "#0067ff",
	LMGT3: "#00c853",
	GT3: "#00c853",
	GTE: "#ffd700",
};

export function driverCode(fullName: string): string {
	const parts = fullName.trim().split(/\s+/);
	const last = parts[parts.length - 1] ?? fullName;
	return last.slice(0, 3).toUpperCase().padEnd(3, "X");
}

export function formatLapTime(seconds: number): string | null {
	if (seconds <= 0) return null;
	const m = Math.floor(seconds / 60);
	const s = seconds % 60;
	return `${m}:${s.toFixed(3).padStart(6, "0")}`;
}

export function formatGap(seconds: number, isLeader: boolean): string {
	if (isLeader) return "LEADER";
	if (seconds < 0) return "---";
	return `+${seconds.toFixed(3)}`;
}

export function formatTimeRemaining(
	current: number,
	end: number,
): string | null {
	const remaining = end - current;
	if (remaining <= 0) return null;
	const h = Math.floor(remaining / 3600);
	const m = Math.floor((remaining % 3600) / 60);
	const s = Math.floor(remaining % 60);
	if (h > 0)
		return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
	return `${m}:${s.toString().padStart(2, "0")}`;
}

export function isLmuRaceSession(lmuSession: string): boolean {
	return lmuSession.toLowerCase().includes("race");
}

export function sessionTypeFromLmu(
	input: string | LmuSessionInfo,
): "laps" | "timed" {
	if (typeof input === "string") {
		const s = input.toLowerCase();
		if (s.includes("race") && !s.includes("timed")) return "laps";
		return "timed";
	}
	if (!isLmuRaceSession(input.session ?? "")) return "timed";
	const hasLapLimit =
		typeof input.maximumLaps === "number" &&
		input.maximumLaps > 0 &&
		input.maximumLaps < 100_000;
	const hasTimeLimit =
		Number.isFinite(input.endEventTime) &&
		input.endEventTime > 0 &&
		input.endEventTime < 10_000_000;
	if (hasLapLimit && !hasTimeLimit) return "laps";
	if (hasTimeLimit) return "timed";
	return hasLapLimit ? "laps" : "timed";
}

export function classColor(carClass: string, teamName: string): string {
	if (CLASS_COLOURS[carClass]) return CLASS_COLOURS[carClass];
	let h = 0;
	for (let i = 0; i < teamName.length; i++)
		h = (h * 31 + teamName.charCodeAt(i)) | 0;
	return `hsl(${(h >>> 0) % 360}, 65%, 52%)`;
}

export function overlayStateToTrackStatus(
	overlay: LmuOverlayState,
): TrackStatus {
	const p = overlay.primaryOverlays;
	const u = overlay.uiFlagStatus;
	if (!p && !u) return "green";
	if (p?.redFlag || u?.red) return "red";
	if (p?.safetyCar) return "safety_car";
	if (p?.fullCourseYellow) return "fcy";
	if (p?.yellowFlag || u?.yellow) return "yellow";
	if (p?.checkeredFlag || u?.checkered) return "chequered";
	return "green";
}

export function sessionInfoToTrackStatus(info: LmuSessionInfo): TrackStatus {
	const sectors = Array.isArray(info.sectorFlag) ? info.sectorFlag : [];
	if (sectors.some((f) => f === "RED")) return "red";
	const yf = info.yellowFlagState;
	if (yf === "DOUBLE_YELLOW") return "fcy";
	if (
		yf === "PENDING" ||
		yf === "CAUTION" ||
		yf === "CAUTION_LAPS" ||
		yf === "CAUTION_VEL" ||
		yf === "YELLOW" ||
		yf === "RESUME"
	)
		return "yellow";
	if (info.gamePhase === 6) return "yellow";
	if (sectors.some((f) => f === "YELLOW" || f === "DOUBLE_YELLOW"))
		return "yellow";
	return "green";
}

export function gpStringToTrackStatus(gp: string): TrackStatus {
	switch (gp) {
		case "GREEN":
			return "green";
		case "YELLOW":
			return "yellow";
		case "FULL_COURSE_YELLOW":
		case "FCY":
			return "fcy";
		case "RED":
			return "red";
		case "SAFETY_CAR":
			return "safety_car";
		case "SAFETY_CAR_ENDING":
		case "SAFETY_CAR_IN_THIS_LAP":
			return "safety_car_ending";
		case "VSC":
			return "vsc";
		case "VSC_ENDING":
			return "vsc_ending";
		case "CHECKERED":
		case "CHEQUERED":
			return "chequered";
		default:
			return "green";
	}
}

const TRACK_STATUS_PRIORITY: TrackStatus[] = [
	"red",
	"safety_car",
	"safety_car_ending",
	"vsc",
	"vsc_ending",
	"fcy",
	"yellow",
	"chequered",
	"green",
];

export function mostSevereTrackStatus(...statuses: TrackStatus[]): TrackStatus {
	let best = TRACK_STATUS_PRIORITY.length - 1;
	for (const s of statuses) {
		const idx = TRACK_STATUS_PRIORITY.indexOf(s);
		if (idx !== -1 && idx < best) best = idx;
	}
	return TRACK_STATUS_PRIORITY[best] ?? "green";
}

export function standingsToDrivers(
	bodies: LmuStandingsBody[],
	vehicleMap: Map<string, LmuVehicle>,
	codeFor?: (body: LmuStandingsBody) => string,
): { drivers: Driver[]; classNames: string[] } {
	const seenSlots = new Set<number>();
	const valid = bodies.filter((b) => {
		if (!b.driverName?.trim()) return false;
		if (seenSlots.has(b.slotID)) return false;
		seenSlots.add(b.slotID);
		return true;
	});
	valid.sort((a, b) => {
		const pa = a.position > 0 ? a.position : Number.POSITIVE_INFINITY;
		const pb = b.position > 0 ? b.position : Number.POSITIVE_INFINITY;
		if (pa !== pb) return pa - pb;
		if (b.lapsCompleted !== a.lapsCompleted)
			return b.lapsCompleted - a.lapsCompleted;
		if (a.timeBehindLeader !== b.timeBehindLeader)
			return a.timeBehindLeader - b.timeBehindLeader;
		return a.slotID - b.slotID;
	});

	const classNames: string[] = [];
	for (const b of valid) {
		if (b.carClass && !classNames.includes(b.carClass))
			classNames.push(b.carClass);
	}

	const classLeaderTime: Record<string, number> = {};
	const classLeaderLaps: Record<string, number> = {};
	const classPrevTime: Record<string, number> = {};
	const classPos: Record<string, number> = {};
	const usedCodes = new Set<string>();

	const drivers: Driver[] = valid.map((b, overallIdx) => {
		const vehicle = vehicleMap.get(b.vehicleFilename);
		const parts = b.driverName.trim().split(/\s+/);
		const firstName = parts.slice(0, -1).join(" ") || "";
		const lastName = parts[parts.length - 1] || b.driverName;
		let code = codeFor ? codeFor(b) : driverCode(b.driverName);
		if (usedCodes.has(code)) {
			const base = code.slice(0, 2);
			let n = 2;
			while (usedCodes.has(`${base}${n}`)) n++;
			code = `${base}${n}`;
		}
		usedCodes.add(code);
		const colour = classColor(b.carClass, b.fullTeamName);
		const isLeader = overallIdx === 0;
		const cls = b.carClass || "";

		const pos = (classPos[cls] ?? 0) + 1;
		classPos[cls] = pos;
		const isClassLeader = pos === 1;

		let cGap: string;
		let cInterval: string;
		if (isClassLeader) {
			classLeaderTime[cls] = b.timeBehindLeader;
			classLeaderLaps[cls] = b.lapsCompleted;
			classPrevTime[cls] = b.timeBehindLeader;
			cGap = "LEADER";
			cInterval = "---";
		} else {
			const classLapsDown =
				(classLeaderLaps[cls] ?? b.lapsCompleted) - b.lapsCompleted;
			const gapToClassLeader =
				b.timeBehindLeader - (classLeaderTime[cls] ?? 0);
			const gapToPrev = b.timeBehindLeader - (classPrevTime[cls] ?? 0);
			classPrevTime[cls] = b.timeBehindLeader;
			cGap =
				classLapsDown > 0
					? `+${classLapsDown} LAP${classLapsDown > 1 ? "S" : ""}`
					: formatGap(Math.max(0, gapToClassLeader), false);
			cInterval = formatGap(Math.max(0, gapToPrev), false);
		}

		const overallGap =
			!isLeader && b.lapsBehindLeader > 0
				? `+${b.lapsBehindLeader} LAP${b.lapsBehindLeader > 1 ? "S" : ""}`
				: formatGap(b.timeBehindLeader, isLeader);

		let status: DriverStatus = "racing";
		if (b.pitting || b.inGarageStall) status = "pit_in";
		if (b.finishStatus === "FSTAT_DNF") status = "dnf";
		if (b.finishStatus === "FSTAT_DQ") status = "dsq";

		return {
			position: overallIdx + 1,
			code,
			number: Number(b.carNumber) || b.slotID,
			firstName,
			lastName,
			teamName: vehicle?.fullTeam ?? b.fullTeamName,
			teamColour: colour,
			tyre: "medium" as const,
			tyreAge: 0,
			tyreIsNew: true,
			gap: overallGap,
			interval: isLeader ? "---" : formatGap(b.timeBehindNext, false),
			lastLap: formatLapTime(b.lastLapTime),
			fastestLap: formatLapTime(b.bestLapTime),
			isFastestLap: false,
			sectors: [
				{ time: null, status: "grey" as const },
				{ time: null, status: "grey" as const },
				{ time: null, status: "grey" as const },
			],
			drs: "off" as const,
			status,
			pitStops: b.pitstops,
			positionChange: 0,
			penalties: b.penalties > 0 ? [{ type: "S&G", active: true }] : [],
			inFight: null,
			class: cls || undefined,
			classColor: cls ? colour : undefined,
			classPosition: pos,
			classGap: cGap,
			classInterval: cInterval,
		};
	});

	return { drivers, classNames };
}

export function formatCheckpointTime(totalSeconds: number): string {
	const m = Math.floor(totalSeconds / 60);
	const s = Math.floor(totalSeconds % 60);
	const cs = Math.floor((totalSeconds % 1) * 100);
	return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}.${cs.toString().padStart(2, "0")}`;
}
