import { describe, expect, test } from "bun:test";
import { createDefaultState } from "../client/shared/defaultState";
import { DELETE, replace } from "../client/shared/patch";
import { StateClock } from "../server/state/StateClock";
import { StateManager } from "../server/state/StateManager";

describe("StateClock", () => {
	test("coalesces bursts of patches into a single latest-state commit on flush", () => {
		const sm = new StateManager(createDefaultState());
		const clock = new StateClock(sm, { hz: 20 });
		sm.attachClock(clock);
		clock.start();

		const changes: unknown[] = [];
		sm.onChange((c) => changes.push(c));

		for (let i = 1; i <= 50; i++) {
			sm.patch({ session: { lap: i } });
		}

		// Buffered, not yet committed
		expect(changes).toHaveLength(0);
		expect(sm.state.session.lap).toBeNull();
		expect(clock.stats.pending).toBe(true);
		expect(clock.stats.ingestedPatches).toBe(50);

		const flushed = clock.flush();
		expect(flushed).toBe(true);
		expect(changes).toHaveLength(1);
		expect(sm.state.session.lap).toBe(50);
		expect(clock.stats.flushedPatches).toBe(1);
		expect(clock.stats.coalescedPatches).toBe(49);
		expect(clock.stats.pending).toBe(false);

		clock.stop();
	});

	test("idle flush is a no-op and does not notify listeners", () => {
		const sm = new StateManager(createDefaultState());
		const clock = new StateClock(sm, { hz: 20 });
		sm.attachClock(clock);
		clock.start();

		let count = 0;
		sm.onChange(() => count++);

		expect(clock.flush()).toBe(false);
		expect(count).toBe(0);
		clock.stop();
	});

	test("preserves DELETE and replace() markers across coalesced patches", () => {
		const initial = createDefaultState();
		initial.pitLane = {
			VER: {
				driverCode: "VER",
				entryTime: 1000,
				exitTime: null,
				stopTime: null,
				tyreChange: "soft",
				tyreIsNew: true,
			},
		};
		initial.trackMap.driverPositions = { VER: 0.1, HAM: 0.2 };

		const sm = new StateManager(initial);
		const clock = new StateClock(sm, { hz: 20 });
		sm.attachClock(clock);
		clock.start();

		sm.patch({
			pitLane: {
				VER: DELETE,
				NOR: {
					driverCode: "NOR",
					entryTime: 2000,
					exitTime: null,
					stopTime: null,
					tyreChange: "medium",
					tyreIsNew: true,
				},
			},
		});
		sm.patch({
			trackMap: {
				driverPositions: replace({ VER: 0.5 }),
			},
		});

		clock.flush();

		expect("VER" in sm.state.pitLane).toBe(false);
		expect("NOR" in sm.state.pitLane).toBe(true);
		expect(sm.state.trackMap.driverPositions).toEqual({ VER: 0.5 });

		clock.stop();
	});

	test("consumeReplace supersedes prior patches and folds subsequent patches", () => {
		const sm = new StateManager(createDefaultState());
		const clock = new StateClock(sm, { hz: 20 });
		sm.attachClock(clock);
		clock.start();

		const kinds: string[] = [];
		sm.onChange((c) => kinds.push(c.kind));

		sm.patch({ session: { name: "OLD" } });
		const next = createDefaultState();
		next.session.name = "REPLACED";
		sm.replace(next);
		sm.patch({ trackStatus: "safety_car" });

		clock.flush();

		expect(kinds).toEqual(["replace"]);
		expect(sm.state.session.name).toBe("REPLACED");
		expect(sm.state.trackStatus).toBe("safety_car");

		clock.stop();
	});

	test("fixed clock interval commits automatically on tick", async () => {
		const sm = new StateManager(createDefaultState());
		const clock = new StateClock(sm, { hz: 60 });
		sm.attachClock(clock);
		clock.start();

		sm.patch({ session: { name: "TICKED" } });
		await Bun.sleep(45);

		expect(sm.state.session.name).toBe("TICKED");
		expect(clock.stats.ticks).toBeGreaterThanOrEqual(1);

		clock.stop();
	});

	test("setHz(0) flushes immediately and switches to bypass mode", () => {
		const sm = new StateManager(createDefaultState());
		const clock = new StateClock(sm, { hz: 20 });
		sm.attachClock(clock);
		clock.start();

		sm.patch({ session: { lap: 7 } });
		expect(sm.state.session.lap).toBeNull();

		clock.setHz(0);
		expect(sm.state.session.lap).toBe(7);

		sm.patch({ session: { lap: 8 } });
		expect(sm.state.session.lap).toBe(8);

		clock.stop();
	});
});
