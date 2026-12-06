import * as THREE from 'three';

const MAX_PARTICLES = 400;
const MAX_TRACERS = 24;
const MAX_DECALS = 60;

interface Particle {
  alive: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface Tracer {
  alive: boolean;
  line: THREE.Line;
  life: number;
}

/** Pooled visual effects: tracers, impact/blood particles, bullet decals, muzzle light. */
export class FxManager {
  private particles: Particle[] = [];
  private points: THREE.Points;
  private posAttr: THREE.BufferAttribute;
  private colAttr: THREE.BufferAttribute;
  private tracers: Tracer[] = [];
  private decals: THREE.Mesh[] = [];
  private decalIdx = 0;
  muzzleLight: THREE.PointLight;
  private muzzleTimer = 0;

  constructor(private scene: THREE.Scene) {
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3);
    this.colAttr = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('color', this.colAttr);
    const mat = new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({ alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, maxLife: 1, color: new THREE.Color() });
    }

    const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.9 });
    for (let i = 0; i < MAX_TRACERS; i++) {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(g, tracerMat.clone());
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      this.tracers.push({ alive: false, line, life: 0 });
    }

    const decalGeo = new THREE.CircleGeometry(0.06, 8);
    const decalMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (let i = 0; i < MAX_DECALS; i++) {
      const m = new THREE.Mesh(decalGeo, decalMat);
      m.visible = false;
      this.scene.add(m);
      this.decals.push(m);
    }

    this.muzzleLight = new THREE.PointLight(0xffc060, 0, 8, 2);
    scene.add(this.muzzleLight);
  }

  spawnBurst(pos: THREE.Vector3, normal: THREE.Vector3, color: number, count: number, speed: number) {
    const c = new THREE.Color(color);
    let spawned = 0;
    for (const p of this.particles) {
      if (spawned >= count) break;
      if (p.alive) continue;
      p.alive = true;
      p.pos.copy(pos);
      p.vel.set((Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2)
        .addScaledVector(normal, 1.5)
        .normalize()
        .multiplyScalar(speed * (0.5 + Math.random() * 0.8));
      p.maxLife = p.life = 0.3 + Math.random() * 0.3;
      p.color.copy(c);
      spawned++;
    }
  }

  impact(pos: THREE.Vector3, normal: THREE.Vector3) {
    this.spawnBurst(pos, normal, 0xd8c090, 8, 3.5);
    // decal
    const d = this.decals[this.decalIdx];
    this.decalIdx = (this.decalIdx + 1) % MAX_DECALS;
    d.position.copy(pos).addScaledVector(normal, 0.01);
    d.lookAt(pos.clone().add(normal));
    d.visible = true;
  }

  blood(pos: THREE.Vector3, dir: THREE.Vector3) {
    this.spawnBurst(pos, dir.clone().negate(), 0x8a1010, 12, 2.5);
  }

  tracer(from: THREE.Vector3, to: THREE.Vector3) {
    for (const t of this.tracers) {
      if (t.alive) continue;
      t.alive = true;
      t.life = 0.07;
      const attr = t.line.geometry.attributes.position as THREE.BufferAttribute;
      attr.setXYZ(0, from.x, from.y, from.z);
      attr.setXYZ(1, to.x, to.y, to.z);
      attr.needsUpdate = true;
      t.line.visible = true;
      (t.line.material as THREE.LineBasicMaterial).opacity = 0.85;
      return;
    }
  }

  muzzleFlash(pos: THREE.Vector3) {
    this.muzzleLight.position.copy(pos);
    this.muzzleLight.intensity = 6;
    this.muzzleTimer = 0.045;
  }

  update(dt: number) {
    // particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (p.alive) {
        p.life -= dt;
        if (p.life <= 0) {
          p.alive = false;
        } else {
          p.vel.y -= 9.8 * dt;
          p.pos.addScaledVector(p.vel, dt);
        }
      }
      if (p.alive) {
        this.posAttr.setXYZ(i, p.pos.x, p.pos.y, p.pos.z);
        this.colAttr.setXYZ(i, p.color.r, p.color.g, p.color.b);
      } else {
        this.posAttr.setXYZ(i, 0, -100, 0);
      }
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;

    for (const t of this.tracers) {
      if (!t.alive) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.alive = false;
        t.line.visible = false;
      } else {
        (t.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, t.life / 0.07) * 0.85;
      }
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) this.muzzleLight.intensity = 0;
    }
  }

  /** Hide all bullet decals (call on round/match reset). */
  clearDecals() {
    for (const d of this.decals) d.visible = false;
    this.decalIdx = 0;
  }

  dispose() {
    this.scene.remove(this.points, this.muzzleLight);
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
      (t.line.material as THREE.Material).dispose();
    }
    for (const d of this.decals) this.scene.remove(d);
    this.decals[0]?.geometry.dispose();
    (this.decals[0]?.material as THREE.Material | undefined)?.dispose();
  }
}
