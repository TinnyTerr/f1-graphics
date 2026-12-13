# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development (hot reload via Bun HMR)
bun dev

# Production
bun start

# Type-check (clean — control.tsx/frontend.tsx are excluded from tsconfig)
bunx tsc --noEmit

# Lint / format
bunx biome check src/
bunx biome lint src/
bunx biome format --write src/

# Run all tests (184 tests across 14 files)
bun test

# Run a single test file
bun test src/__tests__/animations.test.ts

# Offline alpha-channel video render of a replay (needs ffmpeg + chromium)
bunx playwright install chromium      # once
bun scripts/render-video.ts --replay foo.f1r --format prores
```

`bun run typecheck` and `bun run lint` wrap `tsc --noEmit` and `biome check src/ scripts/`. There is no build step; Bun serves and bundles the HTML entry points directly.

Environment variables: `PORT` (default 3000), `TICK_HZ` (default 20 — server state clock rate in Hz; `0` disables batching), `LOG_LEVEL` (tslog numeric level or name like `warn`/`info`; defaults 0 in dev, 3 in production), `LOG_FORMAT` (`json` for structured logs, otherwise pretty), `LMU_WS_URL`, `LMU_ORIGIN`, `LMU_BASE`.

State persists across restarts in `.cache/state.json`. Replay files (`*.f1r`, `*.replay.json`) are gitignored.

### Known pre-existing issues

- `bunx biome check src/` reports ~20 `noNonNullAssertion` / formatting complaints, all confined to `src/__tests__/f1Udp.test.ts`, `migrateReplay.test.ts` and `acConnector.test.ts`. Not regressions; don't feel obliged to fix them while doing unrelated work.
- `src/control.tsx` (4.1k lines) and `src/frontend.tsx` (2.6k lines) are the **pre-refactor monoliths**. Nothing imports them — the real entry points are `src/index.html` → `src/client/overlay/App.tsx` and `src/control.html` → `src/client/control/App.tsx`. They are excluded from both `tsconfig.json` and Biome. Never edit them; never mine them for "current" behaviour.

## Repository layout

```
src/           server, both React apps, shared types, zod schemas, tests
scripts/       render-video.ts — offline transparent-video renderer
tools/ac-app/  Assetto Corsa CSP Lua app that streams telemetry to /ac-ws
```

## Architecture

### Server (`src/server/`)

Single Bun HTTP+WebSocket server (`src/index.ts` → `src/server/index.ts`). Serves two HTML pages: the broadcast overlay at `/` and the operator control panel at `/control`.

WebSocket routes, distinguished by a `WsTag` burned into `ws.data`:
- `/ws` — the main overlay/control-panel socket.
- `/ac-ws` — telemetry stream opened by the in-game Assetto Corsa app.
- `/lmu-ws` — proxy bridging a browser socket straight to Le Mans Ultimate's control-panel WebSocket.

**Core classes:**
- `StateManager` (`src/server/state/StateManager.ts`) — holds the in-memory `AppState`, applies deep-merge patches, and fires `onChange` listeners. The sole source of truth.
- `StateClock` (`src/server/state/StateClock.ts`) — fixed clock-cycle state processor (`TICK_HZ`, default 20 Hz). Buffers incoming patches (`consumePatch` / `consumeReplace`) using `composePatch` and commits + broadcasts once per clock tick (`flush()`), or synchronously on REST / stepped replay calls. Configurable at runtime via `GET|PATCH /api/clock`.
- `ClientManager` (`src/server/ws/ClientManager.ts`) — tracks all connected WebSocket clients; broadcasts patches, events, and external status.
- `PersistenceManager` (`src/server/state/PersistenceManager.ts`) — debounce-writes state to `.cache/state.json` on every change.
- `ApiRouter` (`src/server/api/router.ts`) — REST API at `/api/*`, unauthenticated. Bodies are validated with the zod schemas in `src/schemas/`.
- `log` (`src/server/logger.ts`) — tslog instance shared by the whole server.
- `INITIAL_STATE` (`src/server/state/initialState.ts`) — `createDefaultState()` plus a demo grid, used only when nothing is restored from disk.

**REST surface** (all under `/api`, all unauthenticated):
- State: `GET /health`, `GET|PATCH /state`, `POST /state/reset`, `GET /state/schema`, `GET /export`, `GET|PATCH /clock`.
- Drivers: `GET /drivers`, `PATCH /drivers/:code`, `POST /drivers/swap`.
- Graphics: `POST /graphics/event`.
- Replay: `GET /replay/schema`, `POST /replay` (accepts `.f1r` binary or legacy JSON), `GET /replay/export`, `start`, `start-stepped`, `advance`, `stop`, `speed`, `seek`, `status`, `timing-reference`, and `recording/{start,stop,export}` (exports compressed `.f1r` binary by default).
- Connectors: `/external/lmu/*`, `/external/ac/*`, `/external/openf1/*`, `/external/udp/games` and `/external/udp/:gameId/{status,start,stop,config}`. Plus LMU passthroughs at `/lmu/{overlay-state,vehicles,standings,session}`.

`start-stepped` + `advance` exist for the offline renderer: they step a replay deterministically instead of on a wall clock, so frames can be captured one at a time.

**Replay** (`src/server/replay/` & `src/client/shared/replayCodec.ts`, `replayBuilder.ts`):
- `replayCodec.ts` — compressed binary `.f1r` container (`"F1RP"` magic, string-table encoding, `DELETE`/`replace()` markers, `deflate-raw` compression, CRC32 verification) used by both Bun and browser. Legacy `.replay.json` files auto-decode on upload.
- `ReplayRecorder` — listens to every `StateManager` commit and records an `initialState` snapshot plus a stream of timed patch events (`src/schemas/replay.ts`). Consecutive patches within a merge window are coalesced; the live session clock is special-cased into compact `clockRemainingMs` events.
- `ReplayTimeline` / `ReplayManager` — drive playback, seeking, `graphicEvent` emission, and lifecycle (start/stop/load) for recorded or manually built sessions.
- `replayBuilder.ts` + `ReplayBuilder.tsx` — manual replay authoring engine and UI inside the Control Panel's REPLAY tab (grid editor, visual timeline, keyframe composer, presets, live-state seeding, `.f1r` export/import).
- `migrateReplay.ts` — forward-migrates older replay files on load, reusing the `AppState` migration for the embedded state fragments.
- `PositionLapTimer.ts` — derives lap/sector timing from position samples for sources that don't supply it.

**WebSocket wire protocol** (`src/client/shared/types.ts`):
- Server → client: `{ type: "state" }` (full dump on connect), `{ type: "patch" }` (deep-partial diff), `{ type: "event" }` (fire-and-forget graphic event), `{ type: "external" }` (connector status, pushed every 1s when changed).
- Client → server: `{ type: "update" }` (deep-partial patch), `{ type: "action" }`.

**External data connectors** (`src/server/external/`):
- `LmuConnector` — WebSocket bridge to Le Mans Ultimate's internal REST/WS API (`lmu-transform.ts`, `lmu-types.ts`).
- `AcConnector` — Assetto Corsa, fed by the in-game CSP Lua app in `tools/ac-app/` over `/ac-ws`. **The server owns driver identity**: each AC car index is assigned a stable unique driver code, so colliding surnames never duplicate tower rows. Applies are throttled by `applyMinIntervalMs` (default 200 ms).
- `OpenF1Connector` — polls the OpenF1 live timing API. The control panel's OpenF1 tab can additionally subscribe to OpenF1's MQTT feed directly from the browser (`mqtt` dependency).
- `F1UdpConnector` / `UdpConnector` — UDP packet listeners; `f1-udp-spec.ts` decodes the EA F1 24/25/26 packet formats.

Games are registered in `udp-games.ts`. Adding an entry to `UDP_GAMES` automatically produces a control-panel sub-tab, `/api/external/udp/:id/*` routes, and live status over the main WebSocket. Entries without a `create` function get the base template connector, which counts packets but doesn't parse them.

### Schemas (`src/schemas/`)

The hand-written TypeScript interfaces stay canonical; the zod schemas mirror them for runtime validation and JSON Schema generation.

- `state.ts` / `replay.ts` — the mirrors. Served as JSON Schema from `GET /api/state/schema` and `GET /api/replay/schema`.
- `assert.ts` — `Assert<Exact<A, B>>` drift guards. Adding a field to an interface without updating its zod schema (or vice versa) is a **compile error**, not a silently wrong schema.
- `deepPartial.ts` — recursive deep-partial for zod 4 (which dropped `.deepPartial()`). Deliberately produces *loose* objects so unknown legacy keys survive for the migrations to read, and deep-partials array elements too.
- `issues.ts` — `formatIssues()` turns a `ZodError` into human-readable lines for logs, 400 bodies and the operator's replay-upload status.

### Clients (`src/client/`)

Two completely separate React apps sharing `src/client/shared/`.

**Overlay** (`src/client/overlay/`) — the 1920×1080 broadcast graphic, rendered transparent over video. Renders nothing at all until the socket is connected *and* at least one driver exists. Key components:
- `TimingTower` — driver standings with multiple display modes (`TowerMode`). Sub-parts: `Row`, `SessionHeader`, `PenaltyBadge`, `MiniSectorBars`, `FightGroup` (expanded battle group), `OnboardPiP` (480×270 onboard panel extending from the tower).
- `LowerThird` — driver info cards; `LowerThirdConfig.type` selects between simple, battle, sector, lap, history and podium, and `parts.tsx` holds the shared slab furniture. `BattleForCard` ("BATTLE FOR nTH") is written but not yet wired into the union or the control panel.
- `PopoutStack` — event-driven popouts (fastest lap, overtake, pit in/out, radio).
- `ChampionshipBug`, `LapCounter`, `TrackMap`, `NotificationBanner` — supporting overlays.
- `Replay/ReplayBanner.tsx` — exports `ReplayBug`, `ReplayTransitionCard`, `LivePiP` and the `useReplayPhase` hook that sequences them.
- `primitives.tsx` — shared visual building blocks (`Panel`, `AccentStrip`, `HeaderBar`, `HeaderLabel`, `ColourPill`, `TeamBadge`, `PositionChip`) implementing the timing-tower design language; reused across most overlay components instead of duplicating inline styles.

**Control panel** (`src/client/control/`) — operator UI at `/control`. Tabs are grouped in `NAV_GROUPS`: RACE (SESSION, DRIVERS, CLASSES), BROADCAST (GRAPHICS, TRACK MAP, REPLAY), SOURCES (EXTERNAL, LOG). A quick-action bar exposes the most common controls without switching tabs. EXTERNAL has its own sub-tabs: LMU, AC, OpenF1, and one per registered UDP game.
- `ui.tsx` — the shared control widgets (`Panel`, `Row`, `Label`, `Hint`, `Toggle`, `Segmented`, `NumberField`, `DriverChip`, `inp`, `btn`, `btnSmall`, `FONT`). Panels compose these rather than redefining their own `inp`/`btn` literals.
- `useServerField.ts` — for inputs whose authoritative value lives on the server. Local edits win until committed or reset, but any *change* to the server value adopts it. Use this instead of seeding `useState` from a prop, which silently lies whenever a second operator window, connector restart or reload changes the value.
- CLASSES owns the *data* — the class list, the driver rating levels, and the two filters. GRAPHICS owns how the tower *renders* them (layout, scroll, driver ident, level badges). Don't put tower presentation controls back on the CLASSES tab.

Both apps connect via `useWebSocket` and buffer incoming patches in `useClockedState` (`src/client/shared/useClockedState.ts`) so React commits on a fixed clock cycle (`?hz=0` switches to `requestAnimationFrame` for the offline renderer). The overlay additionally uses `useGraphicEvents` to manage a short-lived event queue for popouts (max 4 concurrent; per-kind lifetimes in `LIFETIMES`, 6s default).
Broadcast visual style is selected via `graphics.theme` (`"f1-2021"` default, or `"apex"`). Each theme lives in its own directory under `src/client/overlay/themes/<id>/index.tsx` exporting a full 1920×1080 canvas overlay component (`OverlayProps`), registered in `src/client/overlay/themes/index.ts`.

### Shared (`src/client/shared/`)

- `types.ts` — canonical schema (see below).
- `patch.ts` — **the single source of truth for how patches merge**, used by the server, both apps and the recorder. Beyond plain deep merge it defines two JSON-safe markers, so they behave identically over the wire and inside replay files:
  - `DELETE` — assign to a field to remove the key entirely. Without it, keyed records (`pitLane`, track-map positions) could only ever grow, leaving ghost pit entries and phantom dots.
  - `replace(value)` — substitute a subtree wholesale instead of merging into it. Use for records rebuilt from scratch each tick, where an absent key is meaningful.
- `clock.ts` — session-clock maths (`clockRemainingMs`, `normaliseClockEpoch`) shared by overlay, control panel and replay so every surface agrees on the countdown. Handles sources that hand over a *seconds* rather than milliseconds epoch.
- `defaultState.ts` — `createDefaultState()`, the canonical empty `AppState`. Both apps and the server derive from it; don't reintroduce per-app fallback literals.
- `colours.ts` — design tokens (see Styling).
- `animations.ts` — SPRING, TIMING, SLIDE, TOWER_VARIANTS.

### Styling

All styling uses **inline React styles** — no CSS modules, no Tailwind utility classes in components (Tailwind is only loaded for potential future use). The overlay is fixed at 1920×1080 with absolute positioning. Animations use `framer-motion`.

Two deliberate surface treatments, both defined in `src/client/shared/colours.ts`:
- **Translucent** (`SURFACE_DEEP`, `SURFACE_PANEL`, `SURFACE_RAISED`, `BORDER_DIM/MID`) — the timing tower and most overlays. The alpha is intentional and survives into the offline renderer's transparent output.
- **Opaque teal slab** (`SLAB_HEADER` black tab over `SLAB_BODY` `#0C5057`) — the lower thirds only. They sit over whatever the world feed cuts to at any brightness, so the driver identity must stay legible.

Take colours from these tokens rather than hardcoding hexes in components.

### Types

`src/client/shared/types.ts` is the canonical schema. It is imported by both the server and both React apps. The `AppState` interface is the entire application state; `GraphicEvent` types are fire-and-forget and never mutate state; `GraphicsFlags` inside `AppState` controls all broadcast-visible overlay state, with each overlay owning a named sub-object rather than a prefixed slice of one flat bag.

Two orthogonal ways of dividing the field: **classes** (`ClassState.list`, what the car is — LMP2, GT3) and **driver levels** (`ClassState.levels`, who may drive it — Bronze/Silver/Gold/Platinum). The same class is routinely split across several levels, so `graphics.tower.layout` offers `per_class` and `per_level` separately, and `classes.filter` / `classes.levelFilter` both apply in every layout.

`graphics.replayBug` (the on-air REPLAY graphic) and `state.replay` (the playback engine) are deliberately separate. They were one flag until v2, which meant playing back a recording blanked the tower, lower third, race control, popouts and track map for its entire duration. Overlay suppression follows `replayBug`, never the engine.

Adding or removing an `AppState` field means bumping `APP_STATE_VERSION` (currently 6) and adding a step to `migrateFragment` in `src/server/state/migrate.ts` — `migrateAppState` short-circuits on a version match, so without the bump a persisted state never gets the defaults pass and comes back missing the new field. Migrations must tolerate deep-partial fragments: replay files embed `AppState` slices where most keys are absent, and the same code runs over both.

### Tests (`src/__tests__/`)

`bun test`, no test runner config. Coverage is concentrated on the logic that is painful to verify by eye: `migrate` / `migrateReplay` (state and replay forward-migration), `patch` (merge, `DELETE`, `replace`), `schemas` (zod ↔ interface agreement), `replayClock` / `positionLapTimer`, `f1Udp` and `acConnector` (packet/snapshot transforms), `timingTower` and `towerFit` (row sizing, clock/value font shrinking, penalty abbreviation), `colours`, `animations`, `useServerField`.

## Code style

- Biome is the linter/formatter (tabs, 4-space indent width for JS/TS, double quotes, auto-organised imports). `.claude/**`, `src/control.tsx` and `src/frontend.tsx` are excluded.
- TypeScript is `strict` with `noUncheckedIndexedAccess` and `noImplicitOverride`. `@/*` maps to `./src/*`.
- No CSS modules. No Tailwind classes in components.
- Series branding (`F1`/`F2`/`F3`) flows through `AppState.graphics.series`; accent colours are in `SERIES_ACCENT` in `types.ts`.
