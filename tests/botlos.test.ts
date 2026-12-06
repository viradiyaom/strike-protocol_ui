import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Bot, type BotContext, type Combatant } from '../src/game/bots';
import { PhysicsWorld } from '../src/game/physics';

function makeTarget(pos: { x: number; z: number }): Combatant {
  return {
    id: 't', name: 'target', team: 'CT', alive: true,
    eyePos: () => new THREE.Vector3(pos.x, 1.62, pos.z),
    bodyPos: () => new THREE.Vector3(pos.x, 1.1, pos.z),
    moveSpeed: () => 0,
  };
}

function run(withWall: boolean): number {
  const meshes: THREE.Mesh[] = [];
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100));
  floor.rotation.x = -Math.PI / 2;
  meshes.push(floor);
  if (withWall) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(6, 4.5, 1));
    wall.position.set(0, 2.25, -6);
    meshes.push(wall);
  }
  for (const m of meshes) m.updateMatrixWorld(true);
  const physics = new PhysicsWorld(meshes);

  // starts visible past the wall edge, so the bot engages; later steps behind the wall
  const pos = { x: 8, z: -12 };
  const target = makeTarget(pos);
  let damage = 0;
  const ctx: BotContext = {
    physics,
    nav: { nodes: [{ x: 0, z: 0 }], adj: [[]] }, // bot stays put; only sight lines are under test
    frozen: false,
    bombSiteGoal: null,
    enemiesOf: () => [target],
    dealDamage: (_t, dmg) => { damage += dmg; return false; },
    onShot() {}, onFootstep() {}, tracer() {}, impact() {}, blood() {},
  };

  const bot = new Bot('b', 'T', 1);
  bot.spawn(0, 0, 0); // facing -Z, toward target
  const dt = 1 / 60;
  for (let i = 0; i < 60 * 3; i++) bot.update(dt, ctx); // engage with clear sight
  damage = 0;
  pos.x = 0; // step directly behind the wall (when present)
  for (let i = 0; i < 60 * 8; i++) bot.update(dt, ctx);
  return damage;
}

describe('bot line of sight', () => {
  it('deals damage when target is in the open (control)', () => {
    expect(run(false)).toBeGreaterThan(0);
  });

  it('never deals damage after the target ducks behind a wall', () => {
    expect(run(true)).toBe(0);
  });
});

describe('bot loadout', () => {
  it('loses its rifle on death', () => {
    const bot = new Bot('b', 'T', 0.5);
    bot.money = 10000;
    bot.autobuy();
    expect(bot.weapon.id).not.toBe('pistol');
    bot.spawn(0, 0, 0);
    const ctx = { blood() {} } as unknown as BotContext;
    bot.takeDamage(500, new THREE.Vector3(0, 0, -1), ctx);
    expect(bot.alive).toBe(false);
    expect(bot.weapon.id).toBe('pistol');
  });
});
