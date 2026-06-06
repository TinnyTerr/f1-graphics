import dgram from "node:dgram";
import type { DeepPartial, AppState } from "../../client/shared/types";
import { log } from "../logger";
import type { StateManager } from "../state/StateManager";

export interface UdpConfig {
	port: number;
	address: string;
	autoApply: boolean;
}

export interface UdpStatus {
	listening: boolean;
	config: UdpConfig;
	packetsReceived: number;
	lastPacketAt: number | null;
}

/**
 * Template UDP connector for games that broadcast telemetry over UDP.
 *
 * To add support for a specific game:
 *   1. Subclass UdpConnector and override handlePacket()
 *   2. Parse the game's binary or text packet format
 *   3. Call this.applyPatch({...}) to push data to the overlay
 *
 * Common default ports:
 *   - F1 24/25 (Codemasters): 20777
 *   - Assetto Corsa Competizione: 9000
 *   - Gran Turismo 7: 33740
 *   - Forza Motorsport: 5300
 *   - rFactor 2 / LMU: see LmuConnector (WebSocket-based, not UDP)
 */
export class UdpConnector {
	private socket: dgram.Socket | null = null;
	private _listening = false;
	private packetsReceived = 0;
	private lastPacketAt: number | null = null;

	config: UdpConfig = {
		port: 20777,
		address: "0.0.0.0",
		autoApply: true,
	};

	constructor(protected sm: StateManager) {}

	get listening(): boolean {
		return this._listening;
	}

	get status(): UdpStatus {
		return {
			listening: this._listening,
			config: { ...this.config },
			packetsReceived: this.packetsReceived,
			lastPacketAt: this.lastPacketAt,
		};
	}

	start(): void {
		this.stop();
		const sock = dgram.createSocket("udp4");
		this.socket = sock;

		sock.on("error", (err) => {
			log.warn("UdpConnector: socket error", { err: String(err) });
			this._listening = false;
			try {
				sock.close();
			} catch {}
		});

		sock.on("message", (msg: Buffer, rinfo: dgram.RemoteInfo) => {
			this.packetsReceived++;
			this.lastPacketAt = Date.now();
			try {
				this.handlePacket(msg, rinfo);
			} catch (err) {
				log.warn("UdpConnector: handlePacket threw", { err: String(err) });
			}
		});

		sock.on("listening", () => {
			this._listening = true;
			const addr = sock.address();
			log.info("UdpConnector: listening", {
				address: addr.address,
				port: addr.port,
			});
		});

		sock.bind(this.config.port, this.config.address);
	}

	stop(): void {
		if (this.socket) {
			try {
				this.socket.close();
			} catch {}
			this.socket = null;
		}
		this._listening = false;
		log.info("UdpConnector: stopped");
	}

	destroy(): void {
		this.stop();
	}

	protected applyPatch(patch: DeepPartial<AppState>): void {
		if (!this.config.autoApply) return;
		this.sm.patch(patch);
	}

	/**
	 * Override this method to parse game-specific UDP packets.
	 *
	 * Example for F1 24/25 Codemasters UDP format:
	 *
	 *   protected handlePacket(msg: Buffer): void {
	 *     const view = new DataView(msg.buffer, msg.byteOffset, msg.byteLength);
	 *     const packetFormat = view.getUint16(0, true);   // e.g. 2024
	 *     const packetId    = view.getUint8(5);           // see PacketIDs spec
	 *     switch (packetId) {
	 *       case 1: this.handleSessionData(view); break;  // session info
	 *       case 2: this.handleLapData(view); break;      // per-car lap data
	 *       case 3: this.handleEventData(view); break;    // flag/safety car events
	 *       ...
	 *     }
	 *   }
	 *
	 * Reference: https://answers.ea.com/t5/General-Discussion/F1-24-UDP-Specification/m-p/13745511
	 */
	protected handlePacket(msg: Buffer, rinfo: dgram.RemoteInfo): void {
		log.silly("UdpConnector: packet received — override handlePacket() to process", {
			bytes: msg.length,
			from: `${rinfo.address}:${rinfo.port}`,
		});
	}
}
