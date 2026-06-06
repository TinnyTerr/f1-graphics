import type { ServerWebSocket } from "bun";
import type { ClientMessage } from "../client/shared/types";
import { ApiRouter } from "./api/router";
import { LmuConnector } from "./external/LmuConnector";
import { OpenF1Connector } from "./external/OpenF1Connector";
import { UdpConnector } from "./external/UdpConnector";
import { log } from "./logger";
import { ReplayManager } from "./replay/ReplayManager";
import { INITIAL_STATE } from "./state/initialState";
import { PersistenceManager } from "./state/PersistenceManager";
import { StateManager } from "./state/StateManager";
import { ClientManager } from "./ws/ClientManager";

export { log };

// Tags burned into ws.data so handlers can distinguish connection types
type WsTag =
	| { mode: "control" }
	| { mode: "lmu"; lmuUrl: string; lmuOrigin: string };

// Outgoing LMU WebSocket connections keyed by the browser-side server socket
const lmuBridges = new Map<ServerWebSocket<WsTag>, WebSocket>();

const LMU_WS_URL =
	process.env.LMU_WS_URL ?? "ws://localhost:6398/websocket/controlpanel";
const LMU_ORIGIN = process.env.LMU_ORIGIN ?? "http://localhost:6397";

export async function createServer(
	overlayHtml: Response,
	controlHtml: Response,
) {
	log.info("F1 Graphics server initialising…");

	const persistence = new PersistenceManager(".cache/state.json");
	const saved = await persistence.load();
	if (saved) log.info("State restored from disk");

	const sm = new StateManager(saved ?? INITIAL_STATE);
	const cm = new ClientManager();
	const replay = new ReplayManager();
	const lmu = new LmuConnector(sm);
	const openf1 = new OpenF1Connector(sm);
	const udp = new UdpConnector(sm);
	const router = new ApiRouter(sm, cm, replay, lmu, openf1, udp);

	sm.onChange((patch) => {
		log.silly("StateManager onChange triggered — broadcasting patch");
		cm.broadcastPatch(patch);
		persistence.scheduleWrite(sm.state);
	});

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

			// LMU proxy WebSocket — browser connects here, we forward to LMU
			if (pathname === "/lmu-ws") {
				log.debug("WS upgrade requested (LMU bridge)");
				const sp = new URL(req.url).searchParams;
				const lmuUrl = sp.get("url") ?? LMU_WS_URL;
				const lmuOrigin = sp.get("origin") ?? LMU_ORIGIN;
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

			if (pathname.startsWith("/api/")) return router.handle(req);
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
				const lmuWs = new WebSocket(lmuUrl, {
					headers: { Origin: lmuOrigin },
				} as unknown as string[]);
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
				try {
					const msg = JSON.parse(message as string) as ClientMessage;
					log.debug("WS message received", {
						type: msg.type,
						keys:
							msg.type === "update"
								? Object.keys(msg.data)
								: undefined,
					});
					if (msg.type === "update") sm.patch(msg.data);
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
		logLevel:
			process.env.LOG_LEVEL ??
			(process.env.NODE_ENV === "production" ? "info(3)" : "silly(0)"),
	});

	return server;
}
