export interface LmuStandingsBody {
	bestLapSectorTime1?: number;
	bestLapSectorTime2?: number;
	bestLapTime: number;
	bestSectorTime1?: number;
	bestSectorTime2?: number;
	carClass: string;
	carNumber: string;
	currentSectorTime1?: number;
	currentSectorTime2?: number;
	driverName: string;
	finishStatus: string;
	fullTeamName: string;
	gamePhase: string;
	inGarageStall: boolean;
	lapsBehindLeader: number;
	lapsCompleted: number;
	lastLapTime: number;
	lastSectorTime1?: number;
	lastSectorTime2?: number;
	penalties: number;
	pitstops: number;
	pitting: boolean;
	player: boolean;
	position: number;
	slotID: number;
	timeBehindLeader: number;
	timeBehindNext: number;
	vehicleFilename: string;
	vehicleName: string;
	[key: string]: unknown;
}

export interface LmuSessionInfo {
	ambientTemp: number;
	currentEventTime: number;
	endEventTime: number;
	gameMode: string;
	gamePhase: number;
	inRealtime: boolean;
	lapDistance: number;
	maximumLaps?: number;
	numberOfVehicles: number;
	playerName: string;
	raceCompletion: { timeCompletion?: number; lapsCompletion?: number };
	raining: number;
	sectorFlag: string[];
	session: string;
	startEventTime: number;
	trackName: string;
	trackTemp: number;
	yellowFlagState: string;
	[key: string]: unknown;
}

export interface LmuOverlayState {
	eventType: string;
	leagueName: string;
	leagueLogoType: string;
	primaryOverlays: {
		checkeredFlag: boolean;
		fullCourseYellow: boolean;
		greenFlag: boolean;
		redFlag: boolean;
		safetyCar: boolean;
		yellowFlag: boolean;
	} | null;
	uiFlagStatus: {
		checkered: boolean;
		green: boolean;
		red: boolean;
		yellow: boolean;
	} | null;
	raceControlMessage: string;
	selectedClassFilter: string;
	visibleClasses: string[];
	towerDataOverlays: Record<string, boolean>;
	[key: string]: unknown;
}

export interface LmuVehicle {
	id: string;
	classes: string[];
	fullTeam: string;
	manufacturer: string;
	number: string;
	team: string;
	drivers: { name: string; nationality: string; skill: string }[];
	[key: string]: unknown;
}

export interface LmuConfig {
	wsUrl: string;
	httpBase: string;
	pollIntervalMs: number;
	standingsMinIntervalMs: number;
	perDriverMinIntervalMs: number;
	autoApply: boolean;
}

export interface LmuStatus {
	connected: boolean;
	config: LmuConfig;
	sessionName: string | null;
	sessionType: string | null;
	trackName: string | null;
	driverCount: number;
	yellowFlagState: string | null;
	sectorFlags: string[];
	isRecording: boolean;
	recordingStats: { drivers: number; checkpoints: number };
}
