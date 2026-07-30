import type {
	AppState,
	DeepPartial,
	Driver,
	GraphicEvent,
} from "../../client/shared/types";
import jsonSchema from "../../replay.schema.json";
import type { AcConnector } from "../external/AcConnector";
import type { AcConfig, AcSnapshot } from "../external/ac-types";
import type { LmuConnector } from "../external/LmuConnector";
import type { LmuConfig } from "../external/lmu-types";
import type { OpenF1Connector } from "../external/OpenF1Connector";
import type { OpenF1Config } from "../external/openf1-types";
import type { UdpConfig, UdpConnector } from "../external/UdpConnector";
import { log } from "../logger";
import type { ReplayManager, ReplaySchema } from "../replay/ReplayManager";
import type { ReplayRecorder } from "../replay/ReplayRecorder";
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
		private recorder: ReplayRecorder,
		private lmu: LmuConnector,
		private openf1: OpenF1Connector,
		private udp: Map<string, UdpConnector>,
		private ac: AcConnector,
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
				cars: schema.cars?.length ?? 0,
				hasInitialState: schema.initialState !== undefined,
			});
			this.replay.store(schema);
			this.sm.patch({
				replay: {
					loaded: true,
					durationMs: this.replay.durationMs,
					currentTimeMs: 0,
				},
			});
			return jsonRes({ ok: true });
		}

		// ── Global replay recording — records every state change ────────────

		// POST /api/replay/recording/start
		if (path === "/replay/recording/start" && method === "POST") {
			log.info("API POST /replay/recording/start");
			this.recorder.start();
			// Mirrored into state so every control panel reflects it — including
			// one that connects later or reloads mid-recording.
			this.sm.patch({ replay: { recording: true, recordedEvents: 0 } });
			return jsonRes({ ok: true });
		}

		// POST /api/replay/recording/stop
		if (path === "/replay/recording/stop" && method === "POST") {
			log.info("API POST /replay/recording/stop");
			this.recorder.stop();
			this.sm.patch({
				replay: {
					recording: false,
					recordedEvents: this.recorder.stats.events,
				},
			});
			return jsonRes({ ok: true });
		}

		// GET /api/replay/recording/export — download a replay file
		if (path === "/replay/recording/export" && method === "GET") {
			const data = this.recorder.export();
			if (!data) return jsonRes({ error: "Nothing recorded" }, 404);
			const filename = `replay-${Date.now()}.json`;
			return new Response(JSON.stringify(data, null, 2), {
				headers: {
					"Content-Type": "application/json",
					"Content-Disposition": `attachment; filename="${filename}"`,
				},
			});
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

		// POST /api/replay/start-stepped — no timers; driven via /replay/advance
		if (path === "/replay/start-stepped" && method === "POST") {
			if (!this.replay.stored) {
				log.warn("API POST /replay/start-stepped — no schema stored");
				return jsonRes({ error: "No replay stored" }, 400);
			}
			log.info("API POST /replay/start-stepped");
			this.replay.startStepped(this.sm);
			return jsonRes({ ok: true, durationMs: this.replay.durationMs });
		}

		// POST /api/replay/advance — fire events up to timeMs synchronously
		if (path === "/replay/advance" && method === "POST") {
			const { timeMs } = (await req.json()) as { timeMs: number };
			log.silly("API POST /replay/advance", { timeMs });
			const fired = this.replay.advanceTo(timeMs);
			return jsonRes({ ok: true, fired });
		}

		// POST /api/replay/stop
		if (path === "/replay/stop" && method === "POST") {
			log.info("API POST /replay/stop");
			this.replay.stop();
			this.sm.patch({ replay: { playing: false } });
			return jsonRes({ ok: true });
		}

		// POST /api/replay/speed
		if (path === "/replay/speed" && method === "POST") {
			const { multiplier } = (await req.json()) as { multiplier: number };
			log.info("API POST /replay/speed", { multiplier });
			this.replay.setSpeed(multiplier);
			this.sm.patch({ replay: { speedMultiplier: multiplier } });
			return jsonRes({ ok: true });
		}

		// POST /api/replay/seek
		if (path === "/replay/seek" && method === "POST") {
			const { timeMs } = (await req.json()) as { timeMs: number };
			log.debug("API POST /replay/seek", { timeMs });
			this.replay.seek(timeMs);
			this.sm.patch({ replay: { currentTimeMs: timeMs } });
			return jsonRes({ ok: true });
		}

		// GET /api/replay/status
		if (path === "/replay/status" && method === "GET") {
			log.silly("API GET /replay/status");
			return jsonRes({
				stored: this.replay.stored,
				running: this.replay.running,
				status: this.sm.state.replay,
				recording: this.recorder.isRecording,
				recordingStats: this.recorder.stats,
				timingReferenceFrac: this.replay.timingReferenceFrac,
			});
		}

		// POST /api/replay/timing-reference — set the position-based lap timer's
		// reference crossing point (fraction 0-1 around the lap). null resets to auto (0).
		if (path === "/replay/timing-reference" && method === "POST") {
			const { frac } = (await req.json()) as { frac: number | null };
			log.info("API POST /replay/timing-reference", { frac });
			this.replay.setTimingReference(frac);
			return jsonRes({
				ok: true,
				timingReferenceFrac: this.replay.timingReferenceFrac,
			});
		}

		// GET /api/export
		if (path === "/export" && method === "GET") {
			log.debug("API GET /export");
			return jsonRes({ state: this.sm.state, exportedAt: Date.now() });
		}

		// ── External connector: LMU ──────────────────────────────────────────

		// ── Assetto Corsa bridge ─────────────────────────────────────────────
		// POST /api/external/ac/ingest — telemetry snapshot from the in-game app
		if (path === "/external/ac/ingest" && method === "POST") {
			const body = (await req
				.json()
				.catch(() => null)) as AcSnapshot | null;
			if (!body) return jsonRes({ error: "Invalid snapshot" }, 400);
			this.ac.ingest(body);
			return jsonRes({ ok: true });
		}

		// GET /api/external/ac/status
		if (path === "/external/ac/status" && method === "GET") {
			return jsonRes(this.ac.status);
		}

		// PATCH /api/external/ac/config
		if (path === "/external/ac/config" && method === "PATCH") {
			const body = (await req.json()) as Partial<AcConfig>;
			Object.assign(this.ac.config, body);
			return jsonRes({ ok: true, config: this.ac.config });
		}

		// POST /api/external/ac/recording/start
		if (path === "/external/ac/recording/start" && method === "POST") {
			this.ac.startRecording();
			return jsonRes({ ok: true });
		}

		// POST /api/external/ac/recording/stop
		if (path === "/external/ac/recording/stop" && method === "POST") {
			this.ac.stopRecording();
			return jsonRes({ ok: true });
		}

		// GET /api/external/ac/recording/export — download a replay file
		if (path === "/external/ac/recording/export" && method === "GET") {
			const data = this.ac.exportRecording();
			if (!data) return jsonRes({ error: "Nothing recorded" }, 404);
			const filename = `ac-replay-${Date.now()}.json`;
			return new Response(JSON.stringify(data, null, 2), {
				headers: {
					"Content-Type": "application/json",
					"Content-Disposition": `attachment; filename="${filename}"`,
				},
			});
		}

		// GET /api/external/lmu/status
		if (path === "/external/lmu/status" && method === "GET") {
			return jsonRes(this.lmu.status);
		}

		// POST /api/external/lmu/connect  { wsUrl?, httpBase? }
		if (path === "/external/lmu/connect" && method === "POST") {
			const body = (await req
				.json()
				.catch(() => ({}))) as Partial<LmuConfig>;
			if (body.wsUrl) this.lmu.config.wsUrl = body.wsUrl;
			if (body.httpBase) this.lmu.config.httpBase = body.httpBase;
			this.lmu.connect();
			return jsonRes({ ok: true });
		}

		// POST /api/external/lmu/disconnect
		if (path === "/external/lmu/disconnect" && method === "POST") {
			this.lmu.disconnect();
			return jsonRes({ ok: true });
		}

		// PATCH /api/external/lmu/config
		if (path === "/external/lmu/config" && method === "PATCH") {
			const body = (await req.json()) as Partial<LmuConfig>;
			Object.assign(this.lmu.config, body);
			return jsonRes({ ok: true, config: this.lmu.config });
		}

		// POST /api/external/lmu/recording/start — delegates to the global
		// recorder (kept for backwards compatibility with the LMU panel)
		if (path === "/external/lmu/recording/start" && method === "POST") {
			this.recorder.start();
			return jsonRes({ ok: true });
		}

		// POST /api/external/lmu/recording/stop
		if (path === "/external/lmu/recording/stop" && method === "POST") {
			this.recorder.stop();
			return jsonRes({ ok: true });
		}

		// GET /api/external/lmu/recording/export
		if (path === "/external/lmu/recording/export" && method === "GET") {
			const data = this.recorder.export();
			if (!data) return jsonRes({ error: "Nothing recorded" }, 404);
			const filename = `lmu-replay-${Date.now()}.json`;
			return new Response(JSON.stringify(data, null, 2), {
				headers: {
					"Content-Type": "application/json",
					"Content-Disposition": `attachment; filename="${filename}"`,
				},
			});
		}

		// ── Legacy LMU HTTP proxy (kept for backwards compatibility) ─────────
		const lmuBase = new URL(req.url).searchParams.get("base") ?? LMU_BASE;

		if (path === "/lmu/overlay-state" && method === "GET") {
			try {
				const res = await fetch(`${lmuBase}/webdata/overlays/state`);
				return jsonRes(await res.json());
			} catch (err) {
				return jsonRes({ error: `LMU unreachable: ${err}` }, 502);
			}
		}
		if (path === "/lmu/vehicles" && method === "GET") {
			try {
				const res = await fetch(
					`${lmuBase}/rest/sessions/getAllVehicles`,
				);
				return jsonRes(await res.json());
			} catch (err) {
				return jsonRes({ error: `LMU unreachable: ${err}` }, 502);
			}
		}
		if (path === "/lmu/standings" && method === "GET") {
			try {
				const res = await fetch(`${lmuBase}/rest/watch/standings`);
				return jsonRes(await res.json());
			} catch (err) {
				return jsonRes({ error: `LMU unreachable: ${err}` }, 502);
			}
		}
		if (path === "/lmu/session" && method === "GET") {
			try {
				const res = await fetch(`${lmuBase}/rest/sessions/session`);
				return jsonRes(await res.json());
			} catch (err) {
				return jsonRes({ error: `LMU unreachable: ${err}` }, 502);
			}
		}

		// ── External connector: OpenF1 ──────────────────────────────────────────

		// GET /api/external/openf1/status
		if (path === "/external/openf1/status" && method === "GET") {
			return jsonRes(this.openf1.status);
		}

		// POST /api/external/openf1/token  { email, password }
		// Proxies the OpenF1 token endpoint so the browser avoids CORS issues.
		if (path === "/external/openf1/token" && method === "POST") {
			const body = (await req.json().catch(() => ({}))) as {
				email?: string;
				password?: string;
			};
			if (body.email) this.openf1.config.email = body.email;
			if (body.password) this.openf1.config.password = body.password;
			const data = await this.openf1.fetchToken();
			if (!data)
				return jsonRes(
					{ error: this.openf1.status.error ?? "Token fetch failed" },
					502,
				);
			return jsonRes({
				access_token: data.access_token,
				expires_in: data.expires_in,
			});
		}

		// POST /api/external/openf1/start  { sessionKey?, apiBase?, email?, password? }
		if (path === "/external/openf1/start" && method === "POST") {
			const body = (await req
				.json()
				.catch(() => ({}))) as Partial<OpenF1Config>;
			if (body.sessionKey !== undefined)
				this.openf1.config.sessionKey = body.sessionKey;
			if (body.apiBase) this.openf1.config.apiBase = body.apiBase;
			if (body.email !== undefined) this.openf1.config.email = body.email;
			if (body.password !== undefined)
				this.openf1.config.password = body.password;
			this.openf1.start();
			return jsonRes({ ok: true });
		}

		// POST /api/external/openf1/stop
		if (path === "/external/openf1/stop" && method === "POST") {
			this.openf1.stop();
			return jsonRes({ ok: true });
		}

		// PATCH /api/external/openf1/config
		if (path === "/external/openf1/config" && method === "PATCH") {
			const body = (await req.json()) as Partial<OpenF1Config>;
			Object.assign(this.openf1.config, body);
			return jsonRes({ ok: true, config: this.openf1.config });
		}

		// ── External connector: UDP (one connector per registered game) ──────────

		// GET /api/external/udp/games — all registered games with live status
		if (path === "/external/udp/games" && method === "GET") {
			return jsonRes(Array.from(this.udp.values(), (c) => c.status));
		}

		// /api/external/udp/:gameId/(status|start|stop|config)
		const udpMatch = path.match(
			/^\/external\/udp\/([a-z0-9-]+)\/(status|start|stop|config)$/,
		);
		if (udpMatch) {
			const [, gameId, action] = udpMatch;
			const conn = this.udp.get(gameId!);
			if (!conn) {
				log.warn("API /external/udp — unknown game", { gameId });
				return jsonRes({ error: `Unknown UDP game: ${gameId}` }, 404);
			}

			// GET /api/external/udp/:gameId/status
			if (action === "status" && method === "GET") {
				return jsonRes(conn.status);
			}

			// POST /api/external/udp/:gameId/start  { port?: number, address?: string }
			if (action === "start" && method === "POST") {
				const body = (await req
					.json()
					.catch(() => ({}))) as Partial<UdpConfig>;
				if (body.port !== undefined) conn.config.port = body.port;
				if (body.address) conn.config.address = body.address;
				conn.start();
				return jsonRes({ ok: true });
			}

			// POST /api/external/udp/:gameId/stop
			if (action === "stop" && method === "POST") {
				conn.stop();
				return jsonRes({ ok: true });
			}

			// PATCH /api/external/udp/:gameId/config
			if (action === "config" && method === "PATCH") {
				const body = (await req.json()) as Partial<UdpConfig>;
				Object.assign(conn.config, body);
				return jsonRes({ ok: true, config: conn.config });
			}
		}

		log.warn("API route not found", { method, path });
		return jsonRes({ error: "Not found" }, 404);
	}
}
