import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// buildMap only needs textures to exist; the canvas-backed ones need a DOM
vi.mock('../src/game/textures', () => ({
  sandstoneTexture: () => new THREE.Texture(),
  concreteTexture: () => new THREE.Texture(),
  crateTexture: () => new THREE.Texture(),
}));

import { buildMap } from '../src/game/map';
import { PhysicsWorld } from '../src/game/physics';
import { Player } from '../src/game/player';
import { Bot, type BotContext } from '../src/game/bots';
import { buildNavGraph, cellCenter, FLOOR_H, rampAt, spawnPoints, GRID_UP, GRID_W, GRID_H } from '../src/game/mapgrid';
import { findPath, nearestNode } from '../src/game/nav';

function world() {
  const built = buildMap();
  built.group.updateMatrixWorld(true);
  return new PhysicsWorld(built.staticMeshes);
}

const noInput = { forward: false, back: false, left: false, right: false, walk: false, crouch: false, jump: false } as any;

describe('multi-floor layout', () => {
  it('upper layer matches grid dimensions', () => {
    expect(GRID_UP.length).toBe(GRID_H);
    for (const row of GRID_UP) expect(row.length).toBe(GRID_W);
  });

  it('every ramp is a two-cell pair that ends on an upper-floor cell', () => {
    let ramps = 0;
    for (let r = 0; r < GRID_H; r++) {
      for (let c = 0; c < GRID_W; c++) {
        const ramp = rampAt(c, r);
        if (!ramp) continue;
        const [dc, dr] = ramp.dir;
        const other = rampAt(c + (ramp.low ? dc : -dc), r + (ramp.low ? dr : -dr));
        expect(other).not.toBeNull();
        expect(other!.low).toBe(!ramp.low);
        if (!ramp.low) {
          ramps++;
          expect(GRID_UP[r + dr][c + dc]).toBe('u');
        }
      }
    }
    expect(ramps).toBeGreaterThanOrEqual(4);
  });

  it('nav graph has an upper level and every node is reachable from CT spawn', () => {
    const { graph } = buildNavGraph();
    const upper = graph.nodes.filter((n) => n.level === 1);
    expect(upper.length).toBeGreaterThan(40);
    for (const n of upper) expect(n.y).toBe(FLOOR_H);
    const c = spawnPoints('C')[0];
    const start = nearestNode(graph, c.x, c.z);
    const seen = new Set([start]);
    const stack = [start];
    while (stack.length) for (const nb of graph.adj[stack.pop()!]) if (!seen.has(nb)) { seen.add(nb); stack.push(nb); }
    expect(seen.size).toBe(graph.nodes.length);
  });

  it('A* routes from the ground up a ramp to an upper floor cell', () => {
    const { graph } = buildNavGraph();
    const c = spawnPoints('C')[0];
    const up = cellCenter(8, 19); // upper floor of the west-mid building
    const goal = nearestNode(graph, up.x, up.z, FLOOR_H);
    expect(graph.nodes[goal].level).toBe(1);
    const path = findPath(graph, nearestNode(graph, c.x, c.z), goal);
    expect(path.length).toBeGreaterThan(0);
    expect(path.some((i) => graph.nodes[i].level === 0 && (graph.nodes[i].y ?? 0) > 0)).toBe(true); // passes ramp nodes
  });
});

describe('multi-floor physics', () => {
  it('a player walks up a ramp and stands on the upper floor', () => {
    const physics = world();
    const p = new Player();
    // west-mid building: ramp rises west along row 20, approached from the east cell (20,13)
    const start = cellCenter(13, 20);
    p.spawn(start.x, start.z, Math.PI / 2); // yaw pi/2 faces -x
    const input = { ...noInput, forward: true };
    for (let i = 0; i < 60 * 8; i++) p.updateMovement(1 / 60, input, physics, false);
    expect(p.pos.y).toBeGreaterThan(FLOOR_H - 0.3);
    expect(p.pos.y).toBeLessThan(FLOOR_H + 0.3);
    expect(p.grounded).toBe(true);
  });

  it('cannot walk under a ramp from the side', () => {
    const physics = world();
    const p = new Player();
    const side = cellCenter(12, 21); // ground cell beside the ramp's low half (20,12)
    p.spawn(side.x, side.z, Math.PI); // yaw pi faces +z... then steer toward -z (north) into the wedge
    const input = { ...noInput, back: true }; // move toward -z: into the ramp's side
    const ramp = cellCenter(12, 20);
    for (let i = 0; i < 60 * 3; i++) p.updateMovement(1 / 60, input, physics, false);
    // either blocked on the ground beside it or carried up onto it, never inside/below the wedge
    const underWedge = Math.abs(p.pos.x - ramp.x) < 1.5 && Math.abs(p.pos.z - ramp.z) < 1.5 && p.pos.y < 0.3 && p.pos.y >= 0;
    expect(underWedge).toBe(false);
  });

  it('groundHeight reports the slab top and the open floor', () => {
    const physics = world();
    const upper = cellCenter(9, 21);
    expect(physics.groundHeight(upper.x, FLOOR_H, upper.z)).toBeCloseTo(FLOOR_H, 1);
    const under = cellCenter(9, 21);
    expect(physics.groundHeight(under.x, 0, under.z)).toBeCloseTo(0, 1);
    const ramp = cellCenter(12, 20); // low half centre: a quarter of the way up
    expect(physics.groundHeight(ramp.x, 0.4, ramp.z)).toBeCloseTo(FLOOR_H * 0.25, 1);
  });

  it('upper floor blocks line of sight from below', () => {
    const physics = world();
    const p = cellCenter(9, 21);
    expect(physics.hasLOS(new THREE.Vector3(p.x, 1.6, p.z), new THREE.Vector3(p.x, FLOOR_H + 1.6, p.z))).toBe(false);
  });
});

describe('bots on multiple floors', () => {
  it('a bot paths up the ramp, ends on the upper floor, and never sinks below its floor', () => {
    const physics = world();
    const { graph } = buildNavGraph();
    const ctx: BotContext = {
      physics, nav: graph, frozen: false, bombSiteGoal: null,
      enemiesOf: () => [], dealDamage: () => false,
      onShot() {}, onFootstep() {}, tracer() {}, impact() {}, blood() {},
    };
    const bot = new Bot('b', 'CT', 0.5);
    const s = cellCenter(13, 20);
    bot.spawn(s.x, s.z, 0);
    const goal = cellCenter(8, 19);
    bot.goTo(goal.x, goal.z, FLOOR_H, ctx);
    let maxY = 0, minY = 0, reached = false;
    for (let i = 0; i < 60 * 25 && !reached; i++) {
      bot.update(1 / 60, ctx);
      maxY = Math.max(maxY, bot.pos.y);
      minY = Math.min(minY, bot.pos.y);
      if (Math.hypot(bot.pos.x - goal.x, bot.pos.z - goal.z) < 1.2 && bot.pos.y > FLOOR_H - 0.3) reached = true;
    }
    expect(reached).toBe(true);
    expect(maxY).toBeGreaterThan(FLOOR_H - 0.3);
    expect(minY).toBeGreaterThan(-0.1);
  });

  it('a bot on the upper floor cannot shoot a target on the ground below through the slab', () => {
    const physics = world();
    const bot = new Bot('b', 'T', 1);
    const s = cellCenter(9, 21);
    bot.spawn(s.x, s.z, 0);
    bot.pos.y = FLOOR_H;
    const below = { id: 't', name: 't', team: 'CT' as const, alive: true,
      eyePos: () => new THREE.Vector3(s.x, 1.62, s.z + 2), bodyPos: () => new THREE.Vector3(s.x, 1.1, s.z + 2), moveSpeed: () => 0 };
    let damage = 0;
    const ctx: BotContext = {
      physics, nav: { nodes: [{ x: s.x, z: s.z }], adj: [[]] }, frozen: false, bombSiteGoal: null,
      enemiesOf: () => [below], dealDamage: (_t, d) => { damage += d; return false; },
      onShot() {}, onFootstep() {}, tracer() {}, impact() {}, blood() {},
    };
    for (let i = 0; i < 60 * 8; i++) bot.update(1 / 60, ctx);
    expect(damage).toBe(0);
  });
});
