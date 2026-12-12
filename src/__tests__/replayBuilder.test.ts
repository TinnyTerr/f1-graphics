import { describe, expect, test } from "bun:test";
import { createDefaultState } from "../client/shared/defaultState";
import {
	compileBuilderDraft,
	createPresetDraft,
	importReplayToDraft,
} from "../client/shared/replayBuilder";
import {
	decodeReplayBinary,
	encodeReplayBinary,
} from "../client/shared/replayCodec";
import type { GraphicEvent } from "../client/shared/types";
import { ReplayFileSchema } from "../schemas/replay";
import { ReplayManager } from "../server/replay/ReplayManager";
import { StateManager } from "../server/state/StateManager";

describe("replayBuilder", () => {
	test("both presets compile to valid ReplayFileSchema", () => {
		for (const preset of ["f1-battle", "sc-restart"] as const) {
			const draft = createPresetDraft(preset);
			const compiled = compileBuilderDraft(draft);
			const parsed = ReplayFileSchema.safeParse(compiled);
			expect(parsed.success).toBe(true);
			expect(compiled.events?.length ?? 0).toBeGreaterThan(0);
		}
	});

	test("overtake action reorders drivers, updates positionChange, and emits graphicEvent", () => {
		const draft = createPresetDraft("f1-battle");
		const compiled = compileBuilderDraft(draft);

		const sm = new StateManager(createDefaultState());
		const rm = new ReplayManager();
		const issues = rm.store(compiled);
		expect(issues).toEqual([]);

		const firedEvents: GraphicEvent[] = [];
		rm.startStepped(sm, (ev) => firedEvents.push(ev));

		// Before overtake (t = 5000ms): VER is P1, HAM is P2
		rm.advanceTo(5000);
		const p1Before = sm.state.drivers.find((d) => d.position === 1);
		expect(p1Before?.code).toBe("VER");

		// After overtake (t = 7500ms): HAM overtakes VER → HAM P1 (+1), VER P2 (-1)
		rm.advanceTo(7500);
		const ham = sm.state.drivers.find((d) => d.code === "HAM");
		const ver = sm.state.drivers.find((d) => d.code === "VER");
		expect(ham?.position).toBe(1);
		expect(ham?.positionChange).toBe(1);
		expect(ver?.position).toBe(2);
		expect(ver?.positionChange).toBe(-1);
		expect(firedEvents.some((e) => e.kind === "overtake")).toBe(true);

		// After fastest lap (t = 11000ms): HAM has isFastestLap and fastest_lap graphicEvent fires
		rm.advanceTo(11000);
		const hamFl = sm.state.drivers.find((d) => d.code === "HAM");
		expect(hamFl?.isFastestLap).toBe(true);
		expect(firedEvents.some((e) => e.kind === "fastest_lap")).toBe(true);
	});

	test("end-to-end: compile → encode .f1r → decode .f1r → importReplayToDraft round-trip", async () => {
		const original = createPresetDraft("sc-restart");
		const compiled = compileBuilderDraft(original);
		const binary = await encodeReplayBinary(compiled);
		const decoded = await decodeReplayBinary(binary);
		const reimported = importReplayToDraft(decoded);

		expect(reimported.sessionName).toBe(original.sessionName);
		expect(reimported.drivers.length).toBe(original.drivers.length);
		expect(reimported.actions.length).toBe(compiled.events?.length ?? 0);
		expect(
			reimported.actions.some(
				(a) => a.kind === "flag" && a.flag === "safety_car",
			),
		).toBe(true);
	});
});
