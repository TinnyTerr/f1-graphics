/**
 * Session-clock maths, shared by the overlay, the control panel and replay
 * playback so every surface agrees on what the countdown reads.
 *
 * `clockStartedAt` is a wall-clock epoch in **milliseconds** and `clockTotalMs`
 * the ms left on the clock at that instant, so the live value is simply
 * `clockTotalMs - (now - clockStartedAt)`.
 */

/** Epochs below this are seconds, not milliseconds (2001-09-09 in ms). */
const MS_EPOCH_FLOOR = 1e12;

/**
 * Coerce a clock epoch to milliseconds. Some sources (game telemetry, hand-
 * authored replay files) carry a *seconds* epoch, which otherwise makes the
 * elapsed term ~1.8e12 ms and pins the countdown at zero.
 */
export function normaliseClockEpoch(startedAt: number): number {
	return startedAt < MS_EPOCH_FLOOR ? startedAt * 1000 : startedAt;
}

/**
 * Milliseconds left on a running session clock, or null when no clock is
 * running. Never negative — an expired clock reads zero.
 */
export function clockRemainingMs(
	session: {
		clockStartedAt: number | null;
		clockTotalMs: number | null;
	},
	now: number = Date.now(),
): number | null {
	const { clockStartedAt, clockTotalMs } = session;
	if (
		typeof clockStartedAt !== "number" ||
		typeof clockTotalMs !== "number" ||
		!Number.isFinite(clockStartedAt) ||
		!Number.isFinite(clockTotalMs)
	)
		return null;
	const startedAt = normaliseClockEpoch(clockStartedAt);
	return Math.max(0, clockTotalMs - (now - startedAt));
}
