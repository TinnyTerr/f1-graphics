import type {
	AppState,
	DeepPartial,
	Driver,
	GraphicEvent,
} from "../../client/shared/types";
import jsonSchema from "../../replay.schema.json";
import { log } from "../logger";
import type { ReplayManager, ReplaySchema } from "../replay/ReplayManager";
import { INITIAL_STATE } from "../state/initialState";
import type { StateManager } from "../state/StateManager";
import type { ClientManager } from "../ws/ClientManager";

const API_KEY = process.env.API_KEY ?? "f1graphics";
const LMU_BASE = process.env.LMU_BASE ?? "http://localhost:6397";

function jsonRes(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

export class ApiRouter {
	constructor(
		private sm: StateManager,
		private cm: ClientManager,
		private replay: ReplayManager,
	) {}

	async handle(req: Request): Promise<Response> {
		if (req.headers.get("X-API-Key") !== API_KEY) {
			log.warn("API request rejected — invalid key", {
				path: new URL(req.url).pathname,
			});
			return jsonRes({ error: "Unauthorized" }, 401);
		}
		const path = new URL(req.url).pathname.slice("/api".length);
		const method = req.method;
		log.debug("API request", { method, path });
		try {
			return await this._route(req, path, method);
		} catch (err) {
			log.error("API handler threw", { method, path, err: String(err) });
			return jsonRes({ error: String(err) }, 500);
		}
	}

	private async _route(
		req: Request,
		path: string,
		method: string,
	): Promise<Response> {
		// GET /api/health
		if (path === "/health" && method === "GET") {
			log.silly("API /health");
			return jsonRes({
				ok: true,
				clients: this.cm.size,
				session: this.sm.state.session.name,
				sessionType: this.sm.state.session.type,
				lap: this.sm.state.session.lap,
				trackStatus: this.sm.state.trackStatus,
			});
		}

		// GET /api/state
		if (path === "/state" && method === "GET") {
			log.debug("API GET /state");
			return jsonRes(this.sm.state);
		}

		// GET /api/state/schema
		if (path === "/state/schema" && method === "GET") {
			return jsonRes({ type: "AppState", description: "See types.ts" });
		}

		// PATCH /api/state
		if (path === "/state" && method === "PATCH") {
			const body = (await req.json()) as DeepPartial<AppState>;
			log.debug("API PATCH /state", { keys: Object.keys(body) });
			this.sm.patch(body);
			return jsonRes({ ok: true });
		}

		// POST /api/state/reset
		if (path === "/state/reset" && method === "POST") {
			log.info("API POST /state/reset — resetting to initial state");
			this.sm.replace(INITIAL_STATE);
			return jsonRes({ ok: true });
		}

		// GET /api/drivers
		if (path === "/drivers" && method === "GET") {
			log.silly("API GET /drivers", {
				count: this.sm.state.drivers.length,
			});
			return jsonRes(this.sm.state.drivers);
		}

		// PATCH /api/drivers/:code
		const driverMatch = path.match(/^\/drivers\/([A-Z0-9]{2,4})$/);
		if (driverMatch && method === "PATCH") {
			const code = driverMatch[1];
			const patch = (await req.json()) as Partial<Driver>;
			const found = this.sm.state.drivers.some((d) => d.code === code);
			if (!found) {
				log.warn("API PATCH /drivers/:code — driver not found", {
					code,
				});
				return jsonRes({ error: "Driver not found" }, 404);
			}
			log.debug("API PATCH /drivers/:code", {
				code,
				keys: Object.keys(patch),
			});
			const drivers = this.sm.state.drivers.map((d) =>
				d.code === code ? { ...d, ...patch } : d,
			);
			this.sm.patch({ drivers });
			return jsonRes({ ok: true });
		}

		// POST /api/drivers/swap
		if (path === "/drivers/swap" && method === "POST") {
			const { posA, posB } = (await req.json()) as {
				posA: number;
				posB: number;
			};
			log.debug("API POST /drivers/swap", { posA, posB });
			const drivers = this.sm.state.drivers.map((d) => {
				if (d.position === posA) return { ...d, position: posB };
				if (d.position === posB) return { ...d, position: posA };
				return d;
			});
			this.sm.patch({ drivers });
			return jsonRes({ ok: true });
		}

		// POST /api/graphics/event
		if (path === "/graphics/event" && method === "POST") {
			const event = (await req.json()) as GraphicEvent;
			log.debug("API POST /graphics/event", { kind: event.kind });
			this.cm.broadcastEvent(event);
			return jsonRes({ ok: true });
		}

		// GET /api/replay/schema
		if (path === "/replay/schema" && method === "GET")
			return jsonRes(jsonSchema);

		// POST /api/replay
		if (path === "/replay" && method === "POST") {
			const schema = (await req.json()) as ReplaySchema;
			log.info("API POST /replay — storing schema", {
				session: schema.sessionName,
				cars: schema.cars.length,
			});
			this.replay.store(schema);
			return jsonRes({ ok: true });
		}

		// POST /api/replay/start
		if (path === "/replay/start" && method === "POST") {
			if (!this.replay.stored) {
				log.warn("API POST /replay/start — no schema stored");
				return jsonRes({ error: "No replay stored" }, 400);
			}
			log.info("API POST /replay/start");
			this.replay.start(this.sm);
			return jsonRes({ ok: true });
		}

		// POST /api/replay/stop
		if (path === "/replay/stop" && method === "POST") {
			log.info("API POST /replay/stop");
			this.replay.stop();
			this.sm.patch({ replay: { active: false } });
			return jsonRes({ ok: true });
		}

		// POST /api/replay/seek
		if (path === "/replay/seek" && method === "POST") {
			const { timeMs } = (await req.json()) as { timeMs: number };
			log.debug("API POST /replay/seek", { timeMs });
			this.replay.seek(timeMs);
			return jsonRes({ ok: true });
		}

		// GET /api/replay/status
		if (path === "/replay/status" && method === "GET") {
			log.silly("API GET /replay/status");
			return jsonRes({
				stored: this.replay.stored,
				running: this.replay.running,
				status: this.sm.state.replay,
			});
		}

		// GET /api/export
		if (path === "/export" && method === "GET") {
			log.debug("API GET /export");
			return jsonRes({ state: this.sm.state, exportedAt: Date.now() });
		}

		// ── LMU proxy endpoints ──────────────────────────────────────────────
		// These proxy requests to the LMU telemetry server to avoid CORS issues
		// from the browser. LMU_BASE defaults to http://localhost:6397.
		// Pass ?base=<url> to override the target base for this request.

		const lmuBase = new URL(req.url).searchParams.get("base") ?? LMU_BASE;

		// GET /api/lmu/overlay-state → {base}/webdata/overlays/state
		if (path === "/lmu/overlay-state" && method === "GET") {
			log.silly("API GET /lmu/overlay-state — proxying to LMU", {
				base: lmuBase,
			});
			try {
				const res = await fetch(`${lmuBase}/webdata/overlays/state`);
				const data = await res.json();
				return jsonRes(data);
			} catch (err) {
				log.warn("LMU proxy /overlay-state failed", {
					err: String(err),
				});
				return jsonRes({ error: `LMU unreachable: ${err}` }, 502);
			}
		}

		// GET /api/lmu/vehicles → {base}/rest/sessions/getAllVehicles
		if (path === "/lmu/vehicles" && method === "GET") {
			log.silly("API GET /lmu/vehicles — proxying to LMU", {
				base: lmuBase,
			});
			try {
				const res = await fetch(
					`${lmuBase}/rest/sessions/getAllVehicles`,
				);
				const data = await res.json();
				return jsonRes(data);
			} catch (err) {
				log.warn("LMU proxy /vehicles failed", { err: String(err) });
				return jsonRes({ error: `LMU unreachable: ${err}` }, 502);
			}
		}

		// GET /api/lmu/nav-state → {base}/navigation/state
		if (path === "/lmu/nav-state" && method === "GET") {
			log.silly("API GET /lmu/nav-state — proxying to LMU", {
				base: lmuBase,
			});
			try {
				const res = await fetch(`${lmuBase}/navigation/state`);
				const data = await res.json();
				return jsonRes(data);
			} catch (err) {
				log.warn("LMU proxy /nav-state failed", { err: String(err) });
				return jsonRes({ error: `LMU unreachable: ${err}` }, 502);
			}
		}

		// GET /api/lmu/standings → {base}/rest/watch/standings
		if (path === "/lmu/standings" && method === "GET") {
			log.silly("API GET /lmu/standings — proxying to LMU", {
				base: lmuBase,
			});
			try {
				const res = await fetch(`${lmuBase}/rest/watch/standings`);
				const data = await res.json();
				return jsonRes(data);
			} catch (err) {
				log.warn("LMU proxy /standings failed", { err: String(err) });
				return jsonRes({ error: `LMU unreachable: ${err}` }, 502);
			}
		}

		// GET /api/lmu/session → {base}/rest/sessions/session
		if (path === "/lmu/session" && method === "GET") {
			log.silly("API GET /lmu/session — proxying to LMU", {
				base: lmuBase,
			});
			try {
				const res = await fetch(`${lmuBase}/rest/sessions/session`);
				const data = await res.json();
				return jsonRes(data);
			} catch (err) {
				log.warn("LMU proxy /session failed", { err: String(err) });
				return jsonRes({ error: `LMU unreachable: ${err}` }, 502);
			}
		}

		log.warn("API route not found", { method, path });
		return jsonRes({ error: "Not found" }, 404);
	}
}
