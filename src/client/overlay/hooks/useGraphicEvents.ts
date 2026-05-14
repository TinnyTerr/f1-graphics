import { useCallback, useRef, useState } from "react";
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

	const push = useCallback((event: GraphicEvent) => {
		const id = `evt-${Date.now()}-${counterRef.current++}`;
		const lifetime = LIFETIMES[event.kind] ?? DEFAULT_LIFETIME;
		const item: QueuedEvent = { id, event, timestamp: Date.now() };

		dbg("push", { kind: event.kind, id, lifetimeMs: lifetime });

		setQueue((prev) => {
			const pruned = prev.length >= 4 ? prev.slice(1) : prev;
			if (pruned.length < prev.length) {
				dbg("queue full — evicted oldest", { evictedId: prev[0]?.id });
			}
			return [...pruned, item];
		});

		setTimeout(() => {
			dbg("auto-dismiss", { id, kind: event.kind });
			setQueue((prev) => prev.filter((e) => e.id !== id));
		}, lifetime);
	}, []);

	const dismiss = useCallback((id: string) => {
		dbg("manual dismiss", { id });
		setQueue((prev) => prev.filter((e) => e.id !== id));
	}, []);

	return { queue, push, dismiss };
}
