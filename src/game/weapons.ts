import type { WeaponId } from './types';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  price: number;
  slot: 'primary' | 'secondary' | 'melee';
  damage: number;
  headshotMult: number;
  legMult: number;
  fireRateRPM: number;
  magSize: number;
  reserve: number;
  reloadTime: number; // seconds
  moveSpeed: number; // m/s while equipped
  baseSpread: number; // radians, standing still
  moveSpreadMult: number; // extra spread scale at full speed
  auto: boolean;
  falloff: boolean;
  zoom: boolean;
  range: number; // max hitscan range (melee = short)
  sprayScale: number; // magnitude of spray pattern
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  knife: {
    id: 'knife', name: 'Knife', price: 0, slot: 'melee',
    damage: 55, headshotMult: 1.5, legMult: 1, fireRateRPM: 120,
    magSize: Infinity, reserve: Infinity, reloadTime: 0,
    moveSpeed: 5.2, baseSpread: 0, moveSpreadMult: 0, auto: false,
    falloff: false, zoom: false, range: 2.2, sprayScale: 0,
  },
  pistol: {
    id: 'pistol', name: 'P-9 Sidearm', price: 200, slot: 'secondary',
    damage: 34, headshotMult: 4, legMult: 0.75, fireRateRPM: 360,
    magSize: 12, reserve: 36, reloadTime: 1.9,
    moveSpeed: 4.8, baseSpread: 0.006, moveSpreadMult: 4, auto: false,
    falloff: true, zoom: false, range: 300, sprayScale: 0.6,
  },
  smg: {
    id: 'smg', name: 'MX-9 SMG', price: 1250, slot: 'primary',
    damage: 26, headshotMult: 4, legMult: 0.75, fireRateRPM: 800,
    magSize: 30, reserve: 90, reloadTime: 2.1,
    moveSpeed: 4.7, baseSpread: 0.009, moveSpreadMult: 2.2, auto: true,
    falloff: true, zoom: false, range: 300, sprayScale: 0.8,
  },
  ak: {
    id: 'ak', name: 'AK-74 Rifle', price: 2700, slot: 'primary',
    damage: 36, headshotMult: 4, legMult: 0.75, fireRateRPM: 600,
    magSize: 30, reserve: 90, reloadTime: 2.4,
    moveSpeed: 4.3, baseSpread: 0.005, moveSpreadMult: 5, auto: true,
    falloff: true, zoom: false, range: 500, sprayScale: 1.35,
  },
  m4: {
    id: 'm4', name: 'M4 Carbine', price: 3100, slot: 'primary',
    damage: 33, headshotMult: 4, legMult: 0.75, fireRateRPM: 660,
    magSize: 30, reserve: 90, reloadTime: 2.3,
    moveSpeed: 4.4, baseSpread: 0.0045, moveSpreadMult: 5, auto: true,
    falloff: true, zoom: false, range: 500, sprayScale: 1.1,
  },
  sniper: {
    id: 'sniper', name: 'AWM Sniper', price: 4750, slot: 'primary',
    damage: 115, headshotMult: 2, legMult: 0.85, fireRateRPM: 41,
    magSize: 5, reserve: 30, reloadTime: 3.6,
    moveSpeed: 4.1, baseSpread: 0.08, moveSpreadMult: 2, auto: false,
    falloff: false, zoom: true, range: 800, sprayScale: 0,
  },
};

export const BUYABLE: WeaponId[] = ['pistol', 'smg', 'ak', 'm4', 'sniper'];

/**
 * Deterministic spray pattern: shot i -> angular offset (yaw, pitch) in radians.
 * First shots accurate, then vertical climb, then horizontal zigzag wander.
 */
export function sprayOffset(def: WeaponDef, shotIndex: number): { yaw: number; pitch: number } {
  if (def.sprayScale === 0 || shotIndex <= 0) return { yaw: 0, pitch: 0 };
  const i = shotIndex;
  const s = def.sprayScale;
  // vertical climb: ramps in after 2 shots, saturates around shot 10
  const climb = Math.min(1, Math.max(0, i - 2) / 8);
  const pitch = -0.055 * s * climb; // negative = kick up
  // horizontal zigzag begins once climb saturates
  const wanderAmt = Math.min(1, Math.max(0, i - 8) / 6);
  const yaw = 0.03 * s * wanderAmt * Math.sin(i * 0.9);
  return { yaw, pitch };
}

/** Effective spread (radians) given movement speed fraction [0..1] and crouch. */
export function effectiveSpread(def: WeaponDef, speedFrac: number, crouched: boolean, scoped: boolean): number {
  if (def.zoom) {
    // sniper: laser accurate scoped+still, terrible otherwise
    const base = scoped ? 0.0008 : def.baseSpread;
    return base * (1 + speedFrac * def.moveSpreadMult) * (crouched ? 0.7 : 1);
  }
  return def.baseSpread * (1 + speedFrac * def.moveSpreadMult) * (crouched ? 0.6 : 1);
}
