import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, ServerMessage } from "../../shared/types";

const WS_DEBUG =
	typeof location !== "undefined" &&
	new URLSearchParams(location.search).has("debug");
const dbg = (...args: unknown[]) => {
	if (WS_DEBUG) console.debug("[WS]", ...args);
};
const warn = (...args: unknown[]) => console.warn("[WS]", ...args);

export function useWebSocket(url: string) {
	const [connected, setConnected] = useState(false);
	const ws = useRef<WebSocket | null>(null);
	const queue = useRef<ClientMessage[]>([]);
	const listeners = useRef<Set<(msg: ServerMessage) => void>>(new Set());

	const send = useCallback((msg: ClientMessage) => {
		if (ws.current?.readyState === WebSocket.OPEN) {
			dbg("send", { type: msg.type });
			ws.current.send(JSON.stringify(msg));
		} else {
			dbg("send queued (not open)", {
				type: msg.type,
				queueLen: queue.current.length + 1,
			});
			queue.current.push(msg);
		}
	}, []);

	const subscribe = useCallback((fn: (msg: ServerMessage) => void) => {
		listeners.current.add(fn);
		dbg("subscriber added", { total: listeners.current.size });
		return () => {
			listeners.current.delete(fn);
			dbg("subscriber removed", { total: listeners.current.size });
		};
	}, []);

	useEffect(() => {
		let retryCount = 0;
		let disposed = false;
		let retryTimer: ReturnType<typeof setTimeout> | null = null;

		function connect() {
			if (disposed) return;
			dbg("connecting…", { url, attempt: retryCount + 1 });
			const socket = new WebSocket(url);
			ws.current = socket;

			socket.onopen = () => {
				if (disposed || ws.current !== socket) return;
				retryCount = 0;
				setConnected(true);
				dbg("connected — flushing queue", {
					queued: queue.current.length,
				});
				for (const m of queue.current) socket.send(JSON.stringify(m));
				queue.current = [];
			};

			socket.onmessage = (e) => {
				if (disposed || ws.current !== socket) return;
				try {
					const msg = JSON.parse(e.data as string) as ServerMessage;
					dbg("message received", {
						type: msg.type,
						...(msg.type === "patch"
							? { keys: Object.keys(msg.data) }
							: {}),
						...(msg.type === "state"
							? { drivers: msg.data.drivers.length }
							: {}),
						...(msg.type === "event"
							? { kind: msg.data.kind }
							: {}),
					});
					for (const fn of listeners.current) fn(msg);
					// Message counter polled by the offline video renderer to
					// know when server patches have reached the page.
					(window as unknown as { __wsMsgSeq?: number }).__wsMsgSeq =
						((window as unknown as { __wsMsgSeq?: number })
							.__wsMsgSeq ?? 0) + 1;
				} catch (err) {
					warn("message parse failed", err);
				}
			};

			socket.onclose = (ev) => {
				if (disposed || ws.current !== socket) return;
				setConnected(false);
				retryCount++;
				const delay = Math.min(2000 * retryCount, 10_000);
				dbg("disconnected — retrying", {
					code: ev.code,
					attempt: retryCount,
					delayMs: delay,
				});
				retryTimer = setTimeout(connect, delay);
			};

			socket.onerror = (ev) => {
				if (disposed || ws.current !== socket) return;
				warn("socket error", ev);
			};
		}

		connect();
		return () => {
			disposed = true;
			if (retryTimer !== null) {
				clearTimeout(retryTimer);
				retryTimer = null;
			}
			dbg("cleanup — closing socket");
			const socket = ws.current;
			ws.current = null;
			if (socket) {
				socket.onopen = null;
				socket.onmessage = null;
				socket.onclose = null;
				socket.onerror = null;
				socket.close();
			}
		};
	}, [url]);

	return { connected, send, subscribe };
}
