import type { ServerWebSocket } from "bun";
import type {
	AppState,
	DeepPartial,
	ExternalStatusData,
	GraphicEvent,
} from "../../client/shared/types";
import { log } from "../logger";

export class ClientManager {
	private _clients = new Set<ServerWebSocket<unknown>>();

	connect(ws: ServerWebSocket<unknown>, fullState: AppState): void {
		this._clients.add(ws);
		log.debug("ClientManager.connect — sending full state", {
			total: this._clients.size,
			session: fullState.session.name,
			drivers: fullState.drivers.length,
		});
		ws.send(JSON.stringify({ type: "state", data: fullState }));
	}

	disconnect(ws: ServerWebSocket<unknown>): void {
		this._clients.delete(ws);
		log.debug("ClientManager.disconnect", { total: this._clients.size });
	}

	/** Full state dump to every client — used for wholesale replacements. */
	broadcastState(state: AppState): void {
		if (this._clients.size === 0) {
			log.silly("broadcastState skipped — no clients");
			return;
		}
		log.debug("ClientManager.broadcastState", {
			clients: this._clients.size,
			drivers: state.drivers.length,
		});
		const json = JSON.stringify({ type: "state", data: state });
		for (const client of this._clients) client.send(json);
	}

	broadcastPatch(patch: DeepPartial<AppState>): void {
		if (this._clients.size === 0) {
			log.silly("broadcastPatch skipped — no clients");
			return;
		}
		const keys = Object.keys(patch);
		log.debug("ClientManager.broadcastPatch", {
			keys,
			clients: this._clients.size,
		});
		const json = JSON.stringify({ type: "patch", data: patch });
		for (const client of this._clients) client.send(json);
	}

	broadcastEvent(event: GraphicEvent): void {
		if (this._clients.size === 0) {
			log.silly("broadcastEvent skipped — no clients");
			return;
		}
		log.debug("ClientManager.broadcastEvent", {
			kind: event.kind,
			clients: this._clients.size,
		});
		const json = JSON.stringify({ type: "event", data: event });
		for (const client of this._clients) client.send(json);
	}

	sendExternal(ws: ServerWebSocket<unknown>, data: ExternalStatusData): void {
		ws.send(JSON.stringify({ type: "external", data }));
	}

	broadcastExternal(data: ExternalStatusData): void {
		if (this._clients.size === 0) {
			log.silly("broadcastExternal skipped — no clients");
			return;
		}
		log.silly("ClientManager.broadcastExternal", {
			clients: this._clients.size,
		});
		const json = JSON.stringify({ type: "external", data });
		for (const client of this._clients) client.send(json);
	}

	get size(): number {
		return this._clients.size;
	}
}
