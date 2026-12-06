# Strike Protocol — Build Plan

Web FPS, CS:GO-style, single-player vs scripted bots. Locked spec: see conversation grill.

## Stack
Vite + TypeScript + plain Three.js (game core) + three-mesh-bvh (collision/hitscan) + React (UI overlay) + Zustand (state bridge) + WebAudio (synthesized SFX) + localStorage (persistence).

## Phases

### Phase 0 — Scaffold
- package.json, vite, tsconfig, index.html, folder layout
- Deps: three, three-mesh-bvh, react, react-dom, zustand; dev: vite, typescript, vitest, @vitejs/plugin-react

### Phase 1 — Core engine
- Game loop: fixed 60Hz logic tick + rAF render
- Pointer lock mouse look, WASD + shift walk + ctrl crouch + space jump
- Capsule collision vs map BVH (three-mesh-bvh shapecast)

### Phase 2 — Map
- One dust2-style map: T/CT spawns, mid, A lane, B lane, crates, chokepoints
- Procedural canvas textures (sand/concrete), hemisphere + directional light, fog, post-feel via color grading
- Waypoint graph + A* for bots

### Phase 3 — Weapons
- Data-driven: Knife, Pistol, SMG, AK, M4, Sniper (price/damage/firerate/spray/movespeed)
- Procedural viewmodels (primitives + PBR materials), bob/recoil/muzzle flash
- Hitscan raycast: map BVH + bot hitboxes (head/chest/legs), multipliers 4x/1x/0.75x
- Spray patterns per gun, movement inaccuracy, tracers, impact sparks/decals
- Sniper scope (zoom + overlay)

### Phase 4 — Bots
- FSM: PATROL → HUNT → ENGAGE → DEAD
- Waypoint nav (A*), FOV + LOS vision, reaction delay, accuracy error by distance/skill
- Teams: teammates + enemies, same logic

### Phase 5 — Rounds & economy
- Round FSM: BUY(freeze) → LIVE → ROUND_END → next; first to 8 wins match
- Economy: $800 start, $300/kill, win $3250, loss bonus 1400+500×streak (cap 3400)
- Survivors keep guns; dead respawn next round with pistol + purchases
- Modes: 5v5 elimination, solo-vs-squad (1v5). Bomb defuse: originally a v2 stub, now implemented (see README)

### Phase 6 — UI (CS2 tactical minimal)
- Main menu, mode select, settings (sensitivity, volume, FOV), buy menu (B / auto in buy phase)
- HUD: health, ammo, money, round timer, round score, crosshair, hitmarker, killfeed, damage vignette
- Tab scoreboard, pause (Esc), match-end screen, death spectate-ish overlay

### Phase 7 — Audio
- WebAudio synth: per-gun shots, reloads, footsteps, hitmarker tick, headshot ding, round start/end, ambient

### Phase 8 — Persistence
- localStorage: settings, lifetime stats (kills, deaths, wins, matches), match history

### Phase 9 — Test & ship
- Vitest: economy, damage model, spray determinism, round FSM, A* pathfinding
- `tsc --noEmit` clean, `vite build` clean
- Browser smoke test (load page, menu renders, canvas present)

## Definition of done
Playable in browser: pick mode → buy → fight bots → win/lose rounds → match end → stats saved. 60fps target, no console errors, tests green.
