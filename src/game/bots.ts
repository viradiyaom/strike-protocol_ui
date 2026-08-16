import * as THREE from 'three';
import type { HitRegion, Team, WeaponId } from './types';
import { WEAPONS, type WeaponDef } from './weapons';
import { computeDamage } from './damage';
import { findPath, nearestNode, type NavGraph } from './nav';
import { siteAt } from './mapgrid';
import type { PhysicsWorld } from './physics';

export interface Combatant {
  id: string;
  name: string;
  team: Team;
  alive: boolean;
  eyePos(): THREE.Vector3;
  bodyPos(): THREE.Vector3;
  moveSpeed(): number;
}

export interface BotContext {
  physics: PhysicsWorld;
  nav: NavGraph;
  frozen: boolean;
  /** World point the current bomb carrier should head toward (bomb-defuse mode only). */
  bombSiteGoal: { x: number; z: number } | null;
  enemiesOf(team: Team): Combatant[];
  /** Apply damage; source = shooter bot. Returns true if this shot killed. */
  dealDamage(target: Combatant, dmg: number, region: HitRegion, shooter: Bot): boolean;
  onShot(pos: THREE.Vector3, weapon: WeaponId): void;
  onFootstep(pos: THREE.Vector3): void;
  tracer(from: THREE.Vector3, to: THREE.Vector3): void;
  impact(pos: THREE.Vector3, normal: THREE.Vector3): void;
  blood(pos: THREE.Vector3, dir: THREE.Vector3): void;
}

type BotState = 'move' | 'engage' | 'dead';

const RADIUS = 0.35;
const HEIGHT = 1.8;
const EYE = 1.62;

const tmpDir = new THREE.Vector3();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

let botSeq = 0;

export class Bot implements Combatant {
  id: string;
  state: BotState = 'move';
  pos = new THREE.Vector3();
  yaw = 0;
  hp = 100;
  money = 800;
  kills = 0;
  deaths = 0;
  weapon: WeaponDef = WEAPONS.pistol;
  mag = WEAPONS.pistol.magSize;
  reloadTimer = 0;
  hasBomb = false;

  group = new THREE.Group();
  private hitboxes: THREE.Mesh[] = [];

  private path: number[] = [];
  private pathIdx = 0;
  private target: Combatant | null = null;
  private lastSeen = new THREE.Vector3();
  private lostTimer = 0;
  private reactTimer = 0;
  private visionTimer = Math.random() * 0.15;
  private cooldown = 0;
  private burstLeft = 0;
  private strafeTimer = 0;
  private strafeDir = 1;
  private footTimer = 0;
  private deathAnim = 0;

  constructor(public name: string, public team: Team, public skill: number) {
    this.id = `bot_${botSeq++}`;
    this.buildBody();
  }

  get alive() { return this.state !== 'dead'; }
  eyePos() { return tmpA.set(this.pos.x, this.pos.y + EYE, this.pos.z).clone(); }
  bodyPos() { return this.pos.clone().setY(this.pos.y + 1.1); }
  moveSpeed() { return this.state === 'engage' ? this.weapon.moveSpeed * 0.55 : this.weapon.moveSpeed * 0.85; }

  private buildBody() {
    const teamColor = this.team === 'CT' ? 0x3d4f66 : 0x8a6f4a;
    const accent = this.team === 'CT' ? 0x5b7ea8 : 0xb08948;
    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.85, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.9 }),
    );
    legs.position.y = 0.425;
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.58, 0.28),
      new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.85 }),
    );
    torso.position.y = 1.14;
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.3, 0.3),
      new THREE.MeshStandardMaterial({ color: accent, roughness: 0.9 }),
    );
    vest.position.y = 1.2;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.26, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xc9a184, roughness: 0.9 }),
    );
    head.position.y = 1.56;
    const helmet = new THREE.Mesh(
      new THREE.BoxGeometry(0.27, 0.1, 0.27),
      new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.8 }),
    );
    helmet.position.y = 1.71;
    const gun = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.08, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.5, metalness: 0.6 }),
    );
    gun.position.set(0.18, 1.25, -0.3);

    legs.userData = { region: 'legs', bot: this };
    torso.userData = { region: 'chest', bot: this };
    vest.userData = { region: 'chest', bot: this };
    head.userData = { region: 'head', bot: this };
    helmet.userData = { region: 'head', bot: this };

    for (const m of [legs, torso, vest, head, helmet, gun]) {
      m.castShadow = true;
      this.group.add(m);
    }
    this.hitboxes = [head, helmet, torso, vest, legs];
  }

  getHitboxes(): THREE.Mesh[] {
    return this.alive ? this.hitboxes : [];
  }

  spawn(x: number, z: number, yaw: number) {
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.hp = 100;
    this.state = 'move';
    this.target = null;
    this.path = [];
    this.reloadTimer = 0;
    this.mag = this.weapon.magSize;
    this.deathAnim = 0;
    this.group.visible = true;
    this.group.rotation.set(0, yaw, 0);
    this.group.position.copy(this.pos);
  }

  /** Simple auto-buy at round start. */
  autobuy() {
    const rifle = this.team === 'T' ? WEAPONS.ak : WEAPONS.m4;
    if (this.weapon.id === 'pistol' || this.weapon.id === 'knife') {
      if (this.money >= 5500 && Math.random() < 0.25) {
        this.money -= WEAPONS.sniper.price;
        this.weapon = WEAPONS.sniper;
      } else if (this.money >= rifle.price) {
        this.money -= rifle.price;
        this.weapon = rifle;
      } else if (this.money >= WEAPONS.smg.price) {
        this.money -= WEAPONS.smg.price;
        this.weapon = WEAPONS.smg;
      }
    }
    this.mag = this.weapon.magSize;
  }

  takeDamage(dmg: number, dir: THREE.Vector3, ctx: BotContext): boolean {
    if (!this.alive) return false;
    this.hp -= dmg;
    ctx.blood(this.bodyPos(), dir);
    if (this.hp <= 0) {
      this.die();
      return true;
    }
    return false;
  }

  private die() {
    this.state = 'dead';
    this.deaths += 1;
    this.deathAnim = 0.35;
  }

  update(dt: number, ctx: BotContext) {
    if (this.state === 'dead') {
      if (this.deathAnim > 0) {
        this.deathAnim -= dt;
        const t = 1 - Math.max(0, this.deathAnim) / 0.35;
        this.group.rotation.z = (Math.PI / 2) * t;
        this.group.position.y = -0.55 * t * 0.6;
      }
      return;
    }

    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.rotation.set(0, -this.yaw, 0);

    if (ctx.frozen) return;

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) this.mag = this.weapon.magSize;
    }

    // vision scan
    this.visionTimer -= dt;
    if (this.visionTimer <= 0) {
      this.visionTimer = 0.15;
      this.scanForTargets(ctx);
    }

    if (this.state === 'engage') this.updateEngage(dt, ctx);
    else this.updateMove(dt, ctx, this.moveSpeed());
  }

  private facing(): THREE.Vector3 {
    return tmpDir.set(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  private scanForTargets(ctx: BotContext) {
    const myEye = this.eyePos();
    let best: Combatant | null = null;
    let bestD = 75;
    for (const e of ctx.enemiesOf(this.team)) {
      if (!e.alive) continue;
      const d = e.bodyPos().distanceTo(this.pos);
      if (d > bestD) continue;
      // FOV check only when not already engaged (engaged bots track)
      if (this.state !== 'engage') {
        const toTarget = tmpB.copy(e.bodyPos()).sub(this.pos).setY(0).normalize();
        if (toTarget.dot(this.facing()) < 0.1) continue; // ~84° half-angle
      }
      if (!ctx.physics.hasLOS(myEye, e.eyePos())) continue;
      best = e;
      bestD = d;
    }
    if (best) {
      if (this.state !== 'engage' || this.target !== best) {
        if (this.target !== best) this.reactTimer = 0.15 + (1 - this.skill) * 0.4;
        this.state = 'engage';
        this.target = best;
      }
      this.lastSeen.copy(best.bodyPos());
      this.lostTimer = 0;
    } else if (this.state === 'engage') {
      this.lostTimer += 0.15;
      if (this.lostTimer > 2.5 || !this.target || !this.target.alive) {
        // hunt last seen position
        this.state = 'move';
        this.target = null;
        const goal = nearestNode(ctx.nav, this.lastSeen.x, this.lastSeen.z);
        const start = nearestNode(ctx.nav, this.pos.x, this.pos.z);
        this.path = findPath(ctx.nav, start, goal);
        this.pathIdx = 0;
      }
    }
  }

  private updateEngage(dt: number, ctx: BotContext) {
    const target = this.target;
    if (!target || !target.alive) {
      this.state = 'move';
      this.target = null;
      return;
    }
    const tpos = target.bodyPos();
    const dist = tpos.distanceTo(this.bodyPos());

    // face target
    const desiredYaw = Math.atan2(tpos.x - this.pos.x, -(tpos.z - this.pos.z));
    let dy = desiredYaw - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    const turnSpeed = 5 + this.skill * 6;
    this.yaw += THREE.MathUtils.clamp(dy, -turnSpeed * dt, turnSpeed * dt);

    // strafe
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeTimer = 0.5 + Math.random() * 0.9;
      this.strafeDir = Math.random() < 0.5 ? -1 : 1;
      if (Math.random() < 0.25) this.strafeDir = 0; // stand still sometimes
    }
    const fwd = this.facing();
    const side = tmpB.set(-fwd.z, 0, fwd.x);
    const speed = this.moveSpeed();
    const step = tmpA.copy(side).multiplyScalar(this.strafeDir * speed * dt);
    // knife bots charge
    if (this.weapon.id === 'knife' && dist > 1.8) step.addScaledVector(fwd, speed * dt);
    this.pos.add(step);
    ctx.physics.collideCapsule(this.pos, RADIUS, HEIGHT);

    // fire control
    this.cooldown -= dt;
    if (this.reactTimer > 0) {
      this.reactTimer -= dt;
      return;
    }
    if (this.reloadTimer > 0) return;
    if (this.mag <= 0) {
      this.reloadTimer = this.weapon.reloadTime;
      return;
    }
    const aimError = Math.abs(dy);
    if (aimError > 0.15 || this.cooldown > 0) return;
    if (this.weapon.id === 'knife' && dist > this.weapon.range) return;

    this.fireAt(target, dist, ctx);

    if (this.weapon.auto) {
      if (this.burstLeft <= 0) this.burstLeft = 3 + Math.floor(Math.random() * 4);
      this.burstLeft -= 1;
      this.cooldown = this.burstLeft <= 0 ? 0.45 + Math.random() * 0.5 : 60 / this.weapon.fireRateRPM;
    } else {
      this.cooldown = 60 / this.weapon.fireRateRPM + 0.25 + Math.random() * 0.4;
    }
  }

  private fireAt(target: Combatant, dist: number, ctx: BotContext) {
    this.mag -= 1;
    const muzzle = this.bodyPos().addScaledVector(this.facing(), 0.5);
    muzzle.y += 0.25;
    ctx.onShot(muzzle, this.weapon.id);

    // probabilistic hit model
    let chance = (0.18 + this.skill * 0.4) * THREE.MathUtils.clamp(1.5 - dist / 50, 0.3, 1.2);
    if (target.moveSpeed() > 2.5) chance *= 0.75;
    if (this.strafeDir !== 0) chance *= 0.85;
    if (this.weapon.id === 'sniper') chance *= 1.2;
    chance = THREE.MathUtils.clamp(chance, 0.04, 0.85);

    const hit = Math.random() < chance || this.weapon.id === 'knife' && dist < this.weapon.range;
    const targetEye = target.eyePos();

    if (hit) {
      const roll = Math.random();
      const region: HitRegion = roll < 0.12 ? 'head' : roll < 0.62 ? 'chest' : 'legs';
      const dmg = computeDamage(this.weapon, region, dist);
      const to = target.bodyPos();
      if (this.weapon.id !== 'knife') ctx.tracer(muzzle, to);
      const dir = to.clone().sub(muzzle).normalize();
      const killed = ctx.dealDamage(target, dmg, region, this);
      if (killed) {
        this.kills += 1;
        this.state = 'move';
        this.target = null;
      }
      void dir;
    } else if (this.weapon.id !== 'knife') {
      // trace the miss into the world for feedback
      const missTarget = targetEye.clone();
      missTarget.x += (Math.random() - 0.5) * 2.4;
      missTarget.y += (Math.random() - 0.3) * 1.6;
      missTarget.z += (Math.random() - 0.5) * 2.4;
      const dir = missTarget.sub(muzzle).normalize();
      const hitInfo = ctx.physics.raycastHit(muzzle, dir, this.weapon.range);
      const end = hitInfo
        ? hitInfo.point
        : muzzle.clone().addScaledVector(dir, Math.min(40, this.weapon.range));
      ctx.tracer(muzzle, end);
      if (hitInfo && hitInfo.face) ctx.impact(hitInfo.point, hitInfo.face.normal);
    }
  }

  private updateMove(dt: number, ctx: BotContext, speed: number) {
    if (this.hasBomb && siteAt(this.pos.x, this.pos.z)) {
      // reached the plant site — hold position; Game.ts drives the plant timer
      this.footTimer -= dt;
      return;
    }

    if (this.path.length === 0 || this.pathIdx >= this.path.length) {
      let goal: number;
      if (this.hasBomb && ctx.bombSiteGoal) {
        goal = nearestNode(ctx.nav, ctx.bombSiteGoal.x, ctx.bombSiteGoal.z);
      } else {
        // pick a new goal: bias toward enemy territory during combat
        const enemies = ctx.enemiesOf(this.team).filter((e) => e.alive);
        if (enemies.length > 0 && Math.random() < 0.6) {
          const e = enemies[Math.floor(Math.random() * enemies.length)];
          const p = e.bodyPos();
          goal = nearestNode(ctx.nav, p.x + (Math.random() - 0.5) * 16, p.z + (Math.random() - 0.5) * 16);
        } else {
          goal = Math.floor(Math.random() * ctx.nav.nodes.length);
        }
      }
      const start = nearestNode(ctx.nav, this.pos.x, this.pos.z);
      this.path = findPath(ctx.nav, start, goal);
      this.pathIdx = 0;
      if (this.path.length === 0) return;
    }

    const node = ctx.nav.nodes[this.path[this.pathIdx]];
    const dx = node.x - this.pos.x;
    const dz = node.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.8) {
      this.pathIdx += 1;
      return;
    }
    const desiredYaw = Math.atan2(dx, -dz);
    let dy = desiredYaw - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += THREE.MathUtils.clamp(dy, -8 * dt, 8 * dt);

    this.pos.x += (dx / d) * speed * dt;
    this.pos.z += (dz / d) * speed * dt;
    ctx.physics.collideCapsule(this.pos, RADIUS, HEIGHT);

    this.footTimer -= dt;
    if (this.footTimer <= 0) {
      this.footTimer = 0.38;
      ctx.onFootstep(this.pos);
    }
  }
}

export const BOT_NAMES = ['Viper', 'Rook', 'Ghost', 'Havoc', 'Slate', 'Onyx', 'Drift', 'Falcon', 'Nomad', 'Titan'];
