# Strike Protocol

Browser FPS in the spirit of CS:GO — single-player vs scripted bots. No install, runs at 60fps in any modern desktop browser.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
```

Production build: `npm run build` → `dist/` (static, host anywhere). Preview with `npm run preview`.

Tests: `npm test` (24 unit tests: economy, damage, spray, round FSM, nav). Browser smoke test: `npm run build && npx vite preview --port 4173 &` then `OUT_DIR=/tmp node scripts/smoke.mjs`.

## Game

- **Modes**: Elimination 5v5 (you + 4 bot teammates vs 5), Lone Wolf 1v5. Bomb defuse planned.
- **Rounds**: buy phase (12s freeze) → live (1:45) → round end. First to 8 rounds wins. Timeout = CT win.
- **Economy**: $800 start, $300/kill, $3250 round win, escalating loss bonus ($1400–3400), $16k cap. Guns lost on death.
- **Weapons**: knife, P-9 pistol, MX-9 SMG, AK-74, M4, AWM sniper (scoped). Hitscan, per-gun spray patterns, movement inaccuracy, headshot 4×, leg 0.75×, distance falloff.
- **Bots**: FSM (patrol → hunt → engage), A* over a nav grid derived from the map, line-of-sight vision, reaction delay, probabilistic accuracy by skill/distance/movement, auto-buy.
- **Map**: one dust2-style layout (A/B lanes + mid, chokes, crates) defined as an ASCII grid in `src/game/mapgrid.ts` — geometry, collision, nav and spawns all derive from it. Edit the grid to reshape the map.
- **Persistence**: settings, lifetime stats, match history in localStorage.

## Controls

WASD move · Shift walk · Ctrl/C crouch · Space jump · M1 fire · M2 scope · R reload · 1/2/3 weapon slots · Q quick switch · B buy menu · Tab scoreboard · Esc pause

## Stack

Vite + TypeScript. Plain Three.js game core (fixed 60Hz tick), three-mesh-bvh for capsule collision + hitscan, React overlay UI, Zustand state bridge, WebAudio-synthesized SFX (no audio assets), procedural canvas textures (no image assets).

## Layout

```
src/game/     engine: Game.ts (orchestrator), player, bots, weapons, damage,
              economy, round (match FSM), map/mapgrid/nav, physics, fx,
              viewmodel, audio, textures
src/ui/       React: menus, HUD, buy menu, scoreboard, pause, match end
src/state/    Zustand store (game ↔ UI bridge)
tests/        Vitest unit suites
scripts/      Playwright smoke test
```
