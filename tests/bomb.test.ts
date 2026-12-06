import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Bot, BOT_DEFUSE_REACH, type BotContext, type Combatant } from '../src/game/bots';
import { PhysicsWorld } from '../src/game/physics';
import { Match } from '../src/game/round';

function world() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200));
  floor.rotation.x = -Math.PI / 2;
  floor.updateMatrixWorld(true);
  return new PhysicsWorld([floor]);
}

function makeCtx(over: Partial<BotContext> = {}): BotContext {
  return {
    physics: world(),
    nav: { nodes: [{ x: 0, z: 0 }, { x: 0, z: -10 }], adj: [[1], [0]] },
    frozen: false,
    bombSiteGoal: null,
    bombGoal: null,
    enemiesOf: () => [],
    dealDamage: () => false,
    onShot() {}, onFootstep() {}, tracer() {}, impact() {}, blood() {},
    ...over,
  };
}

describe('CT bot bomb defuse', () => {
  it('walks to the planted bomb and flags defusing', () => {
    const goal = { x: 0, z: -10 };
    const ctx = makeCtx({ bombGoal: goal });
    const bot = new Bot('b', 'CT', 1);
    bot.spawn(0, 0, 0);
    let t = 0;
    while (!bot.defusing && t < 20) { bot.update(1 / 60, ctx); t += 1 / 60; }
    expect(bot.defusing).toBe(true);
    expect(Math.hypot(bot.pos.x - goal.x, bot.pos.z - goal.z)).toBeLessThan(BOT_DEFUSE_REACH);
    // stays put and keeps defusing
    for (let i = 0; i < 60; i++) bot.update(1 / 60, ctx);
    expect(bot.defusing).toBe(true);
  });

  it('does not rush the bomb when none is planted, and T bots never defuse', () => {
    const bot = new Bot('b', 'CT', 1);
    bot.spawn(0, 0, 0);
    for (let i = 0; i < 60; i++) bot.update(1 / 60, makeCtx());
    expect(bot.defusing).toBe(false);
    const tBot = new Bot('t', 'T', 1);
    tBot.spawn(0, -10, 0);
    const ctx = makeCtx({ bombGoal: { x: 0, z: -10 } });
    for (let i = 0; i < 60; i++) tBot.update(1 / 60, ctx);
    expect(tBot.defusing).toBe(false);
  });

  it('stops defusing when it engages a visible enemy, and when it dies', () => {
    const enemy: Combatant = {
      id: 'e', name: 'e', team: 'T', alive: true,
      eyePos: () => new THREE.Vector3(0, 1.62, -20),
      bodyPos: () => new THREE.Vector3(0, 1.1, -20),
      moveSpeed: () => 0,
    };
    const ctx = makeCtx({ bombGoal: { x: 0, z: -1 } });
    const bot = new Bot('b', 'CT', 1);
    bot.spawn(0, 0, 0);
    for (let i = 0; i < 10; i++) bot.update(1 / 60, ctx);
    expect(bot.defusing).toBe(true);
    ctx.enemiesOf = () => [enemy];
    for (let i = 0; i < 60; i++) bot.update(1 / 60, ctx);
    expect(bot.state).toBe('engage');
    expect(bot.defusing).toBe(false);

    ctx.enemiesOf = () => [];
    bot.spawn(0, 0, 0);
    for (let i = 0; i < 10; i++) bot.update(1 / 60, ctx);
    expect(bot.defusing).toBe(true);
    bot.takeDamage(500, new THREE.Vector3(0, 0, -1), ctx);
    expect(bot.defusing).toBe(false);
  });

  it('re-paths when a bomb is planted after the bot already had a path', () => {
    const ctx = makeCtx();
    const bot = new Bot('b', 'CT', 1);
    bot.spawn(0, 0, 0);
    for (let i = 0; i < 30; i++) bot.update(1 / 60, ctx);
    ctx.bombGoal = { x: 0, z: -10 };
    let t = 0;
    while (!bot.defusing && t < 20) { bot.update(1 / 60, ctx); t += 1 / 60; }
    expect(bot.defusing).toBe(true);
  });
});

describe('Match bomb suppression', () => {
  function live() {
    const m = new Match();
    m.update(100, 5, 5); // buy -> live
    expect(m.phase).toBe('live');
    return m;
  }

  it('does not end the round on T elimination or timeout while the bomb is planted', () => {
    const m = live();
    expect(m.update(1, 5, 0, true)).toEqual([]);
    expect(m.phase).toBe('live');
    m.timer = 0.01;
    expect(m.update(1, 5, 0, true)).toEqual([]);
    expect(m.phase).toBe('live');
  });

  it('ends on elimination once the bomb is no longer planted', () => {
    const m = live();
    const ev = m.update(1, 5, 0, false);
    expect(ev.some((e) => e.type === 'roundEnd' && e.winner === 'CT')).toBe(true);
  });
});
