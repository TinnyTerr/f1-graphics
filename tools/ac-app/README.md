# Assetto Corsa → f1-graphics bridge

An in-game [CSP](https://acstuff.club/patch/) Lua app that streams Assetto Corsa
session, leaderboard and timing data to the f1-graphics server, which renders it
on the broadcast overlay and can record it to a replay file.

It is the AC equivalent of the LMU connector: the in-game script collects data
each tick and POSTs a JSON snapshot to `POST /api/external/ac/ingest`, and the
server-side `AcConnector` transforms it into live overlay state.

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
   local SERVER_URL = "http://localhost:3000/api/external/ac/ingest"
   local API_KEY    = "f1graphics"   -- must match the server's API_KEY env var
   local SEND_INTERVAL = 0.33        -- seconds between snapshots (~3 Hz)
   ```

   Use the LAN IP of the machine running f1-graphics if AC runs on a different PC.
4. Launch AC, then enable the **F1 Graphics Bridge** app from the in-game apps
   sidebar. Its small window shows the live status (`streaming (N sent)`).

## What it sends

Each snapshot (`AcSnapshot`, see `src/server/external/ac-types.ts`) contains:

- **Session**: track name/ID, session type, lapped vs. timed, total/leader lap,
  time remaining, sim event time (for replay checkpoints), and flag colour.
- **Per car**: leaderboard position, number, driver/team name, best/last lap,
  lap count, spline position, gap to leader, pit state, tyre compound, connected.

## Server endpoints

The bridge is managed through the same external-connector API as LMU:

| Method | Path | Purpose |
| ------ | ---- | ------- |
| `POST` | `/api/external/ac/ingest` | Receive a telemetry snapshot (called by the app) |
| `GET`  | `/api/external/ac/status` | Connection + recording status |
| `PATCH`| `/api/external/ac/config` | `{ autoApply?, checkpointIntervalSec? }` |
| `POST` | `/api/external/ac/recording/start` | Begin capturing replay checkpoints |
| `POST` | `/api/external/ac/recording/stop` | Stop capturing |
| `GET`  | `/api/external/ac/recording/export` | Download a replay JSON file |

All requests require the `X-API-Key` header.

## Recording a replay file

1. `POST /api/external/ac/recording/start` while the session runs.
2. Drive / let the session play out — checkpoints are captured every
   `checkpointIntervalSec` seconds of sim time.
3. `POST /api/external/ac/recording/stop`.
4. `GET /api/external/ac/recording/export` downloads a file that validates
   against `src/replay.schema.json` and can be replayed via `POST /api/replay`.
