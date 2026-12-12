import { describe, expect, test } from "bun:test";
import { createDefaultState } from "../client/shared/defaultState";
import type { AppState } from "../client/shared/types";
import { ReplayManager } from "../server/replay/ReplayManager";
import { ReplayRecorder } from "../server/replay/ReplayRecorder";
import { ReplayTimeline } from "../server/replay/ReplayTimeline";
import { StateManager } from "../server/state/StateManager";

function freshState(): AppState {
	const s = createDefaultState();
	s.session.name = "TEST GP";
	s.session.type = "timed";
	s.drivers = [];
	return s;
}

describe("ReplayTimeline t=0 scheduling", () => {
	test("fires events sitting exactly at t=0", async () => {
		const timeline = new ReplayTimeline();
		const fired: string[] = [];
		timeline.play([
			{ id: "zero", timeMs: 0, fire: () => fired.push("zero") },
			{ id: "later", timeMs: 20, fire: () => fired.push("later") },
		]);

		await new Promise((r) => setTimeout(r, 60));
		// "zero" used to be skipped entirely by the `<= fromMs` guard.
		expect(fired).toEqual(["zero", "later"]);
		timeline.stop();
	});

	test("a seek does not re-fire the event it lands on", async () => {
		const timeline = new ReplayTimeline();
		const fired: string[] = [];
		timeline.play([
			{ id: "a", timeMs: 0, fire: () => fired.push("a") },
			{ id: "b", timeMs: 500, fire: () => fired.push("b") },
			{ id: "c", timeMs: 1000, fire: () => fired.push("c") },
		]);
		await new Promise((r) => setTimeout(r, 20));

		fired.length = 0;
		timeline.seek(500);
		// Catch-up fires a and b synchronously…
		expect(fired).toEqual(["a", "b"]);

		await new Promise((r) => setTimeout(r, 30));
		// …and b is not scheduled again on top of the catch-up.
		expect(fired.filter((f) => f === "b")).toHaveLength(1);
		timeline.stop();
	});
});

describe("clockRemainingMs round trip", () => {
	test("a recorded countdown is restored on playback", async () => {
		const sm = new StateManager(freshState());
		const recorder = new ReplayRecorder(sm);

		// A connector starts a 10-minute session clock, then recording begins.
		sm.patch({
			session: { clockStartedAt: Date.now(), clockTotalMs: 600_000 },
		});
		recorder.start();

		const schema = recorder.export()!;
		recorder.stop();

		// The recorder strips the raw clock fields from the snapshot and
		// represents the countdown as a compact clockRemainingMs event.
		expect(schema.initialState?.session?.clockStartedAt).toBeUndefined();
		expect(schema.initialState?.session?.clockTotalMs).toBeUndefined();
		const clockEvents = (schema.events ?? []).filter(
			(e) => "clockRemainingMs" in e,
		);
		expect(clockEvents.length).toBeGreaterThan(0);
		expect(clockEvents[0]!.time).toBe("00:00.00");

		// Play it back into a clean state manager.
		const target = new StateManager(freshState());
		const manager = new ReplayManager();
		manager.store(schema);
		manager.start(target);

		await new Promise((r) => setTimeout(r, 60));

		// The whole point: the countdown is live again rather than absent.
		const s = target.state.session;
		expect(s.clockStartedAt).not.toBeNull();
		expect(s.clockTotalMs).not.toBeNull();
		expect(s.clockTotalMs!).toBeGreaterThan(590_000);
		expect(s.clockTotalMs!).toBeLessThanOrEqual(600_000);

		manager.stop();
	});

	test("a partial clock re-sync is still recorded", () => {
		const sm = new StateManager(freshState());
		const recorder = new ReplayRecorder(sm);
		sm.patch({
			session: { clockStartedAt: Date.now(), clockTotalMs: 600_000 },
		});
		recorder.start();

		// A connector re-syncs only clockStartedAt — a red-flag restart, say.
		// The patch alone doesn't prove the clock is running, but the live
		// state does. This used to be swallowed with nothing recorded.
		sm.patch({
			session: { clockStartedAt: Date.now() - 120_000 },
		});

		const events = recorder.export()?.events ?? [];
		const clocks = events.filter((e) => "clockRemainingMs" in e);
		expect(clocks.length).toBeGreaterThanOrEqual(2);
		const last = clocks.at(-1) as { clockRemainingMs: number };
		// ~2 minutes have notionally elapsed, so ~8 minutes remain.
		expect(last.clockRemainingMs).toBeGreaterThan(470_000);
		expect(last.clockRemainingMs).toBeLessThan(490_000);
		recorder.stop();
	});
});

describe("a clock carried by initialState", () => {
	test("drives the countdown instead of being discarded", async () => {
		// Hand-authored / externally exported file: the countdown lives on the
		// snapshot rather than as a clockRemainingMs event. Playback used to null
		// both fields, leaving the overlay with no clock and no timeRemaining.
		const target = new StateManager(freshState());
		const manager = new ReplayManager();
		manager.store({
			schemaVersion: 2,
			sessionName: "PORPOISE CUP",
			initialState: {
				session: {
					name: "PORPOISE CUP",
					type: "timed",
					clockStartedAt: Date.now() - 60_000,
					clockTotalMs: 600_000,
				},
			},
			events: [],
			durationMs: 5000,
		});
		manager.start(target);
		await new Promise((r) => setTimeout(r, 30));

		const s = target.state.session;
		expect(s.clockStartedAt).not.toBeNull();
		// One minute of the ten had already run when the snapshot was taken.
		expect(s.clockTotalMs!).toBeGreaterThan(530_000);
		expect(s.clockTotalMs!).toBeLessThan(545_000);

		manager.stop();
	});

	test("a seconds epoch is treated as seconds, not milliseconds", async () => {
		// Some sources write clockStartedAt in seconds; the ms maths then made
		// the elapsed term ~1.8e12 and pinned the countdown at zero.
		const target = new StateManager(freshState());
		const manager = new ReplayManager();
		manager.store({
			schemaVersion: 2,
			initialState: {
				session: {
					type: "timed",
					clockStartedAt: Math.floor((Date.now() - 30_000) / 1000),
					clockTotalMs: 3_600_000,
				},
			},
			events: [],
		});
		manager.start(target);
		await new Promise((r) => setTimeout(r, 30));

		expect(target.state.session.clockTotalMs!).toBeGreaterThan(3_560_000);
		expect(target.state.session.clockTotalMs!).toBeLessThan(3_575_000);

		manager.stop();
	});
});

describe("replay playback no longer hides the live graphics", () => {
	test("starting playback leaves the on-air REPLAY bug alone", async () => {
		const sm = new StateManager(freshState());
		const recorder = new ReplayRecorder(sm);
		recorder.start();
		sm.patch({ trackStatus: "yellow" });
		const schema = recorder.export()!;
		recorder.stop();

		const target = new StateManager(freshState());
		const manager = new ReplayManager();
		manager.store(schema);
		manager.start(target);
		await new Promise((r) => setTimeout(r, 30));

		// Engine reports playback…
		expect(target.state.replay.playing).toBe(true);
		// …but the bug graphic — which drives `suppress` in the overlay and
		// used to blank the tower, lower third, popouts and track map for the
		// whole replay — stays hidden unless the operator raises it.
		expect(target.state.graphics.replayBug.visible).toBe(false);

		manager.stop();
	});

	test("backward seek restores initialState instead of leaving stale flags", () => {
		const target = new StateManager(freshState());
		const manager = new ReplayManager();
		manager.store({
			schemaVersion: 2,
			initialState: { trackStatus: "green" },
			events: [
				{ time: "00:05.00", state: { trackStatus: "yellow" } },
				{ time: "00:10.00", state: { trackStatus: "red" } },
			],
		});
		manager.startStepped(target);
		manager.seek(10_000);
		expect(target.state.trackStatus).toBe("red");

		manager.seek(2_000);
		expect(target.state.trackStatus).toBe("green");
		manager.stop();
	});

	test("duplicate event IDs at the same timestamp do not leak timers on stop", async () => {
		const timeline = new ReplayTimeline();
		let fired = 0;
		timeline.play([
			{ id: "dup", timeMs: 30, fire: () => fired++ },
			{ id: "dup", timeMs: 30, fire: () => fired++ },
		]);
		timeline.stop();
		await new Promise((r) => setTimeout(r, 60));
		expect(fired).toBe(0);
	});
});
