import { describe, expect, test } from "bun:test";

/**
 * useServerField is a React hook, and this project has no DOM test setup, so
 * the reducer-style logic it implements is modelled here directly. The two
 * behaviours that matter are the ones the old "sync once on mount" pattern got
 * wrong: a changing server value must be adopted, and a local edit must not be
 * stomped on every render.
 */
class Field<T> {
	private draft: { v: T } | null = null;
	private lastServer: T;

	constructor(private server: T) {
		this.lastServer = server;
	}

	/** Mirrors the effect that runs when the server value prop changes. */
	receive(server: T): void {
		this.server = server;
		if (!Object.is(this.lastServer, server)) {
			this.lastServer = server;
			this.draft = null;
		}
	}

	get value(): T {
		return this.draft ? this.draft.v : this.server;
	}
	get dirty(): boolean {
		return this.draft !== null && !Object.is(this.draft.v, this.server);
	}
	set(v: T): void {
		this.draft = { v };
	}
	commit(): void {
		this.draft = null;
	}
}

describe("useServerField", () => {
	test("shows the server value when untouched", () => {
		const f = new Field(5000);
		expect(f.value).toBe(5000);
		expect(f.dirty).toBe(false);
	});

	test("a local edit wins over re-renders with the same server value", () => {
		const f = new Field(5000);
		f.set(6000);
		f.receive(5000); // re-render, server unchanged
		f.receive(5000);
		expect(f.value).toBe(6000);
		expect(f.dirty).toBe(true);
	});

	test("adopts a changed server value, discarding a stale draft", () => {
		const f = new Field(5000);
		f.set(6000);
		// Another operator window (or a connector restart) moves the real value.
		f.receive(7000);
		expect(f.value).toBe(7000);
		expect(f.dirty).toBe(false);
	});

	test("commit returns to following the server", () => {
		const f = new Field("0.0.0.0");
		f.set("127.0.0.1");
		expect(f.value).toBe("127.0.0.1");
		f.commit();
		expect(f.value).toBe("0.0.0.0");
	});

	test("a later server value still lands after a commit", () => {
		// The regression the old pattern had: once initialised, nothing got
		// through again for the lifetime of the component.
		const f = new Field("latest");
		f.commit();
		f.receive("9999");
		expect(f.value).toBe("9999");
	});
});
