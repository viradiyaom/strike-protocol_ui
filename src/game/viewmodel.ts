import * as THREE from 'three';
import type { WeaponId } from './types';

const metal = () => new THREE.MeshStandardMaterial({ color: 0x2e2e33, roughness: 0.45, metalness: 0.8 });
const polymer = () => new THREE.MeshStandardMaterial({ color: 0x1c1c1f, roughness: 0.8, metalness: 0.1 });
const wood = () => new THREE.MeshStandardMaterial({ color: 0x6e4a26, roughness: 0.7, metalness: 0 });
const steel = () => new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.3, metalness: 0.9 });

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function cyl(r: number, len: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

/** Procedural first-person weapon models. -Z is forward (toward muzzle). */
function buildModel(id: WeaponId): { group: THREE.Group; muzzleZ: number } {
  const g = new THREE.Group();
  switch (id) {
    case 'knife': {
      const blade = box(0.012, 0.045, 0.22, steel(), 0, 0.02, -0.16);
      blade.rotation.x = -0.05;
      g.add(blade);
      g.add(box(0.03, 0.035, 0.1, polymer(), 0, 0, 0));
      return { group: g, muzzleZ: -0.3 };
    }
    case 'pistol': {
      g.add(box(0.045, 0.07, 0.19, metal(), 0, 0.02, -0.06)); // slide
      g.add(cyl(0.012, 0.06, steel(), 0, 0.025, -0.18)); // barrel tip
      g.add(box(0.04, 0.1, 0.05, polymer(), 0, -0.055, 0.02)); // grip
      g.add(box(0.035, 0.04, 0.03, polymer(), 0, -0.02, -0.04)); // trigger guard
      return { group: g, muzzleZ: -0.22 };
    }
    case 'smg': {
      g.add(box(0.05, 0.08, 0.32, polymer(), 0, 0, -0.08));
      g.add(cyl(0.014, 0.12, metal(), 0, 0.01, -0.3));
      g.add(box(0.035, 0.16, 0.05, metal(), 0, -0.1, -0.02)); // long mag
      g.add(box(0.04, 0.09, 0.05, polymer(), 0, -0.06, 0.08)); // grip
      g.add(box(0.04, 0.03, 0.14, polymer(), 0, 0.055, 0.02)); // top rail
      return { group: g, muzzleZ: -0.38 };
    }
    case 'ak': {
      g.add(box(0.05, 0.07, 0.34, metal(), 0, 0.01, -0.1));
      g.add(box(0.045, 0.05, 0.16, wood(), 0, 0.005, -0.3)); // handguard
      g.add(cyl(0.012, 0.14, metal(), 0, 0.02, -0.44));
      const mag = box(0.035, 0.14, 0.06, metal(), 0, -0.09, -0.02);
      mag.rotation.x = 0.35; // curved-mag slant
      g.add(mag);
      g.add(box(0.04, 0.08, 0.05, wood(), 0, -0.055, 0.08));
      g.add(box(0.045, 0.05, 0.12, wood(), 0, 0.0, 0.16)); // stock start
      return { group: g, muzzleZ: -0.52 };
    }
    case 'm4': {
      g.add(box(0.05, 0.07, 0.36, polymer(), 0, 0.01, -0.12));
      g.add(cyl(0.011, 0.16, metal(), 0, 0.02, -0.46));
      g.add(box(0.04, 0.045, 0.05, metal(), 0, 0.065, -0.05)); // carry handle / sight
      g.add(box(0.032, 0.13, 0.05, metal(), 0, -0.085, -0.04)); // straight mag
      g.add(box(0.04, 0.08, 0.05, polymer(), 0, -0.055, 0.08));
      g.add(box(0.045, 0.055, 0.1, polymer(), 0, 0.005, 0.17));
      return { group: g, muzzleZ: -0.56 };
    }
    case 'sniper': {
      g.add(box(0.05, 0.07, 0.44, polymer(), 0, 0, -0.16));
      g.add(cyl(0.013, 0.3, metal(), 0, 0.015, -0.56));
      g.add(cyl(0.028, 0.16, metal(), 0, 0.075, -0.1)); // scope tube
      g.add(box(0.03, 0.11, 0.05, metal(), 0, -0.08, -0.06));
      g.add(box(0.045, 0.09, 0.14, wood(), 0, -0.01, 0.12));
      return { group: g, muzzleZ: -0.72 };
    }
  }
}

/** First-person viewmodel: weapon mesh anchored to camera with bob/recoil/reload animation. */
export class ViewModel {
  root = new THREE.Group();
  private models = new Map<WeaponId, { group: THREE.Group; muzzleZ: number }>();
  private current: WeaponId = 'pistol';
  private bobPhase = 0;
  private recoil = 0;
  private reloadAnim = 0;
  private reloadDur = 1;
  private swapAnim = 0;
  private flash: THREE.Mesh;
  private flashTimer = 0;

  constructor(camera: THREE.Camera) {
    camera.add(this.root);
    this.root.position.set(0.26, -0.26, -0.52);
    this.root.scale.setScalar(0.62);
    const ids: WeaponId[] = ['knife', 'pistol', 'smg', 'ak', 'm4', 'sniper'];
    for (const id of ids) {
      const m = buildModel(id);
      m.group.visible = false;
      m.group.traverse((o) => {
        o.frustumCulled = false;
        if (o instanceof THREE.Mesh) o.renderOrder = 999;
      });
      this.root.add(m.group);
      this.models.set(id, m);
    }
    this.models.get('pistol')!.group.visible = true;

    this.flash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0, depthTest: false, side: THREE.DoubleSide }),
    );
    this.flash.renderOrder = 1000;
    this.root.add(this.flash);
  }

  setWeapon(id: WeaponId) {
    if (id === this.current) return;
    this.models.get(this.current)!.group.visible = false;
    this.models.get(id)!.group.visible = true;
    this.current = id;
    this.swapAnim = 0.25;
  }

  setVisible(v: boolean) {
    this.root.visible = v;
  }

  kick(scale: number) {
    this.recoil = Math.min(1, this.recoil + 0.5 * scale);
    const m = this.models.get(this.current)!;
    this.flash.position.set(0, 0.02, m.muzzleZ - 0.02);
    this.flash.rotation.z = Math.random() * Math.PI;
    (this.flash.material as THREE.MeshBasicMaterial).opacity = 0.9;
    this.flashTimer = 0.04;
  }

  startReload(duration: number) {
    this.reloadDur = duration;
    this.reloadAnim = duration;
  }

  cancelReload() {
    this.reloadAnim = 0;
  }

  /** World position of the muzzle (for tracer origin). */
  muzzleWorld(out: THREE.Vector3): THREE.Vector3 {
    const m = this.models.get(this.current)!;
    out.set(0, 0.02, m.muzzleZ);
    return this.root.localToWorld(out);
  }

  update(dt: number, speedFrac: number, grounded: boolean) {
    this.bobPhase += dt * (4 + speedFrac * 8);
    const bobAmt = grounded ? speedFrac * 0.012 : 0;
    const bobX = Math.sin(this.bobPhase) * bobAmt;
    const bobY = Math.abs(Math.cos(this.bobPhase)) * bobAmt;

    this.recoil = Math.max(0, this.recoil - dt * 5);
    const kickZ = this.recoil * 0.06;
    const kickRot = this.recoil * 0.25;

    let reloadY = 0;
    let reloadRot = 0;
    if (this.reloadAnim > 0) {
      this.reloadAnim -= dt;
      const t = 1 - Math.max(0, this.reloadAnim) / this.reloadDur; // 0..1
      const dip = Math.sin(Math.min(t, 1) * Math.PI); // down and back up
      reloadY = -dip * 0.13;
      reloadRot = dip * 0.7;
    }

    let swapY = 0;
    if (this.swapAnim > 0) {
      this.swapAnim -= dt;
      swapY = -(this.swapAnim / 0.25) * 0.15;
    }

    this.root.position.set(0.26 + bobX, -0.26 + bobY + reloadY + swapY, -0.52 + kickZ);
    this.root.rotation.set(-kickRot * 0.4 + reloadRot, 0, bobX * 0.5);

    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) (this.flash.material as THREE.MeshBasicMaterial).opacity = 0;
    }
  }
}
