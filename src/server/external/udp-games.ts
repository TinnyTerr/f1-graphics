import type { StateManager } from "../state/StateManager";
import { F1UdpConnector } from "./F1UdpConnector";
import { UdpConnector } from "./UdpConnector";
import type { UdpGameInfo } from "./udp-types";

/**
 * Registry of UDP-telemetry games.
 *
 * Each entry gets, automatically:
 *   - a sub-tab in the control panel (External → UDP games)
 *   - API routes under /api/external/udp/:id (status / start / stop / config)
 *   - live status pushed to the control panel over the main WebSocket
 *
 * To add a game:
 *   1. Subclass UdpConnector and override handlePacket() to parse the
 *      game's packet format (see the doc comment in UdpConnector.ts).
 *   2. Add an entry below with a unique `id` and your `create` function.
 *      Entries without `create` use the base template connector, which
 *      counts packets but doesn't parse them.
 */
export interface UdpGameDefinition extends UdpGameInfo {
	create?: (sm: StateManager, game: UdpGameInfo) => UdpConnector;
}

export const UDP_GAMES: UdpGameDefinition[] = [
	{
		id: "f1-codemasters",
		label: "F1 24/25/26",
		defaultPort: 20777,
		create: (sm, game) => new F1UdpConnector(sm, game),
	},
	{ id: "acc", label: "ACC", defaultPort: 9000 },
	{ id: "gt7", label: "GT7", defaultPort: 33740 },
	{ id: "forza", label: "Forza", defaultPort: 5300 },
];

export function createUdpConnectors(
	sm: StateManager,
): Map<string, UdpConnector> {
	const connectors = new Map<string, UdpConnector>();
	for (const def of UDP_GAMES) {
		const game: UdpGameInfo = {
			id: def.id,
			label: def.label,
			defaultPort: def.defaultPort,
		};
		connectors.set(
			def.id,
			def.create?.(sm, game) ?? new UdpConnector(sm, game),
		);
	}
	return connectors;
}
