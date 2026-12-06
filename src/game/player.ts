import * as THREE from 'three';
import type { Team, WeaponId } from './types';
import { WEAPONS, type WeaponDef } from './weapons';
import type { Combatant } from './bots';
import type { Input } from './input';
import type { PhysicsWorld } from './physics';
import { START_MONEY } from './economy';

const RADIUS = 0.35;
const HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.3;
const EYE_RATIO = 0.9;
const GRAVITY = 22;
const JUMP_V = 7.5;
const TERMINAL_V = 40;

export interface WeaponState {
  def: WeaponDef;
  mag: number;
  reserve: number;
}

export type SlotName = 'primary' | 'secondary' | 'melee';

export class Player implements Combatant {
  id = 'player';
  name = 'You';
  team: Team = 'CT';

  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  crouched = false;
  grounded = true;

  hp = 100;
  money = START_MONEY;
  kills = 0;
  deaths = 0;
  headshots = 0;

  slots: Record<SlotName, WeaponState | null> = {
    primary: null,
    secondary: { def: WEAPONS.pistol, mag: WEAPONS.pistol.magSize, reserve: WEAPONS.pistol.reserve },
    melee: { def: WEAPONS.knife, mag: Infinity, reserve: Infinity },
  };
  currentSlot: SlotName = 'secondary';
  private lastSlot: SlotName = 'melee';

  reloadTimer = 0;
  fireCooldown = 0;
  shotIndex = 0;
  sprayReset = 0;
  scoped = false;

  get alive() { return this.hp > 0; }
  get current(): WeaponState { return this.slots[this.currentSlot] ?? this.slots.melee!; }
  get height() { return this.crouched ? CROUCH_HEIGHT : HEIGHT; }
  get eyeY() { return this.pos.y + this.height * EYE_RATIO; }

  eyePos() { return new THREE.Vector3(this.pos.x, this.eyeY, this.pos.z); }
  bodyPos() { return new THREE.Vector3(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z); }
  moveSpeed() { return Math.hypot(this.vel.x, this.vel.z); }

  spawn(x: number, z: number, yaw: number) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.hp = 100;
    this.scoped = false;
    this.crouched = false;
    this.grounded = true;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.shotIndex = 0;
    this.sprayReset = 0;
    // refill all held weapons
    for (const s of ['primary', 'secondary'] as const) {
      const w = this.slots[s];
      if (w) { w.mag = w.def.magSize; w.reserve = w.def.reserve; }
    }
    this.currentSlot = this.slots.primary ? 'primary' : 'secondary';
    this.lastSlot = 'melee';
  }

  onDeath() {
    this.deaths += 1;
    this.slots.primary = null; // guns drop on death
    this.scoped = false;
  }

  buy(id: WeaponId): boolean {
    const def = WEAPONS[id];
    if (def.price > this.money) return false;
    if (def.slot === 'melee') return false;
    const existing = this.slots[def.slot];
    if (existing && existing.def.id === id) return false; // already own
    this.money -= def.price;
    this.slots[def.slot] = { def, mag: def.magSize, reserve: def.reserve };
    if (def.slot !== this.currentSlot) this.lastSlot = this.currentSlot;
    this.currentSlot = def.slot;
    this.reloadTimer = 0;
    this.scoped = false;
    this.shotIndex = 0;
    this.fireCooldown = Math.max(this.fireCooldown, 0.25); // draw time
    return true;
  }

  equip(slot: SlotName) {
    if (!this.slots[slot] || slot === this.currentSlot) return;
    this.lastSlot = this.currentSlot;
    this.currentSlot = slot;
    this.reloadTimer = 0;
    this.scoped = false;
    this.shotIndex = 0;
    this.fireCooldown = Math.max(this.fireCooldown, 0.25); // draw time
  }

  quickSwitch() {
    this.equip(this.lastSlot);
  }

  startReload(): boolean {
    const w = this.current;
    if (this.reloadTimer > 0 || w.def.slot === 'melee') return false;
    if (w.mag >= w.def.magSize || w.reserve <= 0) return false;
    this.reloadTimer = w.def.reloadTime;
    this.scoped = false;
    return true;
  }

  /** Returns true when the weapon can fire this tick. */
  canFire(): boolean {
    const w = this.current;
    return this.alive && this.fireCooldown <= 0 && this.reloadTimer <= 0 && (w.def.slot === 'melee' || w.mag > 0);
  }

  onFired() {
    const w = this.current;
    if (w.def.slot !== 'melee') w.mag -= 1;
    this.fireCooldown = 60 / w.def.fireRateRPM;
    this.shotIndex += 1;
    this.sprayReset = 0.35;
  }

  finishReloadIfDue(dt: number): boolean {
    if (this.reloadTimer <= 0) return false;
    this.reloadTimer -= dt;
    if (this.reloadTimer <= 0) {
      const w = this.current;
      const need = w.def.magSize - w.mag;
      const take = Math.min(need, w.reserve);
      w.mag += take;
      w.reserve -= take;
      return true;
    }
    return false;
  }

  applyLook(dx: number, dy: number, sensitivity: number) {
    const scale = 0.0022 * sensitivity * (this.scoped ? 0.4 : 1);
    this.yaw -= dx * scale;
    this.pitch -= dy * scale;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
  }

  updateMovement(dt: number, input: Input, physics: PhysicsWorld, frozen: boolean) {
    const wantCrouch = input.crouch && this.alive;
    // don't stand up into a low ceiling / crate: stay crouched until there is room
    if (!wantCrouch && this.crouched && physics.overlapsCapsule(this.pos, RADIUS, HEIGHT)) {
      this.crouched = true;
    } else {
      this.crouched = wantCrouch;
    }
    const w = this.current;
    let speed = w.def.moveSpeed;
    if (input.walk) speed *= 0.5;
    if (this.crouched) speed *= 0.55;
    if (this.scoped) speed *= 0.6;

    let wishX = 0, wishZ = 0;
    if (this.alive && !frozen) {
      if (input.forward) wishZ -= 1;
      if (input.back) wishZ += 1;
      if (input.left) wishX -= 1;
      if (input.right) wishX += 1;
    }
    const len = Math.hypot(wishX, wishZ);
    if (len > 0) { wishX /= len; wishZ /= len; }
    // rotate wish dir by yaw
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const dirX = wishX * cos + wishZ * sin;
    const dirZ = -wishX * sin + wishZ * cos;

    if (this.grounded) {
      this.vel.x = dirX * speed;
      this.vel.z = dirZ * speed;
      if (input.jump && this.alive && !frozen) {
        this.vel.y = JUMP_V;
        this.grounded = false;
      }
    } else {
      // limited air control
      this.vel.x += dirX * speed * 2 * dt;
      this.vel.z += dirZ * speed * 2 * dt;
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs > speed) {
        this.vel.x *= speed / hs;
        this.vel.z *= speed / hs;
      }
    }
    this.vel.y = Math.max(-TERMINAL_V, this.vel.y - GRAVITY * dt);

    this.pos.addScaledVector(this.vel, dt);
    const res = physics.collideCapsule(this.pos, RADIUS, this.height);
    this.grounded = res.grounded && this.vel.y <= 0.01;
    if (this.grounded) this.vel.y = Math.max(0, this.vel.y);
    // clip velocity against wall/ceiling normals so we don't keep driving into
    // geometry each tick (which reads as sticking/juddering when strafing walls)
    if (res.normal && res.normal.y <= 0.35) {
      const n = res.normal;
      const into = this.vel.x * n.x + this.vel.y * n.y + this.vel.z * n.z;
      if (into < 0) {
        this.vel.x -= into * n.x;
        this.vel.y -= into * n.y;
        this.vel.z -= into * n.z;
      }
    }

    this.fireCooldown -= dt;
    this.sprayReset -= dt;
    if (this.sprayReset <= 0) this.shotIndex = 0;
  }
}
