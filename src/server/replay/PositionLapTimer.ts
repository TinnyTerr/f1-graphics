import { formatLapTime } from "../external/lmu-transform";
import type { ReplaySchema } from "./ReplayManager";

/**
 * Derives lap times for replay from raw car track-position samples instead
 * of trusting each connector's self-reported lastLapTimeMs. Works like a
 * trackside transponder loop: a "crossing" is logged every time a car's
 * lap-fraction wraps downward through a reference point, and consecutive
 * crossing timestamps for the same car give an exact lap time.
 *
 * Pure — takes a stored ReplaySchema and produces a lookup table, no live
 * state involved, so it's cheap to rebuild whenever the reference point
 * changes.
 */

interface Sample {
	atMs: number;
	frac: number;
}

export interface LapTimeEntry {
	atMs: number;
	lapTimeMs: number;
}

export class PositionLapTimer {
	private table = new Map<string, LapTimeEntry[]>();
	private bestSoFar = new Map<
		string,
		{ atMs: number; lapTimeMs: number }[]
	>();

	constructor(schema: ReplaySchema, referenceFrac = 0) {
		const samples = collectSamples(schema);
		for (const [code, points] of samples) {
			const crossings = detectCrossings(points, referenceFrac);
			const laps: LapTimeEntry[] = [];
			for (let i = 1; i < crossings.length; i++) {
				const prev = crossings[i - 1];
				const cur = crossings[i];
				if (prev === undefined || cur === undefined) continue;
				laps.push({ atMs: cur, lapTimeMs: cur - prev });
			}
			this.table.set(code, laps);

			const bests: { atMs: number; lapTimeMs: number }[] = [];
			let best = Number.POSITIVE_INFINITY;
			for (const lap of laps) {
				if (lap.lapTimeMs < best) best = lap.lapTimeMs;
				bests.push({ atMs: lap.atMs, lapTimeMs: best });
			}
			this.bestSoFar.set(code, bests);
		}
	}

	/** Most recent position-derived lap time in effect at atMs, formatted like the live connectors do. */
	lastLapAt(code: string, atMs: number): string | null {
		const laps = this.table.get(code);
		if (!laps || laps.length === 0) return null;
		const entry = lastAtOrBefore(laps, atMs);
		return entry ? formatLapTime(entry.lapTimeMs / 1000) : null;
	}

	/** This driver's personal-best lap time in effect at atMs. */
	fastestLapAt(code: string, atMs: number): string | null {
		const bests = this.bestSoFar.get(code);
		if (!bests || bests.length === 0) return null;
		const entry = lastAtOrBefore(bests, atMs);
		return entry ? formatLapTime(entry.lapTimeMs / 1000) : null;
	}

	/** Whether `code` currently holds the overall-best position-derived lap at atMs. */
	isOverallFastestAt(code: string, atMs: number): boolean {
		let overallBest = Number.POSITIVE_INFINITY;
		let overallCode: string | null = null;
		for (const [c, bests] of this.bestSoFar) {
			const entry = lastAtOrBefore(bests, atMs);
			if (entry && entry.lapTimeMs < overallBest) {
				overallBest = entry.lapTimeMs;
				overallCode = c;
			}
		}
		return overallCode === code;
	}

	/** True once any driver has recorded at least one position-derived lap. */
	get hasData(): boolean {
		for (const laps of this.table.values())
			if (laps.length > 0) return true;
		return false;
	}
}

function lastAtOrBefore<T extends { atMs: number }>(
	entries: T[],
	atMs: number,
): T | null {
	let result: T | null = null;
	for (const e of entries) {
		if (e.atMs > atMs) break;
		result = e;
	}
	return result;
}

function collectSamples(schema: ReplaySchema): Map<string, Sample[]> {
	const byCode = new Map<string, Sample[]>();
	const push = (
		atMs: number,
		positions: Record<string, number | undefined> | undefined,
	) => {
		if (!positions) return;
		for (const [code, frac] of Object.entries(positions)) {
			if (frac === undefined) continue;
			let list = byCode.get(code);
			if (!list) {
				list = [];
				byCode.set(code, list);
			}
			list.push({ atMs, frac });
		}
	};

	push(0, schema.initialState?.trackMap?.driverPositions);
	for (const ev of schema.events ?? []) {
		if (!("state" in ev)) continue;
		const timeMs = parseReplayTime(ev.time);
		push(timeMs, ev.state.trackMap?.driverPositions);
	}

	for (const list of byCode.values()) list.sort((a, b) => a.atMs - b.atMs);
	return byCode;
}

/**
 * Timestamps (ms) at which `points` passes forward through `referenceFrac`,
 * whether or not that pass happens to coincide with the 1→0 wrap (it only
 * does when referenceFrac is 0).
 */
function detectCrossings(points: Sample[], referenceFrac: number): number[] {
	const crossings: number[] = [];
	for (let i = 1; i < points.length; i++) {
		const prev = points[i - 1];
		const cur = points[i];
		if (!prev || !cur) continue;
		let travelled: number;
		let toReference: number;
		if (cur.frac >= prev.frac) {
			// Straight forward motion, no wrap.
			travelled = cur.frac - prev.frac;
			toReference = referenceFrac - prev.frac;
			if (toReference < 0 || toReference > travelled) continue;
		} else {
			// Only treat a large downward jump (> 0.5 lap) as a genuine 1→0
			// start/finish wrap; small backward deltas are telemetry jitter or
			// reversing and must not fabricate a full lap.
			if (prev.frac - cur.frac <= 0.5) continue;
			// Wrapped through 1→0; path is prev.frac → 1 → 0 → cur.frac.
			travelled = 1 - prev.frac + cur.frac;
			toReference =
				referenceFrac >= prev.frac
					? referenceFrac - prev.frac
					: referenceFrac < cur.frac
						? 1 - prev.frac + referenceFrac
						: -1;
			if (toReference < 0 || toReference > travelled) continue;
		}
		if (travelled <= 0) continue;
		const frac = toReference / travelled;
		crossings.push(prev.atMs + (cur.atMs - prev.atMs) * frac);
	}
	return crossings;
}

function parseReplayTime(t: string): number {
	const [m, rest] = t.split(":");
	const [s, cs] = (rest ?? "0.0").split(".");
	return (
		parseInt(m ?? "0", 10) * 60_000 +
		parseInt(s ?? "0", 10) * 1_000 +
		parseInt(cs ?? "0", 10) * 10
	);
}
