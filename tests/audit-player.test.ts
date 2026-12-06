import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PhysicsWorld } from '../src/game/physics';
import { Player } from '../src/game/player';

function world(withCeilingAt?: number) {
  const meshes: THREE.Mesh[] = [];
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100));
  floor.rotation.x = -Math.PI / 2;
  meshes.push(floor);
  if (withCeilingAt !== undefined) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(20, 0.3, 20));
    slab.position.set(0, withCeilingAt + 0.15, 0);
    meshes.push(slab);
  }
  for (const m of meshes) m.updateMatrixWorld(true);
  return new PhysicsWorld(meshes);
}

const input = (o: Record<string, boolean>) => ({
  forward: false, back: false, left: false, right: false, walk: false, crouch: false, jump: false, defuse: false, ...o,
}) as any;

describe('player crouch/stand', () => {
  it('stays crouched when standing would intersect a low ceiling', () => {
    const w = world(1.5); // crouch (1.3) fits, stand (1.8) does not
    const p = new Player();
    p.spawn(0, 0, 0);
    for (let i = 0; i < 30; i++) p.updateMovement(1 / 60, input({ crouch: true }), w, false);
    expect(p.crouched).toBe(true);
    for (let i = 0; i < 120; i++) p.updateMovement(1 / 60, input({}), w, false);
    expect(p.crouched).toBe(true);
    expect(p.pos.y).toBeGreaterThanOrEqual(-0.001);
    expect(p.pos.y).toBeLessThan(0.05);
  });

  it('stands up normally in open space', () => {
    const w = world();
    const p = new Player();
    p.spawn(0, 0, 0);
    for (let i = 0; i < 10; i++) p.updateMovement(1 / 60, input({ crouch: true }), w, false);
    for (let i = 0; i < 10; i++) p.updateMovement(1 / 60, input({}), w, false);
    expect(p.crouched).toBe(false);
  });

  it('lands on a zero-thickness floor after a long fall without tunnelling', () => {
    const w = world();
    const p = new Player();
    p.spawn(0, 0, 0);
    p.pos.y = 30;
    for (let i = 0; i < 300; i++) p.updateMovement(1 / 60, input({}), w, false);
    expect(p.pos.y).toBeGreaterThanOrEqual(-0.001);
    expect(p.grounded).toBe(true);
  });
});

describe('player weapon slots', () => {
  it('quick switch after buying returns to the previously held weapon', () => {
    const p = new Player();
    p.spawn(0, 0, 0);
    p.money = 5000;
    expect(p.buy('ak')).toBe(true);
    expect(p.currentSlot).toBe('primary');
    p.quickSwitch();
    expect(p.currentSlot).toBe('secondary');
  });

  it('buying applies draw delay and resets spray', () => {
    const p = new Player();
    p.spawn(0, 0, 0);
    p.money = 5000;
    p.shotIndex = 7;
    p.buy('ak');
    expect(p.shotIndex).toBe(0);
    expect(p.fireCooldown).toBeGreaterThan(0);
  });
});
