import { mkdir, rename } from "node:fs/promises";
import { dirname } from "node:path";
import type { AppState } from "../../client/shared/types";
import { log } from "../logger";
import { migrateAppState } from "./migrate";

export class PersistenceManager {
	private _timer: ReturnType<typeof setTimeout> | null = null;
	private _writing = false;
	private _pending: AppState | null = null;

	constructor(private readonly filePath: string) {
		log.debug("PersistenceManager initialised", { filePath });
	}

	async load(): Promise<AppState | null> {
		try {
			const file = Bun.file(this.filePath);
			if (!(await file.exists())) {
				log.debug("PersistenceManager.load — no cache file found", {
					filePath: this.filePath,
				});
				return null;
			}
			// Migrated forward on every load, so a cache written by an older
			// build still starts cleanly instead of half-populating the state.
			const migrated = migrateAppState(await file.json());
			// Reset transient replay engine flags on startup — no replay or
			// recording survives a server restart.
			const state: AppState = {
				...migrated,
				replay: {
					...migrated.replay,
					playing: false,
					loaded: false,
					recording: false,
					recordedEvents: 0,
				},
			};
			log.debug("PersistenceManager.load — state loaded from disk", {
				filePath: this.filePath,
				session: state.session?.name,
				drivers: state.drivers?.length,
				schemaVersion: state.schemaVersion,
			});
			return state;
		} catch (err) {
			log.warn("PersistenceManager.load failed", { err: String(err) });
			return null;
		}
	}

	scheduleWrite(state: AppState): void {
		this._pending = state;
		if (this._timer) clearTimeout(this._timer);
		log.silly("PersistenceManager.scheduleWrite — debounced");
		this._timer = setTimeout(() => {
			this._timer = null;
			void this._flush();
		}, 500);
	}

	private async _flush(): Promise<void> {
		if (this._writing || !this._pending) return;
		this._writing = true;
		try {
			while (this._pending) {
				const snapshot = this._pending;
				this._pending = null;
				const tmpPath = `${this.filePath}.tmp`;
				await mkdir(dirname(this.filePath), { recursive: true });
				await Bun.write(tmpPath, JSON.stringify(snapshot, null, 2));
				await rename(tmpPath, this.filePath);
				log.silly("PersistenceManager — state written to disk", {
					filePath: this.filePath,
				});
			}
		} catch (err) {
			log.warn("PersistenceManager write failed", {
				err: String(err),
			});
		} finally {
			this._writing = false;
			if (this._pending) void this._flush();
		}
	}
}
