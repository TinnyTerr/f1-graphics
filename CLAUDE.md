# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development (hot reload via Bun HMR)
bun dev

# Production
bun start

# Type-check (ignore pre-existing errors in src/control.tsx and src/frontend.tsx)
bunx tsc --noEmit

# Lint / format
bunx biome check src/
bunx biome lint src/
bunx biome format --write src/

# Run all tests
bun test

# Run a single test file
bun test src/__tests__/animations.test.ts
```

Environment variables: `PORT` (default 3000), `LOG_LEVEL`, `LMU_WS_URL`, `LMU_ORIGIN`, `LMU_BASE`.

State persists across restarts in `.cache/state.json`.

## Architecture

### Server (`src/server/`)

Single Bun HTTP+WebSocket server (`src/index.ts` → `src/server/index.ts`). Serves two HTML pages: the broadcast overlay at `/` and the operator control panel at `/control`.

**Core classes:**
- `StateManager` (`src/server/state/StateManager.ts`) — holds the in-memory `AppState`, applies deep-merge patches, and fires `onChange` listeners. The sole source of truth.
- `ClientManager` (`src/server/ws/ClientManager.ts`) — tracks all connected WebSocket clients; broadcasts patches, events, and external status.
- `PersistenceManager` (`src/server/state/PersistenceManager.ts`) — debounce-writes state to `.cache/state.json` on every change.
- `ApiRouter` (`src/server/api/router.ts`) — REST API at `/api/*`, unauthenticated. Key endpoints: `GET/PATCH /api/state`, `POST /api/graphics/event`, replay lifecycle, external connector management. Bodies are validated with the zod schemas in `src/schemas/`; `GET /api/state/schema` and `GET /api/replay/schema` serve JSON Schema generated from them.

**Replay** (`src/server/replay/`):
- `ReplayRecorder` — listens to every `StateManager` patch and records a replay file: an `initialState` snapshot plus a stream of timed patch events (`src/schemas/replay.ts`). Consecutive patches within a merge window are coalesced; the live session clock is special-cased into compact `clockRemainingMs` events rather than raw timestamp spam.
- `ReplayTimeline` / `ReplayManager` — drive playback, seeking, and lifecycle (start/stop/load) for recorded sessions.

**WebSocket wire protocol** (`src/client/shared/types.ts`):
- Server → client: `{ type: "state" }` (full dump on connect), `{ type: "patch" }` (deep-partial diff), `{ type: "event" }` (fire-and-forget graphic event), `{ type: "external" }` (connector status, pushed every 1s when changed).
- Client → server: `{ type: "update" }` (deep-partial patch), `{ type: "action" }`.

**External data connectors** (`src/server/external/`):
- `LmuConnector` — WebSocket bridge to Le Mans Ultimate's internal REST/WS API.
- `OpenF1Connector` — polls the OpenF1 live timing API.
- `F1UdpConnector` / `UdpConnector` — UDP packet listeners for EA F1 and other games; registered via `udp-games.ts`.

There is also an LMU WebSocket proxy at `/lmu-ws` that bridges browser WebSocket connections directly to LMU's control panel WebSocket.

### Clients (`src/client/`)

Two completely separate React apps sharing `src/client/shared/` types and utilities:

**Overlay** (`src/client/overlay/`) — the 1920×1080 broadcast graphic, rendered transparent over video. Key components:
- `TimingTower` — driver standings with multiple display modes (`TowerMode`).
- `LowerThird` — driver info cards (simple, battle, sector, lap, history, podium).
- `PopoutStack` — event-driven popouts (fastest lap, overtake, pit stop, radio).
- `ChampionshipBug`, `LapCounter`, `TrackMap`, `NotificationBanner` — supporting overlays.
- `primitives.tsx` — shared visual building blocks (panel shells, borders, position chips) implementing the timing-tower design language; reused across most overlay components instead of duplicating inline styles.

**Control panel** (`src/client/control/`) — operator UI at `/control`, tabbed: SESSION, DRIVERS, CLASSES, GRAPHICS, TRACK MAP, REPLAY, EXTERNAL, LOG.
- `ui.tsx` — the shared control widgets (`Panel`, `Row`, `Label`, `Toggle`, `Segmented`, `NumberField`, `DriverChip`, `inp`, `btn`). Panels compose these rather than redefining their own `inp`/`btn` literals.
- CLASSES owns the *data* — the class list, the driver rating levels, and the two filters. GRAPHICS owns how the tower *renders* them (layout, scroll, driver ident, level badges). Don't put tower presentation controls back on the CLASSES tab.

Both apps connect via `useWebSocket` (auto-reconnecting, message-queuing hook) and apply incoming patches with a local `deepMerge`. The overlay additionally uses `useGraphicEvents` to manage a short-lived event queue for popouts (max 4 concurrent, auto-dismissed after per-kind lifetimes).

### Styling

All styling uses **inline React styles** — no CSS modules, no Tailwind utility classes in components (Tailwind is only loaded for potential future use). The overlay is fixed at 1920×1080 with absolute positioning. Animations use `framer-motion`; shared timing constants live in `src/client/shared/animations.ts` (SPRING, TIMING, SLIDE, TOWER_VARIANTS).

### Types

`src/client/shared/types.ts` is the canonical schema. It is imported by both the server and both React apps. The `AppState` interface is the entire application state; `GraphicEvent` types are fire-and-forget and never mutate state; `GraphicsFlags` inside `AppState` controls all broadcast-visible overlay state.

Two orthogonal ways of dividing the field: **classes** (`ClassState.list`, what the car is — LMP2, GT3) and **driver levels** (`ClassState.levels`, who may drive it — Bronze/Silver/Gold/Platinum). The same class is routinely split across several levels, so `graphics.tower.layout` offers `per_class` and `per_level` separately, and `classes.filter` / `classes.levelFilter` both apply in every layout.

Adding or removing an `AppState` field means bumping `APP_STATE_VERSION` and adding a step to `migrateFragment` — `migrateAppState` short-circuits on a version match, so without the bump a persisted state never gets the defaults pass and comes back missing the new field.

## Code style

- Biome is the linter/formatter (tabs, 4-space indent width for JS/TS, double quotes). `src/control.tsx` and `src/frontend.tsx` are excluded from Biome.
- `src/control.tsx` and `src/frontend.tsx` are also excluded from `tsconfig.json` — pre-existing type errors there should be ignored.
- No CSS modules. No Tailwind classes in components.
- Series branding (`F1`/`F2`/`F3`) flows through `AppState.graphics.series`; accent colours are in `SERIES_ACCENT` in `types.ts`.
