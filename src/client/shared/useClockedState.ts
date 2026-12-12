import { useCallback, useEffect, useRef, useState } from "react";
import { composePatch, deepMerge } from "./patch";
import type { DeepPartial } from "./types";

/**
 * Parse optional `?hz=N` from the browser URL.
 * - `0` uses `requestAnimationFrame` (used by deterministic offline video rendering).
 * - `1..120` runs a fixed-rate commit clock at N Hz.
 */
export function parseClientHz(defaultHz = 20): number {
	if (typeof location === "undefined") return defaultHz;
	const raw = new URLSearchParams(location.search).get("hz");
	if (raw === null) return defaultHz;
	const parsed = Number(raw);
	if (!Number.isFinite(parsed)) return defaultHz;
	if (parsed <= 0) return 0;
	return Math.min(120, Math.max(1, Math.round(parsed)));
}

/**
 * Consume-latest + fixed clock-cycle state hook for React clients.
 *
 * Incoming WebSocket messages (`ingestState` / `ingestPatch`) only buffer the
 * latest state/composed patch in refs without triggering React re-renders.
 * A fixed-interval tick commits the buffered state at most once per cycle.
 */
export function useClockedState<T extends object>(
	initialFactory: () => T,
	hz = 20,
) {
	const effectiveHz =
		hz <= 0 ? 0 : Math.min(120, Math.max(1, Math.round(hz)));
	const [state, setState] = useState<T>(initialFactory);

	const initializedRef = useRef(false);
	const pendingReplaceRef = useRef<T | null>(null);
	const pendingPatchRef = useRef<DeepPartial<T> | null>(null);
	const rafRef = useRef<number | null>(null);

	const commitPending = useCallback(() => {
		const rep = pendingReplaceRef.current;
		const pat = pendingPatchRef.current;
		if (rep === null && pat === null) return;
		pendingReplaceRef.current = null;
		pendingPatchRef.current = null;

		if (rep !== null) {
			setState(rep);
		} else if (pat !== null) {
			setState((prev) => deepMerge(prev, pat));
		}
	}, []);

	const scheduleRaf = useCallback(() => {
		if (rafRef.current !== null) return;
		rafRef.current = requestAnimationFrame(() => {
			rafRef.current = null;
			commitPending();
		});
	}, [commitPending]);

	useEffect(() => {
		if (effectiveHz === 0) {
			return () => {
				if (rafRef.current !== null) {
					cancelAnimationFrame(rafRef.current);
					rafRef.current = null;
				}
			};
		}
		const intervalMs = Math.max(8, Math.round(1000 / effectiveHz));
		const id = setInterval(commitPending, intervalMs);
		return () => clearInterval(id);
	}, [effectiveHz, commitPending]);

	const ingestState = useCallback(
		(next: T) => {
			if (!initializedRef.current) {
				initializedRef.current = true;
				pendingReplaceRef.current = null;
				pendingPatchRef.current = null;
				setState(next);
				return;
			}
			pendingReplaceRef.current = next;
			pendingPatchRef.current = null;
			if (effectiveHz === 0) scheduleRaf();
		},
		[effectiveHz, scheduleRaf],
	);

	const ingestPatch = useCallback(
		(patch: DeepPartial<T>) => {
			if (pendingReplaceRef.current !== null) {
				pendingReplaceRef.current = deepMerge(
					pendingReplaceRef.current,
					patch,
				);
			} else {
				pendingPatchRef.current = pendingPatchRef.current
					? (composePatch(
							pendingPatchRef.current,
							patch,
						) as DeepPartial<T>)
					: patch;
			}
			if (effectiveHz === 0) scheduleRaf();
		},
		[effectiveHz, scheduleRaf],
	);

	return { state, ingestState, ingestPatch, hz: effectiveHz };
}
