// F1 24/25/26 (EA/Codemasters) UDP telemetry — binary packet layouts and
// parsing, covering packetFormat 2024, 2025, and the F1 25 "2026 Season
// Pack" format (2026). Pure functions over DataView, no Node imports — safe
// to unit-test directly.
//
// Spec: https://answers.ea.com/t5/General-Discussion/F1-24-UDP-Specification/m-p/13745511
// 2026 Season Pack spec: https://forums.ea.com/blog/f1-games-game-info-hub-en/ea-sports%E2%84%A2-f1%C2%AE25-2026-season-pack-udp-specification/12187347
// All multi-byte values are little-endian. A packet is one UDP datagram:
// a 29-byte header followed by a packet-id-specific body. Car arrays are
// always sized F1_MAX_CARS; inactive slots have resultStatus 0/1.

export const F1_HEADER_SIZE = 29;
export const F1_MAX_CARS = 22;

export const F1_PACKET_FORMAT_2024 = 2024;
export const F1_PACKET_FORMAT_2025 = 2025;
export const F1_PACKET_FORMAT_2026 = 2026;

/** Grid size grew from 22 to 24 cars in the 2026 Season Pack format. */
export function maxCarsForFormat(packetFormat: number): number {
	return packetFormat >= F1_PACKET_FORMAT_2026 ? 24 : F1_MAX_CARS;
}

export enum F1PacketId {
	Motion = 0,
	Session = 1,
	LapData = 2,
	Event = 3,
	Participants = 4,
	CarSetups = 5,
	CarTelemetry = 6,
	CarStatus = 7,
	FinalClassification = 8,
	LobbyInfo = 9,
	CarDamage = 10,
	SessionHistory = 11,
	TyreSets = 12,
	MotionEx = 13,
	TimeTrial = 14,
}

export interface F1PacketHeader {
	packetFormat: number;
	gameYear: number;
	packetVersion: number;
	packetId: number;
	sessionUID: bigint;
	sessionTime: number;
	frameIdentifier: number;
	playerCarIndex: number;
}

export function parseHeader(view: DataView): F1PacketHeader | null {
	if (view.byteLength < F1_HEADER_SIZE) return null;
	return {
		packetFormat: view.getUint16(0, true),
		gameYear: view.getUint8(2),
		packetVersion: view.getUint8(5),
		packetId: view.getUint8(6),
		sessionUID: view.getBigUint64(7, true),
		sessionTime: view.getFloat32(15, true),
		frameIdentifier: view.getUint32(19, true),
		playerCarIndex: view.getUint8(27),
	};
}

// ── Session packet (id 1) ────────────────────────────────────────────────────

export interface F1SessionData {
	weather: number;
	totalLaps: number;
	trackLength: number; // metres
	sessionType: number;
	trackId: number;
	sessionTimeLeft: number; // seconds
	sessionDuration: number; // seconds
	/** zoneFlag per marshal zone: -1 invalid, 0 none, 1 green, 2 blue, 3 yellow, 4 red */
	marshalZoneFlags: number[];
	/** 0 none, 1 full safety car, 2 VSC, 3 formation lap */
	safetyCarStatus: number;
}

const MAX_MARSHAL_ZONES = 21;
const MARSHAL_ZONE_SIZE = 5; // float zoneStart + int8 zoneFlag

export function parseSessionPacket(view: DataView): F1SessionData | null {
	const o = F1_HEADER_SIZE;
	if (view.byteLength < o + 126) return null;
	const numMarshalZones = Math.min(view.getUint8(o + 18), MAX_MARSHAL_ZONES);
	const marshalZoneFlags: number[] = [];
	for (let i = 0; i < numMarshalZones; i++)
		marshalZoneFlags.push(view.getInt8(o + 19 + i * MARSHAL_ZONE_SIZE + 4));
	return {
		weather: view.getUint8(o + 0),
		totalLaps: view.getUint8(o + 3),
		trackLength: view.getUint16(o + 4, true),
		sessionType: view.getUint8(o + 6),
		trackId: view.getInt8(o + 7),
		sessionTimeLeft: view.getUint16(o + 9, true),
		sessionDuration: view.getUint16(o + 11, true),
		marshalZoneFlags,
		safetyCarStatus: view.getUint8(
			o + 19 + MAX_MARSHAL_ZONES * MARSHAL_ZONE_SIZE,
		),
	};
}

// ── Lap data packet (id 2) ───────────────────────────────────────────────────

export interface F1LapData {
	lastLapTimeMs: number;
	currentLapTimeMs: number;
	sector1Ms: number; // minutes part folded in
	sector2Ms: number;
	deltaToCarInFrontMs: number;
	deltaToRaceLeaderMs: number;
	lapDistance: number; // metres, can be negative before the line
	carPosition: number;
	currentLapNum: number;
	/** 0 none, 1 pitting, 2 in pit area */
	pitStatus: number;
	numPitStops: number;
	/** 0-based sector currently being driven */
	sector: number;
	currentLapInvalid: boolean;
	penaltiesSec: number;
	numUnservedDriveThroughPens: number;
	numUnservedStopGoPens: number;
	gridPosition: number;
	/** 0 in garage, 1 flying lap, 2 in lap, 3 out lap, 4 on track */
	driverStatus: number;
	/** 0 invalid, 1 inactive, 2 active, 3 finished, 4 DNF, 5 DSQ, 6 not classified, 7 retired */
	resultStatus: number;
}

const LAP_DATA_SIZE = 57;

export function parseLapDataPacket(
	view: DataView,
	packetFormat: number = F1_PACKET_FORMAT_2025,
): F1LapData[] | null {
	const maxCars = maxCarsForFormat(packetFormat);
	if (view.byteLength < F1_HEADER_SIZE + maxCars * LAP_DATA_SIZE) return null;
	const cars: F1LapData[] = [];
	for (let i = 0; i < maxCars; i++) {
		const o = F1_HEADER_SIZE + i * LAP_DATA_SIZE;
		cars.push({
			lastLapTimeMs: view.getUint32(o + 0, true),
			currentLapTimeMs: view.getUint32(o + 4, true),
			sector1Ms:
				view.getUint16(o + 8, true) + view.getUint8(o + 10) * 60_000,
			sector2Ms:
				view.getUint16(o + 11, true) + view.getUint8(o + 13) * 60_000,
			deltaToCarInFrontMs:
				view.getUint16(o + 14, true) + view.getUint8(o + 16) * 60_000,
			deltaToRaceLeaderMs:
				view.getUint16(o + 17, true) + view.getUint8(o + 19) * 60_000,
			lapDistance: view.getFloat32(o + 20, true),
			carPosition: view.getUint8(o + 32),
			currentLapNum: view.getUint8(o + 33),
			pitStatus: view.getUint8(o + 34),
			numPitStops: view.getUint8(o + 35),
			sector: view.getUint8(o + 36),
			currentLapInvalid: view.getUint8(o + 37) === 1,
			penaltiesSec: view.getUint8(o + 38),
			numUnservedDriveThroughPens: view.getUint8(o + 41),
			numUnservedStopGoPens: view.getUint8(o + 42),
			gridPosition: view.getUint8(o + 43),
			driverStatus: view.getUint8(o + 44),
			resultStatus: view.getUint8(o + 45),
		});
	}
	return cars;
}

// ── Participants packet (id 4) ───────────────────────────────────────────────

export interface F1Participant {
	aiControlled: boolean;
	driverId: number;
	teamId: number;
	raceNumber: number;
	name: string;
}

// Fixed bytes preceding the name: F1 24 is 7, F1 25 is 7, the 2026 Season
// Pack format inserts a 3-byte car colour before the name (prefix 10).
// Names are 48 chars pre-2025, 32 chars from 2025 onward.
const PARTICIPANT_FIXED_PREFIX = 7;
const PARTICIPANT_FIXED_PREFIX_2026 = 10;

export function parseParticipantsPacket(
	view: DataView,
	packetFormat: number,
): F1Participant[] | null {
	const nameLen = packetFormat >= F1_PACKET_FORMAT_2025 ? 32 : 48;
	const namePrefix =
		packetFormat >= F1_PACKET_FORMAT_2026
			? PARTICIPANT_FIXED_PREFIX_2026
			: PARTICIPANT_FIXED_PREFIX;
	const maxCars = maxCarsForFormat(packetFormat);
	if (view.byteLength < F1_HEADER_SIZE + 1) return null;
	const numActive = view.getUint8(F1_HEADER_SIZE);
	// Stride beyond name varies by format — derive it from the datagram size
	const stride = Math.floor((view.byteLength - F1_HEADER_SIZE - 1) / maxCars);
	if (stride < namePrefix + nameLen) return null;
	const participants: F1Participant[] = [];
	const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
	const decoder = new TextDecoder("utf-8");
	for (let i = 0; i < Math.min(numActive, maxCars); i++) {
		const o = F1_HEADER_SIZE + 1 + i * stride;
		const nameStart = o + namePrefix;
		let nameEnd = nameStart;
		while (nameEnd < nameStart + nameLen && bytes[nameEnd] !== 0) nameEnd++;
		participants.push({
			aiControlled: view.getUint8(o) === 1,
			driverId: view.getUint8(o + 1),
			teamId: view.getUint8(o + 3),
			raceNumber: view.getUint8(o + 5),
			name: decoder.decode(bytes.subarray(nameStart, nameEnd)).trim(),
		});
	}
	return participants;
}

// ── Car telemetry packet (id 6) ──────────────────────────────────────────────

export interface F1CarTelemetry {
	speedKph: number;
	drsOpen: boolean;
}

const CAR_TELEMETRY_SIZE = 60;
const CAR_TELEMETRY_SIZE_2026 = 59;

export function parseCarTelemetryPacket(
	view: DataView,
	packetFormat: number = F1_PACKET_FORMAT_2025,
): F1CarTelemetry[] | null {
	const maxCars = maxCarsForFormat(packetFormat);
	const size =
		packetFormat >= F1_PACKET_FORMAT_2026
			? CAR_TELEMETRY_SIZE_2026
			: CAR_TELEMETRY_SIZE;
	if (view.byteLength < F1_HEADER_SIZE + maxCars * size) return null;
	const cars: F1CarTelemetry[] = [];
	for (let i = 0; i < maxCars; i++) {
		const o = F1_HEADER_SIZE + i * size;
		cars.push({
			speedKph: view.getUint16(o + 0, true),
			drsOpen: view.getUint8(o + 18) === 1,
		});
	}
	return cars;
}

// ── Car status packet (id 7) ─────────────────────────────────────────────────

export interface F1CarStatus {
	drsAllowed: boolean;
	/** visual compound id: 16 soft, 17 medium, 18 hard, 7 inter, 8 wet */
	visualTyreCompound: number;
	tyresAgeLaps: number;
	/** -1 invalid, 0 none, 1 green, 2 blue, 3 yellow, 4 red */
	fiaFlags: number;
}

const CAR_STATUS_SIZE = 55;
const CAR_STATUS_SIZE_2026 = 59;

export function parseCarStatusPacket(
	view: DataView,
	packetFormat: number = F1_PACKET_FORMAT_2025,
): F1CarStatus[] | null {
	const maxCars = maxCarsForFormat(packetFormat);
	const size =
		packetFormat >= F1_PACKET_FORMAT_2026
			? CAR_STATUS_SIZE_2026
			: CAR_STATUS_SIZE;
	if (view.byteLength < F1_HEADER_SIZE + maxCars * size) return null;
	const cars: F1CarStatus[] = [];
	for (let i = 0; i < maxCars; i++) {
		const o = F1_HEADER_SIZE + i * size;
		cars.push({
			drsAllowed: view.getUint8(o + 22) === 1,
			visualTyreCompound: view.getUint8(o + 26),
			tyresAgeLaps: view.getUint8(o + 27),
			fiaFlags: view.getInt8(o + 28),
		});
	}
	return cars;
}

// ── Event packet (id 3) ──────────────────────────────────────────────────────

export type F1Event =
	| { code: "SSTA" } // session started
	| { code: "SEND" } // session ended
	| { code: "FTLP"; vehicleIdx: number; lapTimeSec: number }
	| { code: "RTMT"; vehicleIdx: number }
	| { code: "CHQF" } // chequered flag
	| { code: "RDFL" } // red flag
	| {
			code: "PENA";
			penaltyType: number;
			infringementType: number;
			vehicleIdx: number;
			timeSec: number;
	  }
	| {
			code: "SCAR";
			/** 0 none, 1 full, 2 virtual, 3 formation lap */
			safetyCarType: number;
			/** 0 deployed, 1 returning, 2 returned, 3 resume race */
			eventType: number;
	  }
	| { code: "OVTK"; overtakingIdx: number; overtakenIdx: number }
	| { code: string }; // anything else, code only

export function parseEventPacket(view: DataView): F1Event | null {
	const o = F1_HEADER_SIZE;
	if (view.byteLength < o + 4) return null;
	const code = String.fromCharCode(
		view.getUint8(o),
		view.getUint8(o + 1),
		view.getUint8(o + 2),
		view.getUint8(o + 3),
	);
	const d = o + 4;
	switch (code) {
		case "FTLP":
			if (view.byteLength < d + 5) return null;
			return {
				code,
				vehicleIdx: view.getUint8(d),
				lapTimeSec: view.getFloat32(d + 1, true),
			};
		case "RTMT":
			if (view.byteLength < d + 1) return null;
			return { code, vehicleIdx: view.getUint8(d) };
		case "PENA":
			if (view.byteLength < d + 5) return null;
			return {
				code,
				penaltyType: view.getUint8(d),
				infringementType: view.getUint8(d + 1),
				vehicleIdx: view.getUint8(d + 2),
				timeSec: view.getUint8(d + 4),
			};
		case "SCAR":
			if (view.byteLength < d + 2) return null;
			return {
				code,
				safetyCarType: view.getUint8(d),
				eventType: view.getUint8(d + 1),
			};
		case "OVTK":
			if (view.byteLength < d + 2) return null;
			return {
				code,
				overtakingIdx: view.getUint8(d),
				overtakenIdx: view.getUint8(d + 1),
			};
		default:
			return { code };
	}
}

// ── Enum lookups ─────────────────────────────────────────────────────────────

// F1 24 session types: 1-4 practice, 5-9 qualifying, 10-14 sprint shootout,
// 15-17 race, 18 time trial
export function sessionTypeName(t: number): string {
	if (t >= 1 && t <= 3) return `Practice ${t}`;
	if (t === 4) return "Practice";
	if (t >= 5 && t <= 9) return "Qualifying";
	if (t >= 10 && t <= 14) return "Sprint Shootout";
	if (t >= 15 && t <= 17) return "Race";
	if (t === 18) return "Time Trial";
	return "Session";
}

export function isRaceSession(t: number): boolean {
	return t >= 15 && t <= 17;
}

export function sessionSegment(t: number): "Q1" | "Q2" | "Q3" | null {
	if (t === 5 || t === 10) return "Q1";
	if (t === 6 || t === 11) return "Q2";
	if (t === 7 || t === 12) return "Q3";
	return null;
}

export const F1_TEAMS: Record<number, { name: string; colour: string }> = {
	0: { name: "Mercedes", colour: "#27F4D2" },
	1: { name: "Ferrari", colour: "#E8002D" },
	2: { name: "Red Bull Racing", colour: "#3671C6" },
	3: { name: "Williams", colour: "#64C4FF" },
	4: { name: "Aston Martin", colour: "#229971" },
	5: { name: "Alpine", colour: "#0093CC" },
	6: { name: "RB", colour: "#6692FF" },
	7: { name: "Haas", colour: "#B6BABD" },
	8: { name: "McLaren", colour: "#FF8000" },
	9: { name: "Sauber", colour: "#52E252" },
};

export function teamInfo(teamId: number): { name: string; colour: string } {
	return F1_TEAMS[teamId] ?? { name: `Team ${teamId}`, colour: "#888888" };
}

export const F1_VISUAL_TYRES: Record<
	number,
	"soft" | "medium" | "hard" | "inter" | "wet"
> = {
	16: "soft",
	17: "medium",
	18: "hard",
	7: "inter",
	8: "wet",
	// F2
	15: "wet",
	19: "soft",
	20: "medium",
	21: "hard",
	22: "soft",
};

export const F1_TRACKS: Record<number, string> = {
	0: "melbourne",
	1: "paul_ricard",
	2: "shanghai",
	3: "bahrain",
	4: "catalunya",
	5: "monaco",
	6: "montreal",
	7: "silverstone",
	8: "hockenheim",
	9: "hungaroring",
	10: "spa",
	11: "monza",
	12: "singapore",
	13: "suzuka",
	14: "abu_dhabi",
	15: "texas",
	16: "brazil",
	17: "austria",
	18: "sochi",
	19: "mexico",
	20: "baku",
	21: "bahrain_short",
	22: "silverstone_short",
	23: "texas_short",
	24: "suzuka_short",
	25: "hanoi",
	26: "zandvoort",
	27: "imola",
	28: "portimao",
	29: "jeddah",
	30: "miami",
	31: "las_vegas",
	32: "losail",
};
