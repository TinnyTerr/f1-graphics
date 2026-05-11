# F1-Style Race Graphics — Project Specification
## Overview

A real-time broadcast overlay system rendering live race data as on-screen graphics. All elements are non-interactive overlays composited over a video feed at **1920×1080px** (16:9). The coordinate system originates at the top-left corner. Position values do not take into account margins. Margins should be taken into account in the actual design and should follow EBU R 95. Purple sectors animate. If enabled fast enough, pit stop timer counts **live during stop**. All changes are *TV director's discretion to show*, "triggered when ..." are only typical scenarios, and they may be triggered if relevant


## Timing Tower
**Position:** Fixed to the left edge of the screen, top-aligned with a small margin. `x: 20px, y: 0px` (session info bar should be smaller to fit the timing tower)
**Dimensions:** `width: 260px`, height expands dynamically with driver count. 

### Session Context Header
**Position:** Top-left, as top of timing tower  
**Height:** ~40–60px
**Contents:**
- Session type: `RACE`, `LAP 23/57`, `Q2`, `FINAL LAP`
- Track status:
    - `GREEN FLAG` (hidden after a few seconds)
    - `YELLOW FLAG`
    - `VSC`
    - `VSC ENDING`
    - `SAFETY CAR`
    - `SAFETY CAR ENDING`
    - `RED FLAG`

**Critical Behaviour:**
- Accent colour of entire timing tower changes based on race control state:
    - Green → racing
    - Yellow → local yellow / double yellow / SC / VSC
    - Red → session stopped
    - Grey → session over

### Structure (per row)
Each row represents one driver and contains the following columns, left to right:

| Column                 | Content                       | Notes                                                                |
| ---------------------- | ----------------------------- | -------------------------------------------------------------------- |
| Position               | `P1`–`P20`                    | Bold, coloured by delta (leader = white, gained = green, lost = red) |
| Driver code            | `VER`, `HAM` etc.             | 3-letter abbreviation                                                |
| Constructor colour bar | Accent of text and driver row | Team primary colour                                                  |
| Information            | See below                     | Right-aligned                                                        |

### Mode Toggle
The tower shows **one of several modes at a time**, toggled globally:
- **Gap to Leader** — time delta from P1, shown as `+4.231`, `+1 LAP` and `+2 LAPS`
- **Interval** — gap to the car directly ahead, shown as `+0.812`
- **tyre information** — time spent on the current tyre compound, and the current compound
- **positions** — positions gained/lost since the start of the race
- **pit stops** — number of pitstops 
- **full names** — driver code and information section is replaced with the drivers full last name

The mode indicator in every mode except from gap and interval mode, as a small banner appears to describe the current status above all of the drivers centre-aligned within the tower width.
Otherwise, the leader's information area displays `GAP` or `INT`. In qualifying, it displays their current laptime `1.23.456`

### Special Row States
- **Leader row (P1):** Gap column shows current lap time or `LEADER`
- **Pitted:** Append a `PIT` badge in place of the gap, if on tyre information, it will be blank as there is no current information
- **DNF / DNS / DSQ:** Row is greyed out, status label replaces gap
- **Fight:** 2-4 drivers in a highlighted group, header above the group `FIGHT FOR 3rd`. If there are only 2 drivers, then both their rows are replaced with their full names, are highlighted, and the gap between them is in large text. including the driver rows, excluding the title of the fight, should use the space of 4 drivers rows
- **Penalties:** Extends out of the right of the timing tower when space as red background and white text of their penalty such as `+5s`, `+10SG` and `DT`
- **Fastest Lap:** Driver row's accent gets replaced with a purple highlight
- **Names:** If relevant, the timing tower may be shortened to only show the 3 letters, or only the top header showing lap and track status etc. For example, there is no use in knowing the interval of drivers behind the safety car.
- **Championship:** Displays championship information at the start of the race.

### Highlight Behaviour
The row for the driver currently of interest pulses with a subtle white border. Could be a fight, on screen or a fight for position from the pits


## Lower Third — Driver Name Bar
**Position:** Bottom of screen. `x: 0, y: 980px` (sits just above the absolute bottom edge)
Shows a maximum of **3 drivers simultaneously**, rendered as horizontal separate cards laid out left to right. Each card:
**Dimensions:** `width: ~580px, height: 72px` with `16px` gaps between cards.

### Card Contents (left to right)
| Element               | Content                                            |
| --------------------- | -------------------------------------------------- |
| Position badge        | `P3` — bold, team-coloured background              |
| Driver full name      | First name smaller, surname below large and bold   |
| Constructor name      | Similar to first name, beneath surname             |
| Fastest lap indicator | Purple dot/stripe if this driver holds fastest lap |

### Usage Contexts
- **Head-to-head battle** — two drivers side by side
- **Podium celebration** — three cards shown simultaneously
- **Solo focus** — single card, left-aligned

Cards animate **in from the bottom** and **out downward**.

### Special Cards
#### Sector Times
Cards take up greater vertical space but equal horizontal space, is usually seen only in practice or qualifying and be laid out like the following:

| Element       | Content                                                                                                                                                                                                                                                                                                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Driver row    | Copied from the timing tower, takes the entire width of the card but the same vertical space                                                                                                                                                                                                                                                                         |
| Live lap time | Live laptime of the focused driver eg `1:23.4`. When the driver crosses the sector line or timing line, it is compared to the fastest driver's laptime or the knockout driver in knockout qualifying's laptime. Their time is then displayed on the left in white, and a delta to that laptime on the right, yellow if slower, green if faster and purple if fastest |
| Sector        | Bottom of the card is split into how many sectors there are. Greyed out if there is no time, yellow if slower, green if faster and purple if fastest                                                                                                                                                                                                                 |

If the lap is invalidated, the car gets disabled

#### Battles
Battles take up the entire horizontal space and only slightly more vertical space. 2 drivers are selected is laid out like:

| Element          | Content                                                                                                                                                                                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Driver row       | Copied from the timing tower, takes the entire width of the card but the same vertical space                                                                                                                                                                                                         |
| Sector/lap times | The driver furthest ahead of the 2 would be placed on top (eg `P1` over `P2`) and their sector or lap times would be compared. `P1` would have their 4 past laps, or last lap's 3 sectors and full lap time displayed. Underneath the delta would be displayed, yellow if slower and green if faster |

Or:

| Element          | Content                                                                                                                                             |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Left driver row  | Copied from their lower third, driver furthest ahead of the 2 would be placed here (eg `P1` over `P2`)                                              |
| Gap              | In the middle, the gap in large text, taking up the space of a lower third card, yellow if `P2` lost time, and green if if `P2` gained time on `P1` |
| Right driver row | Copied from their lower third but right aligned instead, driver furthest behind of the 2 would be placed here (eg `P2` over `P1`)                   |


## Informational Popouts (Notification Stack)
**Position:** Anchored to the bottom-right corner, extending **leftward** as additional popouts are triggered. `x: 1700px` (right-aligned within a ~220px wide panel), `y` starts at `980px` and each new card pushes upward by `card height + gap`.
Each popout is a self-contained card. They stack vertically with the **most recent at the bottom**, older ones moving upward.
**Card dimensions:** `width: 340px, height: 80px` (variable by content type — see below)

### Popout Types
#### Overtake Alert
Triggered when a driver gains a position on track.

|Field|Value|
|---|---|
|Header|`OVERTAKE`|
|Driver gaining|Name + new position|
|Driver overtaken|Name + new position|
|Location|`Turn 3` if available|

#### Pit Stop
Triggered on pit entry/exit.

|Field|Value|
|---|---|
|Header|`PIT STOP`|
|Driver|Name + team|
|Tyre fitted|Compound icon (Soft/Medium/Hard/Inter/Wet) + `NEW` or `USED`|
|Stop time|`2.4s` — shown on pit exit|

#### Fastest Lap
Triggered when a new fastest lap is set.

| Field    | Value                         |
| -------- | ----------------------------- |
| Header   | `FASTEST LAP` (purple accent) |
| Driver   | Name                          |
| Time     | `1:21.456`                    |
| Previous | `Prev: 1:21.892`              |
### Pit lane delta (time lost in pits)
Triggered in the pit window, if someone is in the pits, or during a safety car / vsc

| Field       | Value                                                                                                                                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header      | Time Lost in Pits                                                                                                                                                                              |
| Information | Time calculated to be lost in the pits on an average pitstop, compared to normal driving. This could also be the time lost compared to VSC/safety car driving, or a comparison between the two |


### Radio Message Banner
Displayed when team radio is being aired:

|Element|Content|
|---|---|
|Driver name|Left|
|`TEAM RADIO` label|Centred, amber accent|
|Waveform animation|Right, whilst audio plays|

Fades in on trigger, fades out. Optionally play audio. Can be large texts, so scrolling through must be supported with timings

### Popout Lifecycle
- **Enter:** slide in from the right
- **Persist:** 6–10 seconds depending on type (fastest lap stays longer)
- **Exit:** fade and slide out to the right
- **Max stack:** 4 cards visible at once; oldest is force-dismissed if a 5th is triggered


## Sector / Qualifying Times Panel
**Position:** Visible during qualifying sessions only. Replaces the gap column in the timing tower with sector delta colouring as a optional mode toggle
**Sector time colouring (standard F1 convention):**

|Colour|Meaning|
|---|---|
|Purple|Personal and overall best|
|Green|Personal best, not overall best|
|Yellow|Not a personal best|
|White|Timed but no reference yet|
|Grey|Sector not yet reached this lap|

### Mini Sector Bars
Each timing tower row may include three small rectangular indicators (S1, S2, S3) to the right of the driver code, coloured per above. These are visible only when space permits (full-width tower mode).

## Notification Popout
**Position:** Centre top of the screen, animating down. Variable width and height depending on content. Contains who is notifying and what they are notifying about, for example:

- **Race Control:** What is happening on track (eg pit lane entry closed, safety car deployed, vsc etc)
- **Stewards:** Penalties, investigations etc
- **Race Director:** Conditions of race (eg restart time after a red flag, delayed starting time)
- **Governing Body:** (Typically FIA) Notification to changes in driving or technical regulations as information to watchers. Needs to be conveyed to teams before preparations 

## Replay Graphic
Replay mode is triggered by the director and temporarily replaces or suppresses live overlays to view a previous incident or highlight of the race. When it switches to replay, a full screen replay graphic can be observed to allow all other graphics behind it to change state, outlined below. It introduces:

- A **Replay Identifier Banner**
- Optional **Live PiP (Picture-in-Picture)**
- Contextual **incident labelling**
- Altered **timing semantics** (non-live)

### Replay Banner (Primary Identifier)
**Position:** Top-left, replacing session info bar  
**Dimensions:** `height: 48–64px`, full width of timing tower region

### Contents
|Element|Content|
|---|---|
|Label|`REPLAY` or `REPLAY – TURN 4 INCIDENT`|
|Sub-label (optional)|`START`, `LAP 23`, `PIT EXIT`, etc.|
|Background|Neutral grey/black (never green/yellow/red)|

### Behaviour
- Hard cut or fast fade-in (`~150ms`)
- Remains persistent throughout replay
- Overrides flag state colours (important: replay is visually “out of race context”)

## Graphics Behaviour
All graphics except from the notification popout, radio feeds and the basic lower third cards are hidden. They display behind the replay no matter what.

## Live PiP (Picture-in-Picture)
Provides continuity of live race while replay is shown.

### PiP Container
**Position:** Top-right (default)
**Typical size:** `width: 480px`, `height: 270px` (16:9)
Has a label inside the container of LIVE in red

#### Layout Rules
- Must not overlap:
    - Popouts
    - Lower thirds
- If conflict:
    - PiP relocates

PiP is **cancelled** if:

- Safety Car deployment
- Red flag
- Final lap
- Race finish battle

Replay graphics must **never display live timing as if it is current**


## Tyre Status Overlay

**Position:** Can appear inline in the timing tower (replacing or appending gap column) or as a dedicated panel, extending out to the right of the timing tower. `x: 20px, y: 80px`

|Element|Content|
|---|---|
|Compound icon|Soft (red), Medium (yellow), Hard (white), Inter (green), Wet (blue)|
|Tyre age|`+12 LAPS`|
|New/Used|Badge|


## Track Map

**Position:** Bottom-left, above timing tower lower region, or bottom-centre depending on layout config. `x: 20px, y: 800px` (approximate, layout-dependent)

- Simplified vector path of the circuit
- Driver position dots coloured by team
- DRS zones highlighted in green
- Sector boundaries marked


## Animation Timing

|Event|Duration|Easing|
|---|---|---|
|Popout enter|`280ms`|`ease-out`|
|Popout exit|`200ms`|`ease-in`|
|Lower third enter|`320ms`|`ease-out`|
|Position change flash|`600ms`|Flash green/red then settle|
|Gap delta pulse|`400ms loop`|`ease-in-out`|



### Z-Order / Priority System

From highest to lowest:

1. Safety-critical (flags, SC, red flag)
2. Replay
3. Radio
4. Battles / lower thirds
5. Timing tower updates
6. Popouts


## Data Model

You need to explicitly define inputs:

### Core Data Feeds

- Timing loop data (sector/lap times)
- Position tracking (GPS interpolation)
- Tyre data
- Race control messages
- Pit stop events

### Refresh Rates

- Timing tower: 5–10 Hz
- Track map: 10–30 Hz
- Popouts: event-driven