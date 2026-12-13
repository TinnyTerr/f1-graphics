import type { ServerWebSocket } from "bun";
import type { ClientMessage, ExternalStatusData } from "../client/shared/types";
import { formatIssues } from "../schemas/issues";
import { AppStatePatchSchema } from "../schemas/state";
import { ApiRouter } from "./api/router";
import { AcConnector } from "./external/AcConnector";
import { LmuConnector } from "./external/LmuConnector";
import { OpenF1Connector } from "./external/OpenF1Connector";
import { createUdpConnectors } from "./external/udp-games";
import { log } from "./logger";
import { ReplayManager } from "./replay/ReplayManager";
import { ReplayRecorder } from "./replay/ReplayRecorder";
import { INITIAL_STATE } from "./state/initialState";
import { PersistenceManager } from "./state/PersistenceManager";
import { StateClock } from "./state/StateClock";
import { StateManager } from "./state/StateManager";
import { ClientManager } from "./ws/ClientManager";

export { log };

// Tags burned into ws.data so handlers can distinguish connection types
type WsTag =
	| { mode: "control" }
	| { mode: "ac" }
	| { mode: "lmu"; lmuUrl: string; lmuOrigin: string };

// Outgoing LMU WebSocket connections keyed by the browser-side server socket
const lmuBridges = new Map<ServerWebSocket<WsTag>, WebSocket>();

const LMU_WS_URL =
	process.env.LMU_WS_URL ?? "ws://localhost:6398/websocket/controlpanel";
const LMU_ORIGIN = process.env.LMU_ORIGIN ?? "http://localhost:6397";

function isValidWsUrl(raw: string): boolean {
	try {
		const u = new URL(raw);
		return u.protocol === "ws:" || u.protocol === "wss:";
	} catch {
		return false;
	}
}

export async function createServer(
	overlayHtml: Response,
	controlHtml: Response,
) {
	log.info("F1 Graphics server initialising…");

	const persistence = new PersistenceManager(".cache/state.json");
	const saved = await persistence.load();
	if (saved) log.info("State restored from disk");

	const sm = new StateManager(saved ?? INITIAL_STATE);
	const clock = new StateClock(sm);
	sm.attachClock(clock);
	clock.start();
	const cm = new ClientManager();
	const replay = new ReplayManager();
	// Global recorder — captures every state patch regardless of which
	// connector or operator action produced it.
	const recorder = new ReplayRecorder(sm);
	const lmu = new LmuConnector(sm);
	lmu.recordingStatus = () => ({
		isRecording: recorder.isRecording,
		events: recorder.stats.events,
	});
	const openf1 = new OpenF1Connector(sm);
	const udpConnectors = createUdpConnectors(sm);
	const ac = new AcConnector(sm);
	const router = new ApiRouter(
		sm,
		cm,
		replay,
		recorder,
		lmu,
		openf1,
		udpConnectors,
		ac,
	);

	sm.onChange((change) => {
		log.silly("StateManager onChange triggered — broadcasting");
		// A replacement is broadcast as a full state dump: merging a whole
		// state into the clients' copies would leave stale keys behind in
		// records like pitLane and driverTrackPositions.
		if (change.kind === "replace") cm.broadcastState(change.state);
		else cm.broadcastPatch(change.patch);
		persistence.scheduleWrite(sm.state);
	});

	// ── External connector status push ────────────────────────────────────
	// Instead of every control-panel tab polling /api/external/*/status over
	// HTTP, the server diffs the combined status once a second and pushes it
	// over the main WebSocket only when something changed.
	const gatherExternalStatus = (): ExternalStatusData => ({
		lmu: lmu.status,
		openf1: openf1.status,
		udp: Array.from(udpConnectors.values(), (c) => c.status),
		ac: ac.status,
	});

	let lastExternalJson = "";
	setInterval(() => {
		if (cm.size === 0) return;
		const data = gatherExternalStatus();
		const json = JSON.stringify(data);
		if (json === lastExternalJson) return;
		lastExternalJson = json;
		cm.broadcastExternal(data);
	}, 1000);

	const PORT = Number(process.env.PORT ?? 3000);

	const server = Bun.serve({
		port: PORT,
		routes: {
			"/": overlayHtml,
			"/control": controlHtml,
		},
		async fetch(req, srv) {
			const { pathname } = new URL(req.url);

			// Main graphics WebSocket
			if (pathname === "/ws") {
				log.debug("WS upgrade requested (control)");
				if (srv.upgrade(req, { data: { mode: "control" } as WsTag }))
					return;
				return new Response("WebSocket upgrade failed", {
					status: 400,
				});
			}

			// Assetto Corsa telemetry WebSocket — the in-game CSP app connects
			// here and streams JSON snapshots into the AC connector.
			if (pathname === "/ac-ws") {
				log.debug("WS upgrade requested (AC telemetry)");
				if (srv.upgrade(req, { data: { mode: "ac" } as WsTag })) return;
				return new Response("WebSocket upgrade failed", {
					status: 400,
				});
			}

			// LMU proxy WebSocket — browser connects here, we forward to LMU
			if (pathname === "/lmu-ws") {
				log.debug("WS upgrade requested (LMU bridge)");
				const sp = new URL(req.url).searchParams;
				const lmuUrl = sp.get("url") ?? LMU_WS_URL;
				const lmuOrigin = sp.get("origin") ?? LMU_ORIGIN;
				if (!isValidWsUrl(lmuUrl)) {
					return new Response("Invalid LMU WebSocket URL", {
						status: 400,
					});
				}
				if (
					srv.upgrade(req, {
						data: { mode: "lmu", lmuUrl, lmuOrigin } as WsTag,
					})
				)
					return;
				return new Response("WebSocket upgrade failed", {
					status: 400,
				});
			}

			if (pathname.startsWith("/api/") || pathname.startsWith("/asset/"))
				return router.handle(req);

			log.warn("API route not found", {
				method: req.method,
				path: req.url,
			});
			return new Response(JSON.stringify({ error: "Not found" }), {
				status: 404,
				headers: { "Content-Type": "application/json" },
			});
		},
		websocket: {
			open(ws: ServerWebSocket<WsTag>) {
				if (ws.data.mode === "control") {
					log.info("WS control client connected", {
						total: cm.size + 1,
					});
					cm.connect(
						ws as unknown as ServerWebSocket<unknown>,
						sm.state,
					);
					cm.sendExternal(
						ws as unknown as ServerWebSocket<unknown>,
						gatherExternalStatus(),
					);
					return;
				}

				if (ws.data.mode === "ac") {
					ac.handleWsOpen();
					return;
				}

				// LMU bridge — open an outgoing WS to LMU with the required Origin
				const { lmuUrl, lmuOrigin } = ws.data as {
					mode: "lmu";
					lmuUrl: string;
					lmuOrigin: string;
				};
				log.info("WS LMU bridge opened — connecting to LMU", {
					url: lmuUrl,
					origin: lmuOrigin,
				});

				// Bun extension: second argument to WebSocket can be an options
				// object with a `headers` field (not in the WHATWG typedefs).
				let lmuWs: WebSocket;
				try {
					lmuWs = new WebSocket(lmuUrl, {
						headers: { Origin: lmuOrigin },
					} as unknown as string[]);
				} catch (err) {
					log.warn("LMU bridge: failed to open WebSocket", {
						url: lmuUrl,
						err: String(err),
					});
					ws.close(1011, "Failed to connect to LMU");
					return;
				}
				lmuBridges.set(ws, lmuWs);

				lmuWs.onopen = () => {
					log.info("LMU bridge: connected to LMU WebSocket");
				};

				lmuWs.onmessage = (e: MessageEvent) => {
					log.silly("LMU bridge: message forwarded to browser");
					ws.send(e.data as string);
				};

				lmuWs.onclose = (e: CloseEvent) => {
					log.info("LMU bridge: LMU WS closed", {
						code: e.code,
						reason: e.reason,
					});
					lmuBridges.delete(ws);
					ws.close();
				};

				lmuWs.onerror = () => {
					log.warn("LMU bridge: WebSocket error");
					lmuBridges.delete(ws);
					ws.close();
				};
			},

			message(ws: ServerWebSocket<WsTag>, message: string | Buffer) {
				if (ws.data.mode === "lmu") {
					// LMU is one-way (server→client only); ignore anything from browser
					log.silly("LMU bridge: ignoring message from browser");
					return;
				}
				if (ws.data.mode === "ac") {
					// In-game telemetry snapshot → AC connector
					try {
						ac.ingest(JSON.parse(message as string));
					} catch (err) {
						log.warn("AC WS: snapshot parse failed", {
							err: String(err),
						});
					}
					return;
				}
				try {
					const msg = JSON.parse(message as string) as ClientMessage;
					log.debug("WS message received", {
						type: msg.type,
						keys:
							msg.type === "update"
								? Object.keys(msg.data)
								: undefined,
					});
					if (msg.type === "update") {
						const parsed = AppStatePatchSchema.safeParse(msg.data);
						if (!parsed.success) {
							log.warn("WS update rejected by schema", {
								issues: formatIssues(parsed.error),
							});
							return;
						}
						sm.patch(parsed.data);
					}
				} catch (err) {
					log.warn("WS message parse failed", { err: String(err) });
				}
			},

			close(ws: ServerWebSocket<WsTag>) {
				if (ws.data.mode === "lmu") {
					const lmuWs = lmuBridges.get(ws);
					if (lmuWs) {
						log.info(
							"LMU bridge: browser disconnected — closing LMU WS",
						);
						lmuWs.close();
						lmuBridges.delete(ws);
					}
					return;
				}
				if (ws.data.mode === "ac") {
					ac.handleWsClose();
					return;
				}
				cm.disconnect(ws as unknown as ServerWebSocket<unknown>);
				log.info("WS control client disconnected", { total: cm.size });
			},
		},
		development: process.env.NODE_ENV !== "production" && {
			hmr: true,
			console: true,
		},
	});

	log.info("F1 Graphics server ready", {
		overlay: `${server.url}`,
		control: `${server.url}control`,
		api: `${server.url}api/state`,
		lmuProxy: `${server.url}lmu-ws → ${LMU_WS_URL}`,
		tickHz: clock.hz,
		logLevel:
			process.env.LOG_LEVEL ??
			(process.env.NODE_ENV === "production" ? "info(3)" : "silly(0)"),
	});

	return server;
}
