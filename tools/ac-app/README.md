# Assetto Corsa → f1-graphics bridge

An in-game [CSP](https://acstuff.club/patch/) Lua app that streams Assetto Corsa
session, leaderboard and timing data to the f1-graphics server, which renders it
on the broadcast overlay and can record it to a replay file.

It is the AC equivalent of the LMU connector: the in-game script collects data
each tick and streams a JSON snapshot over a **WebSocket** (`ws://…/ac-ws`), and
the server-side `AcConnector` transforms it into live overlay state.

The WebSocket transport avoids CSP's two-concurrent-request HTTP limit (which
made per-frame POSTing unreliable). The **server owns driver identity** — each
AC car index is assigned a stable, unique driver code, so colliding surnames on
the grid never duplicate rows or thrash the overlay. Live applies are throttled
(`applyMinIntervalMs`, default 200 ms) so a high snapshot rate can't flood
clients. A matching **AC** tab in the control panel’s EXTERNAL section shows
status and drives recording.

## Files

- `f1graphics/manifest.ini` — CSP app manifest.
- `f1graphics/f1graphics.lua` — the app: reads telemetry and POSTs snapshots.

## Install

1. Install Assetto Corsa with [Content Manager](https://assettocorsa.club/content-manager.html)
   and a recent build of **Custom Shaders Patch** (the Lua API ships with CSP).
2. Copy the `f1graphics/` folder into your AC install at:

   ```
   assettocorsa/apps/lua/f1graphics/
   ```

3. Open `f1graphics/f1graphics.lua` and set the connection constants at the top:

   ```lua
   local SERVER_WS = "ws://localhost:3000/ac-ws"
   local SEND_INTERVAL = 0.33        -- seconds between snapshots (~3 Hz)
   ```

   Use the LAN IP of the machine running f1-graphics if AC runs on a different
   PC. The WebSocket reconnects automatically if the server restarts.
4. Launch AC, then enable the **F1 Graphics Bridge** app from the in-game apps
   sidebar. Its small window shows the live status (`streaming (N sent)`).

## What it sends

Each snapshot (`AcSnapshot`, see `src/server/external/ac-types.ts`) contains:

- **Session**: track name/ID, session type, lapped vs. timed, total/leader lap,
  time remaining, sim event time (for replay checkpoints), and flag colour.
- **Per car**: leaderboard position, number, driver/team name, best/last lap,
  lap count, spline position, gap to leader, pit state, tyre compound, connected.

## Server endpoints

The app streams over the WebSocket; everything else is managed through the same
external-connector REST API as LMU (and via the **AC** control-panel tab):

| Method | Path | Purpose |
| ------ | ---- | ------- |
| WS     | `/ac-ws` | Telemetry snapshot stream (opened by the in-game app) |
| `POST` | `/api/external/ac/ingest` | One-off snapshot ingest (HTTP fallback / testing) |
| `GET`  | `/api/external/ac/status` | Connection + recording status |
| `PATCH`| `/api/external/ac/config` | `{ autoApply?, checkpointIntervalSec?, applyMinIntervalMs? }` |
| `POST` | `/api/external/ac/recording/start` | Begin capturing replay checkpoints |
| `POST` | `/api/external/ac/recording/stop` | Stop capturing |
| `GET`  | `/api/external/ac/recording/export` | Download a replay JSON file |

The REST endpoints require the `X-API-Key` header. The `/ac-ws` WebSocket does
not (it carries no mutating control commands, only telemetry).

## Recording a replay file

1. `POST /api/external/ac/recording/start` while the session runs.
2. Drive / let the session play out — checkpoints are captured every
   `checkpointIntervalSec` seconds of sim time.
3. `POST /api/external/ac/recording/stop`.
4. `GET /api/external/ac/recording/export` downloads a file that validates
   against `src/replay.schema.json` and can be replayed via `POST /api/replay`.
