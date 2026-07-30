import type { AppState } from "../../client/shared/types";
import { log } from "../logger";
import { migrateAppState } from "./migrate";

export class PersistenceManager {
	private _timer: ReturnType<typeof setTimeout> | null = null;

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
			const state = migrateAppState(await file.json());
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
		if (this._timer) clearTimeout(this._timer);
		log.silly("PersistenceManager.scheduleWrite — debounced");
		this._timer = setTimeout(async () => {
			try {
				await Bun.write(this.filePath, JSON.stringify(state, null, 2));
				log.silly("PersistenceManager — state written to disk", {
					filePath: this.filePath,
				});
			} catch (err) {
				log.warn("PersistenceManager write failed", {
					err: String(err),
				});
			}
		}, 500);
	}
}
