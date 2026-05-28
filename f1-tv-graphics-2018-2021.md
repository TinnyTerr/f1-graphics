# F1 TV Broadcast Graphics Reference: 2018–2021

> **Scope:** This document covers the Liberty Media–era broadcast graphics package introduced at the start of the 2018 season and used through the 2021 season. All coordinate references assume a **1920 × 1080** broadcast frame. Dimensions and positions are approximate to the nearest pixel based on observed broadcast geometry. Hex colour values are reverse-engineered from broadcast stills; minor variation may exist between encodes.

---

## 1. Design Language & Typography

### 1.1 Typeface

F1 Graphics used the custom **Formula 1 typeface family**, developed alongside the wider Liberty Media rebrand. It has three weights:

| Variant | Usage |
|---|---|
| **F1 Display** | Large numerals, position numbers, lap counters |
| **F1 Wide** | Driver TLAs, team names, label text |
| **F1 Regular** | Body data, gap times, small annotations |

All three share a distinctive geometric, sans-serif structure with horizontal cut terminals, referencing the visual language of speed and aerodynamic edges. Letter-spacing is tight to negative on most graphic elements.

### 1.2 Colour Palette

| Role | Hex | Notes |
|---|---|---|
| F1 Red (primary accent) | `#E10600` | Used on borders, highlights, key text |
| Near-black background | `#0F0F0F` | Panel fills; fully opaque version |
| Semi-transparent panel fill | `rgba(15, 15, 15, 0.82)` | Timing tower, nameplates |
| White text | `#FFFFFF` | All standard data readout |
| Position gain green | `#00D84A` | Flash state on timing tower position cells |
| Position loss red | `#E10600` | Flash state (same as accent red) |
| Fastest lap purple | `#9B30FF` | Row tint and sector indicators |
| Pit lane yellow | `#FFC906` | Pit indicator text and row tint |
| Safety Car amber | `#FFB800` | SC/VSC banner background |
| DRS enabled green | `#00B140` | DRS notification banner |
| Soft tyre | `#E10600` | Compound dot, matches F1 red |
| Medium tyre | `#F5C900` | Compound dot |
| Hard tyre | `#EBEBEB` | Compound dot |
| Intermediate tyre | `#27AE60` | Compound dot |
| Wet tyre | `#2980B9` | Compound dot |

### 1.3 Panel Language

All persistent overlays use a **left-edge red vertical stripe**, approximately **3–4 px** wide, anchored flush to the outermost left or right edge of the panel. This stripe is fully opaque `#E10600` and is the most consistent single visual motif across all graphic elements. Panels have no visible border radius; all corners are sharp (0 px radius).

---

## 2. Timing Tower (Race)

### 2.1 Position & Dimensions

- **Anchor:** Top-left of screen
- **Left edge:** 20 px from frame left
- **Top edge:** 60 px from frame top (below the lap counter bar)
- **Width:** 270 px
- **Row height:** 28 px per driver
- **Total height (20 drivers):** 560 px, plus a 4 px gap between each row (totalling ~632 px)

The tower is always visible during the race session unless explicitly hidden by the director. It does not animate in/out during normal running; it is a persistent element.

### 2.2 Row Anatomy

Each driver row is composed of the following columns from left to right:

```
[ POS ][ TEAM COLOR + NUM ][ TLA ][ GAP/INTERVAL ][ TYRE ]
```

| Column | Width | Content | Font |
|---|---|---|---|
| Position | 28 px | Integer 1–20 | F1 Display, 14 px, bold, white |
| Team colour + number | 32 px | Driver racing number | F1 Wide, 11 px, white on team colour fill |
| TLA | 54 px | 3-letter abbreviation of drivers last name | F1 Wide, 13 px, white |
| Gap / Interval | 72 px | Time gap or "+1 LAP" | F1 Regular, 12 px, right-aligned, white |
| Tyre dot | 18 px | Coloured circle, 10 px diameter | — |

Row background: `rgba(15, 15, 15, 0.82)`. A 1 px horizontal separator line in `rgba(255, 255, 255, 0.08)` runs between each row.

The **red left-edge stripe** (3 px wide, full-height of the tower) sits immediately to the left of the position column, flush with the tower's outer left edge.

### 2.3 Position Column Behaviour

The position column cell is the most behaviourally active element in the tower.

| Event | Behaviour | Duration |
|---|---|---|
| Position gained | Cell fill flashes from `#0F0F0F` to `#00D84A`, holds for ~1.4 s, then transitions back over ~0.6 s | ~2 s total |
| Position lost | Cell fill flashes to `#E10600`, holds ~1.4 s, fades back ~0.6 s | ~2 s total |
| Pit lane entry | Cell fill shifts to `#FFC906`, text colour shifts to `#0F0F0F`; this state persists until the car exits pit lane | Duration of pit stop |
| Fastest lap set | Entire row fill shifts to `rgba(155, 48, 255, 0.30)`, position cell becomes fully `#9B30FF` | Until beaten |
| DNF / Retired | Entire row fill shifts to `rgba(56, 56, 56, 0.55)`, gap field replaced by "OUT" in white | Remainder of race |
| Car lapped | No dedicated colour change on the position cell; the gap field switches from time to `+1 LAP` or `+2 LAPS` etc. | — |

When a position change affects multiple drivers simultaneously (e.g., a pit stop cycle), all affected rows flash at exactly the same frame, not sequentially.

### 2.4 Gap / Interval Display

The gap column alternates between two modes on a cycle of when a driver triggers a timing point, this can range between **1-20 seconds**:

- **Gap to leader mode:** Shows time behind P1, formatted as `+0.000` for sub-minute gaps, or `+1:23.456` for larger gaps
- **Interval mode:** Shows gap to the car directly ahead, same format

When switching modes, the entire tower's gap column cross-fades over ~0.3 s. A small label in the header row (described below) indicates the active mode.

For the race leader (P1), the gap field displays the current lap time in race, or is blank in interval mode.

### 2.5 Tower Header Row

A thin header bar sits directly above row 1, 18 px tall, same 270 px width. Can optionally be shown alone.

- Background: `#E10600` fully opaque
- Left section: "LAP X / Y" in F1 Wide, 10 px, white, left-aligned with 6 px padding
- Right section: "INTERVAL" or "GAP" in F1 Wide, 9 px, white, right-aligned

### 2.6 Tyre Compound Column

The tyre dot is a filled circle, 10 px diameter, vertically centred in the row, 4 px from the right edge of the row. The fill colour matches the compound colour table in §1.2. There is no outline stroke on the dot.

When a driver boxes and mounts a different compound, the dot updates immediately as the car leaves pit lane (not while it is stationary in the pit box). There is no animation on the compound update — it is an instant swap.

### 2.7 Qualifying Mode Differences

In qualifying, the tower operates in a distinct mode:

- P1–P20 shown in Q1, P1–P15 in Q2, P1–P10 in Q3. (Include this as a variable as a number, such as with 22 drivers this year, knockout is P16 for Q1)
- The gap column shows the fastest driver's **best lap time**, formatted as `1:23.456`
- The header shows remaining session time in `MM:SS` format, replacing the lap counter.
- A secondary sub-header in the elimination zone (P16 in Q1, P11 in Q2) has a thin `#E10600` horizontal divider line, with "KNOCKOUT ZONE" on it, and the rows below it are dimmed to ~60% opacity
- Personal best times show in **green** (`#00D84A`) in the time field; an overall session best shows in **purple** (`#9B30FF`) when set, for 1.5s

---

## 3. Driver Nameplate

### 3.1 Position & Dimensions

- **Anchor:** Bottom-left of screen
- **Left edge:** 20 px from frame left
- **Bottom edge:** 60 px from frame bottom
- **Width:** 340 px
- **Height:** 68 px
- **Behavior:** When there are many displayed, they are shown side by side for a max of 3

### 3.2 Anatomy

```
┌───┬─────────────────────────────────────┐
│ # │ FIRSTNAME                           │
│   │ LASTNAME            TEAM NAME       │
└───┴─────────────────────────────────────┘
  ▲
  3px red stripe on left edge
```

| Zone | Content | Style |
|---|---|---|
| Number block | Driver racing number | F1 Display, 22 px, white; background is team primary colour, 60 × 68 px |
| First name | Given name in capitals | F1 Wide, 11 px, white, 70% opacity |
| Last name | Surname in capitals | F1 Display, 20 px, white, full opacity |
| Team name | Constructor name | F1 Wide, 10 px, `rgba(255,255,255,0.60)`, bottom-aligned in right portion |

The name block background is `rgba(15, 15, 15, 0.88)`. The number block fills its 60 px width entirely in the team's official primary colour (e.g., `#00D2BE` for Mercedes, `#DC0000` for Ferrari). This has a fade in animation

### 3.4 Fastest Lap State

When the currently-followed driver holds the fastest lap of the race, the **position block background** changes from white to `#9B30FF`. This reverts to team colour if another driver takes the fastest lap.

---

## 4. Track Status Banners

*Keep this the same as currently implemented.*

---

## 5. Top Bar / Session Information

### 5.1 Race Lap Counter

- **Position:** Top-centre, horizontally centred in the frame
- **Top edge:** 20 px from frame top
- **Width:** 200 px, **Height:** 38 px
- **Background:** `rgba(15, 15, 15, 0.88)`
- **Left stripe:** 3 px `#E10600`

**Content:**
- "LAP" label in F1 Wide, 9 px, `rgba(255,255,255,0.65)`, top-aligned
- Current lap number in F1 Display, 18 px, white
- "/ XX" (total laps) in F1 Regular, 13 px, `rgba(255,255,255,0.55)`, inline after the current lap

The current lap number increments at the moment the leader crosses the start/finish line. The increment is an instant numerical change with no animation.

## 6. Pop-Out Information Panels

Pop-out panels appear on the right side of the screen and are used for supplementary information not permanently displayed. They enter from the right edge.

**Standard entry animation:** Slides in from the right over ~0.35 s, ease-out. A 3 px red left-edge stripe is always present. Exit is a slide-right over ~0.25 s, ease-in.

**Standard panel properties:**
- **Anchor:** Right side, varying vertical position
- **Right edge:** Flush to 20 px from right frame edge
- **Width:** 320–380 px (content-dependent)
- **Background:** `rgba(15, 15, 15, 0.88)`

### 6.1 Driver Standings Pop-Out

This can be set to current, or can concatenate "AS IT STANDS", to show the current championship battle.

- **Vertical position:** Top-right, top edge at 60 px from frame top
- **Width:** 320 px
- **Header:** "DRIVERS' CHAMPIONSHIP" in F1 Wide, 10 px, white on `#E10600` banner, 26 px tall
- **Rows:** P1–P10 (or more), each 30 px tall

Each row contains:
- Position number: F1 Display, 13 px, white, 28 px wide cell
- Driver number in team colour block: 26 × 30 px
- Driver TLA: F1 Wide, 12 px, white
- Points total: F1 Regular, 12 px, right-aligned, white

The currently-leading driver's row is highlighted with a subtle `rgba(225, 6, 0, 0.25)` tint. A small delta label (e.g., "+12" or "-7") in green or red appears to the right of non-leaders' points to indicate change from last race.

### 6.2 Constructors' Standings Pop-Out

Identical structure to Driver Standings with these differences:
- **Header:** "CONSTRUCTORS' CHAMPIONSHIP"
- The driver number block is replaced by a team colour band (full 26 × 30 px)
- Team name instead of TLA
- No individual driver number shown

### 6.3 Fastest Lap Panel

- **Position:** Bottom-right, bottom edge at 90 px from frame bottom
- **Width:** 340 px, **Height:** 80 px
- **Background:** `#9B30FF` (not the standard dark panel)
- **Left stripe:** 3 px white (inverted on purple)

**Content layout:**
- Top-left: "FASTEST LAP" in F1 Wide, 10 px, white
- Centre-large: Lap time in F1 Display, 26 px, white (e.g., "1:28.347")
- Below time: Driver name in F1 Wide, 12 px, white and lap number "LAP 34" in F1 Regular, 11 px, `rgba(255,255,255,0.70)`
- Right: Driver number in team colour block, 40 × 80 px

**Entry:** Slides in from the right over 0.3 s. Holds for ~8 s then slides out. If beaten within that 8 s, the panel **immediately** transitions: the time field counts up numerically through random digits for ~0.4 s then snaps to the new time, while the driver name cross-fades.

### 6.4 Tyre Strategy Panel

Shows the expected or historical tyre stops for a driver.

- **Position:** Right side, mid-height (~300 px from top)
- **Width:** 320 px, **Height:** 90–110 px (depends on number of stints)
- **Header:** "TYRE STRATEGY – [DRIVER TLA]"

Content: A horizontal timeline showing stints as coloured bars. Each bar's width is proportional to the number of laps on that compound. The compound colour (§1.2) fills the bar. Lap numbers are marked at the transitions. Remaining projected stints are shown with a dashed/lighter fill.

### 6.5 Head-to-Head Gap Panel

When the director is focused on a battle between two drivers, this panel appears in the bottom-right:

- **Position:** Bottom-right, bottom edge at 90 px from frame bottom
- **Width:** 320 px, **Height:** 62 px

**Content:**
- Two driver TLAs with team colour number blocks, separated by a gap value in the centre
- The gap value is updated live in F1 Display, 20 px — when the gap is decreasing, it is rendered in `#00D84A`; when increasing, in `rgba(255,255,255,0.80)`; when within 1 second (DRS range), in `#E10600`
- A thin progress bar beneath spans the full panel width; it fills proportionally from left (ahead car) to right (behind car) based on the gap magnitude, capped at 3.0 s as "full width"

### 6.6 Weather / Track Conditions Panel

Appears typically at the start of sessions or on director request.

- **Position:** Right side, top at ~60 px from frame top
- **Width:** 300 px, **Height:** 120 px
- **Header:** "TRACK CONDITIONS" on `#E10600` banner

**Content rows (each 22 px tall):**
- Air temperature: thermometer icon, value in °C
- Track temperature: road surface icon, value in °C
- Humidity: droplet icon, percentage
- Wind speed: arrow icon, km/h and cardinal direction
- Weather: icon (sun, cloud, rain) and descriptor

All values are in F1 Regular, 12 px, white. Labels are in F1 Wide, 10 px, `rgba(255,255,255,0.65)`.

### 6.7 Past Winners Panel

Shown before a race starts or on editorial decision during the race build-up.

- **Position:** Right side, vertically centred
- **Width:** 340 px, **Height:** variable (~30 px per entry, typically last 5 years shown)
- **Header:** "PREVIOUS WINNERS – [CIRCUIT NAME]"

Each row:
- Year: F1 Display, 13 px, white, 50 px wide
- Driver name: F1 Wide, 12 px, white
- Team: F1 Regular, 11 px, `rgba(255,255,255,0.60)`
- Starting position: "P[N]" in F1 Regular, 11 px, right-aligned

The current race year row (if re-shown post-race) is highlighted in the `#E10600` tint.

### 6.8 Pit Stop Summary Panel

Shown after a notable pit stop or during pit window periods.

- **Position:** Bottom-right, bottom edge at 90 px from frame bottom
- **Width:** 340 px, **Height:** 72 px
- **Background:** Standard dark panel

**Content:**
- Top: Driver number block (team colour) + "PIT STOP" label in F1 Wide, 11 px, white
- Large centre: Stop time in F1 Display, 24 px, white (e.g., "2.4s")
- Sub-line: "STATIONARY TIME" in F1 Regular, 10 px, `rgba(255,255,255,0.60)` on left; tyre compound swap shown as two dots with an arrow (old compound → new compound) on the right

---

## 7. Starting Grid Graphic

### 7.1 Pre-Race Grid Display

Shown during the grid walk and formation lap broadcast segment. Occupies the right half of the screen (~900 px wide) to allow left-side camera feed.

- **Background:** Dark full-screen overlay `rgba(0,0,0,0.65)` behind the graphic
- **Panel width:** 860 px, **Position:** Right-anchored, 30 px from right edge
- **Height:** Fills ~900 px vertically, centred

### 7.2 Grid Row Anatomy

Rows are arranged in pairs (odd position on left column, even on right) mimicking the actual grid layout:

```
[P1  DRIVER A  TEAM]     [P2  DRIVER B  TEAM]
[P3  DRIVER C  TEAM]     [P4  DRIVER D  TEAM]
```

Each pair row is 38 px tall. Each individual cell:
- Position number: F1 Display, 15 px, white, 30 px wide
- Team colour driver number block: 34 × 38 px
- Driver name: F1 Wide, 13 px, white (last name only, surname capitalised)
- Team name: F1 Regular, 10 px, `rgba(255,255,255,0.55)`, below driver name

Pole position row (P1) is given a gold-tinted `rgba(255, 200, 0, 0.15)` background tint and a 3 px `#FFD700` left-edge stripe instead of the standard red.

### 7.3 Build-Up Animation

When the starting grid panel first appears:
1. The panel background and header slide in from the right over 0.4 s
2. Grid rows **stagger in from the right**, P1 first, each row delayed by 40 ms from the previous, creating a cascade effect down the grid
3. All rows are in their final position by ~1.2 s after the panel appears

---

## 8. Circuit Map / Track Status Graphic

### 8.1 Position & Form

- **Anchor:** Bottom-right of screen
- **Right edge:** 20 px from frame right
- **Bottom edge:** 110 px from frame bottom
- **Bounding box:** ~200 × 180 px (scales by circuit aspect ratio)

The map is a **simplified vector outline** of the circuit, rendered as a 2 px white stroke on transparent background. There is no fill inside the track outline.

### 8.2 Sector Coloring

The circuit outline is divided into the three official sectors. During a lap:
- Current sector being driven: white (default)
- Sector completed with a **personal best** time: green (`#00D84A`)
- Sector completed with the **overall best** time: purple (`#9B30FF`)
- Sector with specific flags (like a yellow flag) copy the colour for the tower header

These colour states update in real time as the lead driver (or the followed car) completes each sector.

### 8.3 Car Position Dots

In certain broadcast configurations, small dots representing car positions are shown on the track outline. Each dot is 6 px in diameter, coloured in the respective team's primary colour. Dots move fluidly along the track outline in real time (GPS-derived, not simulated).

---

## 9. Sector Time & Telemetry Overlays

### 9.1 Mini-Sector Indicators (Qualifying Specifically)

During a driver's flying lap in qualifying, a row of mini-sector indicators appears just above the driver nameplate (bottom-left area). These are small rectangular blocks, approximately 8 × 14 px each, arranged in a horizontal row of 20–24 blocks depending on the circuit.

- **Grey** (`#666666`): Not yet reached
- **Green** (`#00D84A`): Personal best for that mini-sector
- **Purple** (`#9B30FF`): Overall session best
- **Yellow** (`#FFC906`): Slower than personal best

These fill in left to right as the car passes each mini-sector boundary in real time, creating a live progress display.

### 9.2 Sector Time Comparison Banner

Appears briefly (~3 s) when a driver completes each of the three sectors during a timed lap. Positioned in the bottom-left, approximately 20 px left, 140 px from the bottom frame edge.

- **Width:** 220 px, **Height:** 30 px
- **Background:** Standard dark panel
- **Content:** "S1", "S2", or "S3" label + the time + a delta versus the sector leader
- **Delta colour:** Green if faster than previous best, red if slower, purple if best overall

---

## 10. Notifications Bar (Top of Screen)

### 10.1 Structure

Transient notifications appear at the top-centre of the screen.

- **Position:** Top-centre, top edge at 70 px from frame top (below lap counter)
- **Width:** 400–520 px (content-dependent)
- **Height:** 34 px
- **Background:** `rgba(15, 15, 15, 0.88)` with `#E10600` left stripe, 3 px

### 10.2 Common Notifications and Their Styling

| Notification | Text | Special Styling |
|---|---|---|
| Fastest lap beaten | "NEW FASTEST LAP – [TLA]" | Entire notification panel background turns `#9B30FF` |
| Safety car deployed | "Safety Car Deployed" | Standard dark panel |
| VSC deployed | "VSC Deployed" | Standard dark panel |
| Chequered flag | "CHEQUERED FLAG – [DRIVER TLA] WINS" | Gold `#FFD700` left stripe, stays on screen ~12 s |
| Penalty applied | "[DRIVER TLA] – X SECOND PENALTY" | Standard dark panel |
| Fastest pit stop | "FASTEST PIT STOP – [TEAM]" | Standard dark panel |
| Lap record | "NEW LAP RECORD" | Purple panel background `#9B30FF` |

Any message can be shown by race control to ensure that information is correctly conveyed to fans and teams, such as information like a race delay

### 10.3 Notification Animation

Identical to pop-out panels:
1. Drops down from above the frame over 0.25 s, ease-out
2. Holds for 5–8 s depending on significance
3. Rises back above the frame over 0.20 s, ease-in

Multiple notifications queue sequentially — they do not stack. If a higher-priority notification (e.g., chequered flag) is triggered while a lower-priority one is displayed, the current notification immediately exits upward (accelerated to 0.10 s) and the new one enters.

---

## 11. Replay Graphics

### 11.1 Replay Badge

When the broadcast switches to a replay, a full screen overlay is shown to hide the switch in cameras, then a badge appears in the **top-right** corner. It would be the sole tower header, replacing the lap counter with "REPLAY"

**Entry:** Fades in over 0.15 s. No slide animation — it is a simple opacity fade.

**Pulse behaviour:** The badge does not pulse or flash during replay; it is static. It exits via a 0.15 s fade-out before the full screen overlay, then live action resumes.

### 11.2 Replay Timestamp Label

Beneath the REPLAY badge (not always used, director-dependent):

- **Width:** 130 px, **Height:** 20 px
- **Background:** `rgba(15, 15, 15, 0.82)`
- **Text:** Lap number and elapsed time of the incident, e.g., "LAP 43 – 1:23:45", in F1 Regular, 10 px, white, centred

### 11.3 Onboard Camera Identifier

When showing a named driver's onboard camera (whether live or replay), a driver nameplate would be used

---

## 12. Race Finish & Post-Race Graphics

### 12.1 Chequered Flag Sequence

At the moment the leader crosses the line to take the chequered flag:

1. The timing tower transitions: the winner's row gets a `#FFD700` (gold) tint with the race time shown in the gap column instead of a delta
2. All other rows show their finishing gap to the winner

### 12.2 Top 3 Podium Panel

Appears ~30 seconds after the finish, on the right side:

- **Width:** 360 px, **Height:** 240 px
- **Header:** "RACE RESULT" on `#E10600` banner
- **P1 row (60 px tall):** Full-width, gold `rgba(255, 215, 0, 0.15)` tint
- **P2 row (48 px tall):** Silver `rgba(192, 192, 192, 0.12)` tint  
- **P3 row (44 px tall):** Bronze `rgba(205, 127, 50, 0.12)` tint
- Each row: position medal icon + driver number block + full driver name + team + finish time / gap

---

## 13. Sprint Race Differences (2021 Only)

Introduced partway through 2021, Sprint Qualifying (later called Sprint) used modified graphics:

- **Top bar header:** "SPRINT QUALIFYING" in place of "GRAND PRIX" session name
- **Fastest lap indicator:** Purple row tint is not awarded with a bonus point indicator in 2021 (this was not yet part of Sprint rules)
- All other graphics were identical to the standard race package

---

## 14. Notes on Year-to-Year Consistency

The 2018–2021 package was substantially stable. The following minor changes were observed:

| Season | Change |
|---|---|
| 2018 | Initial package launch; tyre compound dots used full-width circles |
| 2019 | Minor refinement to the gap/interval header label positioning; nameplate first/last name vertical spacing tightened |
| 2020 | No significant changes (abbreviated season due to COVID-19); the "70th Anniversary" and other special event rounds used unique race badges in the session name bar |
| 2021 | Sprint Qualifying badge introduced; minor brightness adjustment to the `#9B30FF` fastest-lap purple, perceived as slightly more vivid |

---

*Reference compiled from frame analysis of F1 World Feed broadcasts, 2018–2021 seasons.*
