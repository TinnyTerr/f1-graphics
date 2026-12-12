import { useCallback, useEffect, useRef, useState } from "react";
import type { GraphicEvent } from "../../shared/types";

const dbg = (...args: unknown[]) => console.debug("[Events]", ...args);

export interface QueuedEvent {
	id: string;
	event: GraphicEvent;
	timestamp: number;
}

const LIFETIMES: Partial<Record<GraphicEvent["kind"], number>> = {
	fastest_lap: 10_000,
	overtake: 7_000,
	pit_out: 7_000,
	pit_in: 5_000,
	radio: 9_000,
	penalty: 8_000,
};

const DEFAULT_LIFETIME = 6_000;

export function useGraphicEvents() {
	const [queue, setQueue] = useState<QueuedEvent[]>([]);
	const counterRef = useRef(0);
	const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
		new Map(),
	);

	useEffect(() => {
		const timers = timersRef.current;
		return () => {
			for (const handle of timers.values()) clearTimeout(handle);
			timers.clear();
		};
	}, []);

	const push = useCallback((event: GraphicEvent) => {
		const id = `evt-${Date.now()}-${counterRef.current++}`;
		const lifetime = LIFETIMES[event.kind] ?? DEFAULT_LIFETIME;
		const item: QueuedEvent = { id, event, timestamp: Date.now() };

		dbg("push", { kind: event.kind, id, lifetimeMs: lifetime });

		setQueue((prev) => {
			if (prev.length >= 4) {
				const evicted = prev[0];
				if (evicted) {
					const h = timersRef.current.get(evicted.id);
					if (h) {
						clearTimeout(h);
						timersRef.current.delete(evicted.id);
					}
					dbg("queue full — evicted oldest", {
						evictedId: evicted.id,
					});
				}
				return [...prev.slice(1), item];
			}
			return [...prev, item];
		});

		const handle = setTimeout(() => {
			timersRef.current.delete(id);
			dbg("auto-dismiss", { id, kind: event.kind });
			setQueue((prev) => prev.filter((e) => e.id !== id));
		}, lifetime);
		timersRef.current.set(id, handle);
	}, []);

	const dismiss = useCallback((id: string) => {
		const handle = timersRef.current.get(id);
		if (handle) {
			clearTimeout(handle);
			timersRef.current.delete(id);
		}
		dbg("manual dismiss", { id });
		setQueue((prev) => prev.filter((e) => e.id !== id));
	}, []);

	return { queue, push, dismiss };
}
