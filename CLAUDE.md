# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # vite dev server, http://localhost:5173 (debug hook always on)
npm run build        # tsc --noEmit && vite build -> dist/ (base './', chunks: three, bvh, vendor)
npm run typecheck    # tsc --noEmit
npm test             # vitest run (tests/)
npx vitest run tests/nav.test.ts        # single suite
npx vitest run -t "name substring"      # single test
OUT_DIR=/tmp/shots BASE=http://localhost:4173 npm run smoke | npm run e2e   # Playwright; needs `vite preview` running
```

When several agents share the tree, build to your own dir (`npx vite build --outDir X`, `vite preview --outDir X --port N`) instead of clobbering `dist/`. No linter.

`?debug` (or dev server) exposes `window.__strike = { game, store }` (set in `gameSingleton.initGame`). `scripts/e2e.mjs` relies on it: store state, `game.bots`, `game.player.pos`, `game.quitToMenu()`. Headless Chrome has no pointer lock, so the game still ticks but Esc/pause paths must be driven via the store.

## Architecture

Plain Three.js game core (`src/game`, no React) + React overlay (`src/ui`) bridged by Zustand (`src/state/store.ts`, the only game<->UI channel). `src/gameSingleton.ts` holds the single `Game`; `src/persist.ts` is localStorage (`sp_settings`, `sp_stats`, `sp_history`).

- `Game.ts` orchestrates: fixed 60Hz tick (`FIXED_DT` accumulator) decoupled from rAF. Tick order: look -> player move -> auto-fire -> bots -> bomb -> `Match.update` -> HUD sync every 0.1s. Match events handled in `handleMatchEvents` (applies round-end money). Shadow camera/light follows the player each frame because the map is larger than the shadow frustum.
- Pointer lock drives pause: losing lock without `expectUnlock` shows pause; call `unlockForUI()` before UI needing the cursor.

### Map
`mapgrid.ts` ASCII grid (48x40, CELL=4m) is the single source of truth; `map.ts` geometry, `physics.ts` (three-mesh-bvh capsule shapecast + `hasLOS`), `nav.ts`, spawns all derive from it. Tiles: `#` wall(4.5m), `h` tall building wall (6.5m, blocks like `#`), `r` roofed interior (open floor + roof slab), `c` crate, `.` floor, `C`/`T` spawns, `A`/`B` sites. `isOpen()` is false for `# c h`. `nav.ts` A* uses a binary min-heap with lazy deletion (not array scan).

### Gameplay
- `round.ts` match FSM (buy -> live -> end, first to 8); `economy.ts`, `damage.ts`, `weapons.ts` pure and unit-tested.
- Modes in `types.ts` `MODES`: `elim5v5`, `bombDefuse`, `solo1v5`; player is always CT. Bomb: `Game.updateBomb` (T carrier plants 3.25s on A/B, 40s fuse, hold E within 1.6m for 6s to defuse; CT bots defuse via `BotContext.bombGoal`); ends rounds through `Match.forceRoundEnd`; `Match.update(..., bombPlanted)` suppresses elimination/timeout while planted.
- `bots.ts`: states `move | engage | dead`; targets need `PhysicsWorld.hasLOS` (eye-to-eye) to be acquired, and `clearShot` (eye or body LOS) before each shot, so bots cannot shoot through walls. Bot hits are probabilistic (`fireAt`: skill/distance/target speed, random region), not geometric. Player shots are real raycasts (map BVH, then bot hitbox meshes via `userData.region/bot`).
- `Player` and `Bot` implement `Combatant`; bots call back via `BotContext` wired in `Game.botContext`.

### Assets
No audio files and no image files used by the game (`public/images/` only holds README screenshots): WebAudio SFX (`audio.ts`), canvas textures (`textures.ts`), primitive viewmodels.

### Tests (`tests/`, vitest)
economy, damage, spray, round, nav, botlos (bot LOS rule), bomb, persist/audit-persist (history crash regression), audit-input, audit-player. Browser: `scripts/smoke.mjs`, `scripts/e2e.mjs`.

`PLAN.md` is the original phased plan; `README.md` has rules, economy numbers, controls, deploy notes.

### Menus & progression
- `src/progress.ts` is pure logic: XP (kills 10, headshot 5, win 100, match 20, plus claimed-mission bonus), 10 ranks, 3 daily orders (deterministic per local date, one per group), 8 achievements. Everything derives from `LifetimeStats`; nothing is tracked in the engine.
- Daily-order progress = current stats minus a per-day baseline snapshot (`sp_daily`); claims add `sp_bonus_xp`. Other keys: `sp_seen` (unlock/rank toasts; a first visit is baselined silently), `sp_last_mode` (Quick Deploy). All validated in `persist.ts`.
- `src/ui/art.tsx` holds all imagery as authored SVG (hero poster, weapon silhouettes, rank insignia, icons, and `MapThumb`, which draws the real `GRID`/`GRID_UP`). `src/ui/menu.css` is the menu theme and loads after `styles.css`; avoid the class name `.overlay` (already a full-screen HUD rule).
- e2e/smoke depend on `.brand-title` (exact text `STRIKE PROTOCOL`), `.back-btn`, `.mode-card` order, and `text=PLAY|SETTINGS|CAREER` matching the first element in DOM order, so don't reuse those words earlier on the home screen.
- Buy menu (`BuyMenu` in `ui/overlays.tsx`, styles in `ui/buy.css`, stat maths in `ui/loadout.ts`): cards use `aria-disabled` plus `.locked`/`.owned` classes, never `disabled`, so locked weapons can still be hovered and previewed. Keep `.buy-card` order = `BUYABLE` and the READY button as the first button in `.panel-foot` (smoke/e2e rely on both).
- Career screen (`StatsScreen` in `ui/menus.tsx`, charts in `ui/charts.tsx`): derived numbers come from `careerSummary(stats, history)` in `progress.ts`. History holds only the last 10 matches, so per-mode records and the form chart are labelled "last 10"; lifetime stats are not tracked per mode.
- Demo profile (`src/demo.ts`, imported first in `main.tsx` so it runs before the store reads storage): `?demo` fills an *empty* profile with sample data, `?demo=force` replaces progress, `?demo=clear` wipes progression (settings kept). It strips the param from the URL after applying.
- Settings (`SettingsScreen` in `ui/menus.tsx`): `persist.ts` validates every field (unknown/old saves fall back to defaults). Engine-facing settings (FOV, volume, graphics quality) are applied by `Game.applySettings`, which `Game` also runs on every `store.settings` change — so any UI that calls `setSettings` takes effect live with no extra wiring. Quality presets live in `game/quality.ts`. `e2e` expects the first range input under `.settings-list` to be sensitivity and at least three of them.
- Layout rule: menu screens never scroll and span the full window. `html { font-size }` follows the viewport (design canvas 80 x 45 rem = 1280 x 720), so menu CSS must use `rem` (not px) and flex/grid that fills the screen; `--gutter` is the only side margin. Below 900px wide / 500px tall they fall back to scrolling. `npm run layout` (scripts/layout.mjs) audits every screen at nine window sizes for clipping, scroll and edge gaps — run it after touching menu layout. `buy.css` loads after `menu.css`, so buy overrides belong in `buy.css`.

