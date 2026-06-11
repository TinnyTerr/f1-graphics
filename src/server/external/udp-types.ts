// Pure types for the UDP connectors — safe to import in browser bundles.

export interface UdpGameInfo {
	/** Stable identifier used in API routes, e.g. "f1-codemasters" */
	id: string;
	/** Human-readable name shown as the control-panel tab label */
	label: string;
	/** The port the game broadcasts telemetry on by default */
	defaultPort: number;
}

export interface UdpConfig {
	port: number;
	address: string;
	autoApply: boolean;
}

export interface UdpStatus {
	game: UdpGameInfo;
	listening: boolean;
	config: UdpConfig;
	packetsReceived: number;
	lastPacketAt: number | null;
}
