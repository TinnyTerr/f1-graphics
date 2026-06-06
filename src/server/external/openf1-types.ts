export interface OpenF1Session {
	circuit_key: number;
	circuit_short_name: string;
	country_code: string;
	country_key: number;
	country_name: string;
	date_end: string;
	date_start: string;
	gmt_offset: string;
	location: string;
	meeting_key: number;
	meeting_name: string;
	session_key: number;
	session_name: string;
	session_type: string;
	year: number;
	[key: string]: unknown;
}

export interface OpenF1Driver {
	broadcast_name: string;
	country_code: string;
	driver_number: number;
	first_name: string;
	full_name: string;
	headshot_url: string | null;
	last_name: string;
	meeting_key: number;
	name_acronym: string;
	session_key: number;
	team_colour: string | null;
	team_name: string;
	[key: string]: unknown;
}

export interface OpenF1Position {
	date: string;
	driver_number: number;
	meeting_key: number;
	position: number;
	session_key: number;
}

export interface OpenF1Interval {
	date: string;
	driver_number: number;
	gap_to_leader: number | null;
	interval: number | null;
	meeting_key: number;
	session_key: number;
}

export interface OpenF1Lap {
	date_start: string;
	driver_number: number;
	duration_sector_1: number | null;
	duration_sector_2: number | null;
	duration_sector_3: number | null;
	i1_speed: number | null;
	i2_speed: number | null;
	is_pit_out_lap: boolean;
	lap_duration: number | null;
	lap_number: number;
	meeting_key: number;
	segments_sector_1: number[] | null;
	segments_sector_2: number[] | null;
	segments_sector_3: number[] | null;
	session_key: number;
	st_speed: number | null;
}

export interface OpenF1Stint {
	compound: string;
	driver_number: number;
	lap_end: number | null;
	lap_start: number;
	meeting_key: number;
	session_key: number;
	stint_number: number;
	tyre_age_at_start: number;
}

export interface OpenF1RaceControl {
	category: string;
	date: string;
	driver_number: number | null;
	flag: string | null;
	lap_number: number | null;
	meeting_key: number;
	message: string;
	scope: string | null;
	sector: number | null;
	session_key: number;
}

export interface OpenF1Config {
	apiBase: string;
	mqttUrl: string;
	tokenUrl: string;
	pollIntervalMs: number;
	sessionKey: "latest" | number;
	autoApply: boolean;
	// If both are set, MQTT live-streaming mode is used; otherwise falls back to REST polling
	email: string;
	password: string;
}

export interface OpenF1Status {
	mode: "idle" | "mqtt" | "poll";
	mqttConnected: boolean;
	config: OpenF1Config;
	sessionKey: number | null;
	sessionName: string | null;
	trackName: string | null;
	year: number | null;
	driverCount: number;
	lastPollAt: number | null;
	error: string | null;
}
