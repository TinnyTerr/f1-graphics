import { useEffect, useRef, useState } from "react";

/**
 * An editable field whose authoritative value lives on the server.
 *
 * Control panels used to seed a `useState` from a prop once on mount and never
 * resync, so the box silently lied whenever the server value changed —
 * a second operator window, a connector restart, or just a page reload landing
 * on stale defaults.
 *
 * This keeps the server value as the source of truth while still allowing free
 * typing: local edits win until they are committed or reset, and any *change*
 * to the server value adopts it (rather than fighting the user on every render).
 *
 * ```ts
 * const port = useServerField(status.config.port);
 * <input value={port.value} onChange={(e) => port.set(Number(e.target.value))} />
 * <button onClick={() => { save(port.value); port.commit(); }}>APPLY</button>
 * ```
 */
export function useServerField<T>(
	serverValue: T,
	equals: (a: T, b: T) => boolean = Object.is,
): {
	/** Current value to render — the local draft if edited, else the server's. */
	value: T;
	/** True when the local draft differs from the server value. */
	dirty: boolean;
	set: (v: T) => void;
	/** Accept the server value, discarding any draft. */
	commit: () => void;
} {
	const [draft, setDraft] = useState<{ v: T } | null>(null);
	const lastServer = useRef(serverValue);
	const equalsRef = useRef(equals);
	equalsRef.current = equals;

	// When the server value genuinely changes, adopt it and drop the draft —
	// the operator's stale edit is no longer meaningful against a new baseline.
	useEffect(() => {
		if (!equalsRef.current(lastServer.current, serverValue)) {
			lastServer.current = serverValue;
			setDraft(null);
		}
	}, [serverValue]);

	return {
		value: draft ? draft.v : serverValue,
		dirty: draft !== null && !equals(draft.v, serverValue),
		set: (v: T) => setDraft({ v }),
		commit: () => setDraft(null),
	};
}
