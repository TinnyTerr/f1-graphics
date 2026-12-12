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

	private _safeSend(ws: ServerWebSocket<unknown>, json: string): void {
		try {
			ws.send(json);
		} catch (err) {
			log.warn("ClientManager: send failed — removing dead socket", {
				err: String(err),
			});
			this._clients.delete(ws);
		}
	}

	private _broadcast(json: string): void {
		for (const client of Array.from(this._clients)) {
			this._safeSend(client, json);
		}
	}

	connect(ws: ServerWebSocket<unknown>, fullState: AppState): void {
		this._clients.add(ws);
		log.debug("ClientManager.connect — sending full state", {
			total: this._clients.size,
			session: fullState.session.name,
			drivers: fullState.drivers.length,
		});
		this._safeSend(ws, JSON.stringify({ type: "state", data: fullState }));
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
		this._broadcast(JSON.stringify({ type: "state", data: state }));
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
		this._broadcast(JSON.stringify({ type: "patch", data: patch }));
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
		this._broadcast(JSON.stringify({ type: "event", data: event }));
	}

	sendExternal(ws: ServerWebSocket<unknown>, data: ExternalStatusData): void {
		this._safeSend(ws, JSON.stringify({ type: "external", data }));
	}

	broadcastExternal(data: ExternalStatusData): void {
		if (this._clients.size === 0) {
			log.silly("broadcastExternal skipped — no clients");
			return;
		}
		log.silly("ClientManager.broadcastExternal", {
			clients: this._clients.size,
		});
		this._broadcast(JSON.stringify({ type: "external", data }));
	}

	get size(): number {
		return this._clients.size;
	}
}
