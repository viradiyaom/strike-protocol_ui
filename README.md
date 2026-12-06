# Strike Protocol

**A Counter-Strike-style tactical FPS that runs entirely in your browser.** Single-player against scripted bots: buy weapons, hold sites, defuse the bomb, climb ranks. No install, no server, no accounts — and no image or audio files either: every texture is generated on a canvas and every sound is synthesised with WebAudio.

![Strike Protocol home screen](public/images/01-home.png)

## Highlights

- **Three game modes**: 5v5 Elimination, Bomb Defuse and Lone Wolf (1v5).
- **CS-style rounds and economy**: freeze-time buy phase, kill rewards, escalating loss bonus, first to 8 rounds.
- **Six weapons** with per-gun spray patterns, movement inaccuracy, headshot multipliers and distance falloff, plus a scoped sniper.
- **Bots that actually play**: pathfinding on a nav graph (A\*), line-of-sight vision, reaction delay, skill-based accuracy, auto-buy, and CT bots that rush and defuse a planted bomb. Walls block bullets — bots can't shoot through them.
- **A large map with multi-storey buildings**: 192 × 160 m, two bomb sites, roofed buildings and solid ramps up to second floors.
- **Progression**: operator rank (10 ranks), XP, daily orders you can claim, 8 achievements and a career dashboard.
- **A polished full-screen UI**: home dashboard, mode select, buy menu with stat comparison, settings with a crosshair designer, and a career page — all scaling to your window with no scrolling.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="public/images/02-mode-select.png" alt="Mode select"><br><sub><b>Mode select</b> — three modes, each with a live map thumbnail.</sub></td>
    <td width="50%"><img src="public/images/03-buy-equipment.png" alt="Buy equipment"><br><sub><b>Buy equipment</b> — real stats, shots-to-kill, and comparison against what you hold.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="public/images/04-gameplay.png" alt="Gameplay"><br><sub><b>Gameplay</b> — bots hold positions and trade fire across the map.</sub></td>
    <td width="50%"><img src="public/images/05-sniper-scope.png" alt="Sniper scope"><br><sub><b>AWM sniper</b> — right-click to scope; one shot to the body.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="public/images/06-eliminated.png" alt="Eliminated"><br><sub><b>Eliminated</b> — you drop your gun and watch the rest of the round.</sub></td>
    <td width="50%"><img src="public/images/07-career.png" alt="Career dashboard"><br><sub><b>Career</b> — rank ladder, win rate, recent form, per-mode record and history.</sub></td>
  </tr>
</table>

## Quick start

**Requirements:** [Node.js](https://nodejs.org) 18 or newer, and a modern desktop browser (Chrome, Edge, Firefox or Safari). Mouse and keyboard.

```bash
git clone <this repo>
cd strike-protocol_ui
npm install
npm run dev          # opens http://localhost:5173
```

Click **Quick Deploy** (or press **Enter**) to jump straight into a match, or **Play** to choose a mode.

To make a production build:

```bash
npm run build        # type-checks, then builds to dist/
npm run preview      # serve the build locally
```

## How to play

### Modes

| Mode | You | Goal |
|------|-----|------|
| **Elimination 5v5** | You + 4 bot teammates (CT) vs 5 bot terrorists | Eliminate the other team to win the round. |
| **Bomb Defuse** | CT defending sites **A** and **B** | A bot terrorist plants the bomb. Hold **E** next to it to defuse. CT wins by defusing or killing all Ts; T wins when it detonates or all CTs die. |
| **Lone Wolf 1v5** | Just you vs 5 bots | Survive and win rounds on your own. |

You are always on the Counter-Terrorist side.

### Rounds and economy

- **Round flow:** 12 s buy phase (frozen) → 1:45 live → short round-end → repeat. **First to 8 rounds wins.** If time runs out, CT wins the round.
- **Money:** start with **$800**. **$300** per kill, **$3,250** for a round win, and a **loss bonus** that grows from $1,400 up to $3,400 with each consecutive loss. Cap is $16,000.
- **Death:** you lose your primary weapon. Survivors keep theirs.
- **Bomb timings:** plant 3.25 s · fuse 40 s · defuse 6 s (hold **E** within 1.6 m).

### Weapons

| Weapon | Price | Damage | Fire rate | Magazine | Notes |
|--------|------:|-------:|----------:|---------:|-------|
| Knife | — | 55 | 120 rpm | — | Always equipped as a fallback. |
| P-9 Sidearm | $200 | 34 | 360 rpm | 12 / 36 | Accurate backup. |
| MX-9 SMG | $1,250 | 26 | 800 rpm | 30 / 90 | Fast and mobile; strong up close. |
| AK-74 Rifle | $2,700 | 36 | 600 rpm | 30 / 90 | Hard-hitting, heavy recoil. |
| M4 Carbine | $3,100 | 33 | 660 rpm | 30 / 90 | Controllable all-rounder. |
| AWM Sniper | $4,750 | 115 | 41 rpm | 5 / 30 | One-shot body kill; scope with right-click. |

Headshots deal **×4** damage (×2 for the sniper), leg hits **×0.75**, and rifles lose a little damage with distance. Guns have deterministic spray patterns, so you can learn to control them.

### Controls

| Action | Keys |
|--------|------|
| Move | **W A S D** |
| Walk (quiet) · Crouch · Jump | **Shift** · **Ctrl** / **C** · **Space** |
| Fire · Scope (sniper) | **Mouse 1** · **Mouse 2** |
| Reload · Quick-switch | **R** · **Q** |
| Primary · Pistol · Knife | **1** · **2** · **3** |
| Defuse the bomb | hold **E** |
| Buy menu · Scoreboard · Pause | **B** · **Tab** · **Esc** |
| In the buy menu | **1–5** buy · **↑ ↓** browse · **Enter** ready |

## What's inside

### The map

One large dust-style map, **48 × 40 cells (4 m each = 192 × 160 m)**: CT spawn at the top, T spawn at the bottom, bomb sites **A** (top-left) and **B** (top-right), a central building, long lanes, crates and pillars. Four side buildings have **two floors**, joined by solid ramps, with partitions and door lintels on the upper level. Floors block line of sight and bullets.

The whole level is defined as ASCII in [`src/game/mapgrid.ts`](src/game/mapgrid.ts) — geometry, collision, the nav graph and spawns are all generated from it, so reshaping the map is just editing text.

| Tile | Meaning |
|------|---------|
| `#` | wall (4.5 m) |
| `h` | tall building wall (6.5 m) |
| `r` | roofed building interior |
| `c` | crate (cover, blocks movement) |
| `.` | open floor |
| `C` / `T` | CT / T spawn |
| `A` / `B` | bomb site floor |
| `<` `>` `^` `v` | ramp cells (two per ramp), rising toward the arrow |

A second layer, `GRID_UP`, describes upper floors: `u` walkable floor, `W` upper wall, `w` door lintel. The cell beyond a ramp's high end must be `u`.

### Bots

Each bot runs a small state machine (**move → engage → dead**). They path with A\* (binary-heap) across a two-level nav graph, see only with a clear line of sight, react after a delay, and shoot with accuracy that depends on their skill, distance and target movement. They buy rifles when they can afford them, and in Bomb Defuse the CT bots hurry to a planted bomb and defuse it.

### Progression

Everything is derived from your saved stats — nothing extra is tracked during play.

- **Rank & XP:** 10 ranks from Recruit to General. **+10** per kill, **+5** per headshot, **+20** per finished match, **+100** per win.
- **Daily orders:** three rotating missions each day (kills, headshots, matches/wins). Finish one and press **Claim** for bonus XP.
- **Achievements:** 8 unlockable badges, with the closest ones highlighted on the home screen.
- **Career page:** win rate, headshot %, K/D, a kills-vs-deaths chart of your last 10 matches, per-mode record and match history.

### Settings

Mouse sensitivity, invert Y, master volume (with a test sound), field of view, **graphics quality** (Low / Medium / High — changes shadows and render resolution), an FPS counter, and a **crosshair designer** (colour, size, centre dot, live preview). Everything saves automatically and applies instantly, even from the pause menu. All progress and settings are stored locally in your browser (`localStorage`).

## Tech stack

- **Vite + TypeScript**
- **Three.js** for rendering, with a fixed **60 Hz game tick**
- **three-mesh-bvh** for fast capsule collision and hitscan
- **React** for the UI overlay and **Zustand** as the bridge between game and UI
- **WebAudio** for every sound effect, **canvas** for every texture

## Project structure

```
src/game/     engine: Game.ts (orchestrator), player, bots, weapons, damage, economy,
              round (match state machine), map / mapgrid / nav, physics, fx, viewmodel,
              audio, textures, quality presets
src/ui/       React screens: home, modes, settings, career, HUD, buy menu, scoreboard,
              pause, match end — plus art.tsx (all SVG imagery) and charts.tsx
src/state/    Zustand store (game ↔ UI bridge)
src/progress.ts   XP, ranks, daily orders, achievements, career summary (pure logic)
src/persist.ts    validated localStorage for settings, stats, history, daily orders
tests/        Vitest unit suites
scripts/      Playwright browser checks: smoke, e2e, layout
public/images/    screenshots used in this README
```

## Scripts and testing

| Command | What it does |
|---------|--------------|
| `npm run dev` | Start the dev server (http://localhost:5173). |
| `npm run build` | Type-check, then build to `dist/`. |
| `npm run preview` | Serve the production build. |
| `npm test` | Run the unit tests (95 tests: economy, damage, spray, round rules, nav, bot line-of-sight, bomb, multi-floor physics, progression, settings, persistence, input). |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm run smoke` | Quick browser check: menu → buy → live, with an FPS probe. |
| `npm run e2e` | Full browser run of all 3 modes, settings, career, quit/restart, with an error watch. |
| `npm run layout` | Checks every screen at 9 window sizes for scrolling, clipping and side gaps. |

The three browser checks use Playwright and need a served build:

```bash
npm run build && npx vite preview --port 4173 &
OUT_DIR=/tmp/shots npm run smoke
OUT_DIR=/tmp/shots npm run e2e
OUT_DIR=/tmp/shots npm run layout
```

Useful env vars: `BASE` (default `http://localhost:4173`), `OUT_DIR` (screenshots), and for e2e `PLAY_SECS` (seconds of live play per mode, default 45) and `MODES` (comma-separated mode ids).

## URL flags

| Flag | Effect |
|------|--------|
| `?debug` | Exposes `window.__strike = { game, store }` for inspecting state (always on under `npm run dev`). Nothing is exposed without it. |
| `?demo` | Fills an **empty** profile with realistic sample progress — handy for screenshots. Never overwrites real progress. |
| `?demo=force` | Replaces saved progress with the sample profile. |
| `?demo=clear` | Wipes progress (settings are kept). |

## Deploying

The build is fully static and uses relative asset paths, so `dist/` can be hosted anywhere — GitHub Pages, S3, Netlify, or a sub-path such as `/games/strike/`. No server and no environment variables. three.js, three-mesh-bvh and React are split into separate cacheable chunks.

> **Note:** everything in `public/` is copied into `dist/`, including the ~9 MB of README screenshots in `public/images/`. If you want a leaner deploy, move them to a folder outside `public/` (for example `docs/images/`) and update the paths above.

## Known limitations

- Key bindings are fixed (the Settings page shows them but doesn't rebind).
- Single-player only; the bots are scripted, not trained.
- T spawn is farther from the bomb sites than CT spawn, so the map favours defenders.
- Desktop only: needs a mouse and keyboard. Very small windows fall back to a scrolling layout.
