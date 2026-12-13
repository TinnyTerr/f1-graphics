import { join } from "node:path";
import { z } from "zod";
import {
	decodeReplayAuto,
	encodeReplayBinary,
} from "../../client/shared/replayCodec";
import type { Driver, GraphicEvent } from "../../client/shared/types";
import { formatIssues } from "../../schemas/issues";
import { ReplayFileSchema, ReplayUploadSchema } from "../../schemas/replay";
import { AppStatePatchSchema, AppStateSchema } from "../../schemas/state";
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

const LMU_BASE = process.env.LMU_BASE ?? "http://localhost:6397";

function jsonRes(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

function isValidHttpUrl(raw: string): boolean {
	try {
		const u = new URL(raw);
		return u.protocol === "http:" || u.protocol === "https:";
	} catch {
		return false;
	}
}

async function parseJsonBody<T>(
	req: Request,
	label: string,
): Promise<{ data: T } | { res: Response }> {
	try {
		return { data: (await req.json()) as T };
	} catch (err) {
		log.warn(`${label} — body is not JSON`, { err: String(err) });
		return { res: jsonRes({ error: "Body is not valid JSON" }, 400) };
	}
}

/**
 * Parse a JSON body against a schema. Returns either the validated value or a
 * 400 listing every issue, so a bad patch is rejected at the edge rather than
 * deep-merged into live broadcast state.
 */
async function parseBody<T>(
	req: Request,
	schema: z.ZodType<T, unknown>,
	label: string,
): Promise<{ data: T } | { res: Response }> {
	let raw: unknown;
	try {
		raw = await req.json();
	} catch (err) {
		log.warn(`${label} — body is not JSON`, { err: String(err) });
		return { res: jsonRes({ error: "Body is not valid JSON" }, 400) };
	}
	const parsed = schema.safeParse(raw);
	if (!parsed.success) {
		const issues = formatIssues(parsed.error);
		log.warn(`${label} — rejected by schema`, { issues });
		return { res: jsonRes({ error: "Validation failed", issues }, 400) };
	}
	return { data: parsed.data };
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

	// The API is unauthenticated: it drives a broadcast overlay from the same
	// machine/LAN as the operator, and the shared static key it used to check
	// was hardcoded into every client anyway, so it only ever cost a header.
	async handle(req: Request): Promise<Response> {
		const path = new URL(req.url).pathname.replace(/^\/api/, "");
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
		if (path.startsWith("/asset/")) {
			const parts = path.split("/");
			if (parts.length !== 3) return jsonRes({ error: "Not found" }, 404);

			log.debug("Accessing asset", {
				reqPath: `/assets/${parts[2]}`,
				path: join(Bun.main, `../assets/${parts[2]}`),
			});
			let file = Bun.file(join(Bun.main, `../../assets/${parts[2]}`));
			if (!(await file.exists()))
				file = Bun.file(join(Bun.main, `../../assets/error.svg`));
			if (!(await file.exists()))
				return jsonRes({ error: "Not found" }, 404);

			return new Response(file);
		}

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
				tickHz: this.sm.clock?.hz ?? 0,
			});
		}

		// GET /api/clock — StateClock statistics & tick rate
		if (path === "/clock" && method === "GET") {
			return jsonRes(
				this.sm.clock?.stats ?? {
					hz: 0,
					intervalMs: 0,
					running: false,
					ticks: 0,
					ingestedPatches: 0,
					flushedPatches: 0,
					coalescedPatches: 0,
					pending: false,
					lastTickMs: 0,
				},
			);
		}

		// PATCH /api/clock — update StateClock tick rate (0 = immediate, 1..120 Hz)
		if (path === "/clock" && method === "PATCH") {
			const body = await parseJsonBody<{ hz: number }>(
				req,
				"API PATCH /clock",
			);
			if ("res" in body) return body.res;
			const { hz } = body.data;
			if (
				typeof hz !== "number" ||
				!Number.isFinite(hz) ||
				hz < 0 ||
				hz > 120
			) {
				return jsonRes(
					{ error: "hz must be a finite number between 0 and 120" },
					400,
				);
			}
			this.sm.clock?.setHz(hz);
			return jsonRes({ ok: true, stats: this.sm.clock?.stats ?? null });
		}

		// GET /api/state
		if (path === "/state" && method === "GET") {
			log.debug("API GET /state");
			return jsonRes(this.sm.state);
		}

		// GET /api/state/schema — JSON Schema for the full state, generated from
		// the zod schema, plus the all-optional patch shape PATCH accepts.
		if (path === "/state/schema" && method === "GET") {
			log.debug("API GET /state/schema");
			return jsonRes({
				state: z.toJSONSchema(AppStateSchema),
				patch: z.toJSONSchema(AppStatePatchSchema),
			});
		}

		// PATCH /api/state
		if (path === "/state" && method === "PATCH") {
			const body = await parseBody(
				req,
				AppStatePatchSchema,
				"API PATCH /state",
			);
			if ("res" in body) return body.res;
			log.debug("API PATCH /state", { keys: Object.keys(body.data) });
			this.sm.patch(body.data);
			this.sm.flush();
			return jsonRes({ ok: true });
		}

		// POST /api/state/reset
		if (path === "/state/reset" && method === "POST") {
			log.info("API POST /state/reset — resetting to initial state");
			this.replay.stop();
			if (this.recorder.isRecording) this.recorder.stop();
			this.sm.replace(INITIAL_STATE);
			this.sm.flush();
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
			const body = await parseJsonBody<Partial<Driver>>(
				req,
				"API PATCH /drivers/:code",
			);
			if ("res" in body) return body.res;
			const patch = body.data;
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
			this.sm.flush();
			return jsonRes({ ok: true });
		}

		// POST /api/drivers/swap
		if (path === "/drivers/swap" && method === "POST") {
			const body = await parseJsonBody<{ posA: number; posB: number }>(
				req,
				"API POST /drivers/swap",
			);
			if ("res" in body) return body.res;
			const { posA, posB } = body.data;
			log.debug("API POST /drivers/swap", { posA, posB });
			const drivers = this.sm.state.drivers.map((d) => {
				if (d.position === posA) return { ...d, position: posB };
				if (d.position === posB) return { ...d, position: posA };
				return d;
			});
			this.sm.patch({ drivers });
			this.sm.flush();
			return jsonRes({ ok: true });
		}

		// POST /api/graphics/event
		if (path === "/graphics/event" && method === "POST") {
			const body = await parseJsonBody<GraphicEvent>(
				req,
				"API POST /graphics/event",
			);
			if ("res" in body) return body.res;
			const event = body.data;
			log.debug("API POST /graphics/event", { kind: event.kind });
			this.cm.broadcastEvent(event);
			return jsonRes({ ok: true });
		}

		// GET /api/replay/schema
		if (path === "/replay/schema" && method === "GET") {
			log.debug("API GET /replay/schema");
			return jsonRes(z.toJSONSchema(ReplayFileSchema));
		}

		// POST /api/replay — accepts binary .f1r or legacy JSON
		if (path === "/replay" && method === "POST") {
			const buf = new Uint8Array(await req.arrayBuffer());
			let decoded: Awaited<ReturnType<typeof decodeReplayAuto>>;
			try {
				decoded = await decodeReplayAuto(buf);
			} catch (err) {
				log.warn("API POST /replay — decode failed", {
					err: String(err),
				});
				return jsonRes(
					{ error: `Invalid replay payload: ${String(err)}` },
					400,
				);
			}
			const parsed = ReplayUploadSchema.safeParse(decoded.schema);
			if (!parsed.success) {
				const issues = formatIssues(parsed.error);
				log.warn("API POST /replay — rejected by schema", { issues });
				return jsonRes({ error: "Validation failed", issues }, 400);
			}
			const schema = parsed.data as ReplaySchema;
			log.info("API POST /replay — storing schema", {
				format: decoded.format,
				byteSize: decoded.byteSize,
				session: schema.sessionName,
				cars: schema.cars?.length ?? 0,
				hasInitialState: schema.initialState !== undefined,
			});
			// Advisory: a file that misses the schema still loads and plays.
			const warnings = this.replay.store(schema);
			this.sm.patch({
				replay: {
					loaded: true,
					durationMs: this.replay.durationMs,
					currentTimeMs: 0,
				},
			});
			this.sm.flush();
			return jsonRes({
				ok: true,
				warnings,
				format: decoded.format,
				byteSize: decoded.byteSize,
				eventCount: this.replay.schema?.events?.length ?? 0,
				durationMs: this.replay.durationMs,
			});
		}

		// GET /api/replay/export — download the currently loaded replay (.f1r by default)
		if (path === "/replay/export" && method === "GET") {
			const schema = this.replay.schema;
			if (!schema) return jsonRes({ error: "No replay stored" }, 404);
			const format = new URL(req.url).searchParams.get("format");
			if (format === "json") {
				return new Response(JSON.stringify(schema, null, 2), {
					headers: {
						"Content-Type": "application/json",
						"Content-Disposition": `attachment; filename="replay-${Date.now()}.json"`,
					},
				});
			}
			const bytes = await encodeReplayBinary(schema);
			return new Response(new Uint8Array(bytes), {
				headers: {
					"Content-Type": "application/octet-stream",
					"Content-Disposition": `attachment; filename="replay-${Date.now()}.f1r"`,
				},
			});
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

		// GET /api/replay/recording/export — download a binary .f1r replay file (?format=json for legacy)
		if (path === "/replay/recording/export" && method === "GET") {
			const data = this.recorder.export();
			if (!data) return jsonRes({ error: "Nothing recorded" }, 404);
			const format = new URL(req.url).searchParams.get("format");
			if (format === "json") {
				const filename = `replay-${Date.now()}.json`;
				return new Response(JSON.stringify(data, null, 2), {
					headers: {
						"Content-Type": "application/json",
						"Content-Disposition": `attachment; filename="${filename}"`,
					},
				});
			}
			const bytes = await encodeReplayBinary(data);
			const filename = `replay-${Date.now()}.f1r`;
			return new Response(new Uint8Array(bytes), {
				headers: {
					"Content-Type": "application/octet-stream",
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
			this.replay.start(this.sm, (ev) => this.cm.broadcastEvent(ev));
			return jsonRes({ ok: true });
		}

		// POST /api/replay/start-stepped — no timers; driven via /replay/advance
		if (path === "/replay/start-stepped" && method === "POST") {
			if (!this.replay.stored) {
				log.warn("API POST /replay/start-stepped — no schema stored");
				return jsonRes({ error: "No replay stored" }, 400);
			}
			log.info("API POST /replay/start-stepped");
			this.replay.startStepped(this.sm, (ev) =>
				this.cm.broadcastEvent(ev),
			);
			this.sm.flush();
			return jsonRes({ ok: true, durationMs: this.replay.durationMs });
		}

		// POST /api/replay/advance — fire events up to timeMs synchronously
		if (path === "/replay/advance" && method === "POST") {
			const body = await parseJsonBody<{ timeMs: number }>(
				req,
				"API POST /replay/advance",
			);
			if ("res" in body) return body.res;
			const { timeMs } = body.data;
			if (
				typeof timeMs !== "number" ||
				!Number.isFinite(timeMs) ||
				timeMs < 0
			) {
				return jsonRes(
					{ error: "timeMs must be a non-negative number" },
					400,
				);
			}
			log.silly("API POST /replay/advance", { timeMs });
			const fired = this.replay.advanceTo(timeMs);
			this.sm.flush();
			return jsonRes({ ok: true, fired });
		}

		// POST /api/replay/stop
		if (path === "/replay/stop" && method === "POST") {
			log.info("API POST /replay/stop");
			this.replay.stop();
			this.sm.patch({ replay: { playing: false } });
			this.sm.flush();
			return jsonRes({ ok: true });
		}

		// POST /api/replay/speed
		if (path === "/replay/speed" && method === "POST") {
			const body = await parseJsonBody<{ multiplier: number }>(
				req,
				"API POST /replay/speed",
			);
			if ("res" in body) return body.res;
			const { multiplier } = body.data;
			if (
				typeof multiplier !== "number" ||
				!Number.isFinite(multiplier) ||
				multiplier <= 0
			) {
				return jsonRes(
					{ error: "multiplier must be a positive number" },
					400,
				);
			}
			log.info("API POST /replay/speed", { multiplier });
			this.replay.setSpeed(multiplier);
			this.sm.patch({ replay: { speedMultiplier: multiplier } });
			return jsonRes({ ok: true });
		}

		// POST /api/replay/seek
		if (path === "/replay/seek" && method === "POST") {
			const body = await parseJsonBody<{ timeMs: number }>(
				req,
				"API POST /replay/seek",
			);
			if ("res" in body) return body.res;
			const { timeMs } = body.data;
			if (
				typeof timeMs !== "number" ||
				!Number.isFinite(timeMs) ||
				timeMs < 0
			) {
				return jsonRes(
					{ error: "timeMs must be a non-negative number" },
					400,
				);
			}
			log.debug("API POST /replay/seek", { timeMs });
			this.replay.seek(timeMs);
			this.sm.patch({ replay: { currentTimeMs: timeMs } });
			this.sm.flush();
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

		// GET /api/external/ac/recording/export — download a binary .f1r replay file
		if (path === "/external/ac/recording/export" && method === "GET") {
			const data = this.ac.exportRecording();
			if (!data) return jsonRes({ error: "Nothing recorded" }, 404);
			const format = new URL(req.url).searchParams.get("format");
			if (format === "json") {
				const filename = `ac-replay-${Date.now()}.json`;
				return new Response(JSON.stringify(data, null, 2), {
					headers: {
						"Content-Type": "application/json",
						"Content-Disposition": `attachment; filename="${filename}"`,
					},
				});
			}
			const bytes = await encodeReplayBinary(data);
			const filename = `ac-replay-${Date.now()}.f1r`;
			return new Response(new Uint8Array(bytes), {
				headers: {
					"Content-Type": "application/octet-stream",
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
			this.sm.patch({ replay: { recording: true, recordedEvents: 0 } });
			return jsonRes({ ok: true });
		}

		// POST /api/external/lmu/recording/stop
		if (path === "/external/lmu/recording/stop" && method === "POST") {
			this.recorder.stop();
			this.sm.patch({
				replay: {
					recording: false,
					recordedEvents: this.recorder.stats.events,
				},
			});
			return jsonRes({ ok: true });
		}

		// GET /api/external/lmu/recording/export
		if (path === "/external/lmu/recording/export" && method === "GET") {
			const data = this.recorder.export();
			if (!data) return jsonRes({ error: "Nothing recorded" }, 404);
			const format = new URL(req.url).searchParams.get("format");
			if (format === "json") {
				const filename = `lmu-replay-${Date.now()}.json`;
				return new Response(JSON.stringify(data, null, 2), {
					headers: {
						"Content-Type": "application/json",
						"Content-Disposition": `attachment; filename="${filename}"`,
					},
				});
			}
			const bytes = await encodeReplayBinary(data);
			const filename = `lmu-replay-${Date.now()}.f1r`;
			return new Response(new Uint8Array(bytes), {
				headers: {
					"Content-Type": "application/octet-stream",
					"Content-Disposition": `attachment; filename="${filename}"`,
				},
			});
		}

		// ── Legacy LMU HTTP proxy (kept for backwards compatibility) ─────────
		if (
			method === "GET" &&
			(path === "/lmu/overlay-state" ||
				path === "/lmu/vehicles" ||
				path === "/lmu/standings" ||
				path === "/lmu/session")
		) {
			const lmuBase =
				new URL(req.url).searchParams.get("base") ?? LMU_BASE;
			if (!isValidHttpUrl(lmuBase)) {
				return jsonRes({ error: "Invalid LMU base URL" }, 400);
			}
			const endpointMap: Record<string, string> = {
				"/lmu/overlay-state": "/webdata/overlays/state",
				"/lmu/vehicles": "/rest/sessions/getAllVehicles",
				"/lmu/standings": "/rest/watch/standings",
				"/lmu/session": "/rest/sessions/session",
			};
			try {
				const res = await fetch(`${lmuBase}${endpointMap[path]}`);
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
			const body = await parseJsonBody<Partial<OpenF1Config>>(
				req,
				"API PATCH /external/openf1/config",
			);
			if ("res" in body) return body.res;
			Object.assign(this.openf1.config, body.data);
			return jsonRes({
				ok: true,
				config: {
					...this.openf1.config,
					password: this.openf1.config.password ? "***" : "",
				},
			});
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
			const conn = gameId ? this.udp.get(gameId) : undefined;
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
