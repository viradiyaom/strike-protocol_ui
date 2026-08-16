import type { HitRegion } from './types';
import type { WeaponDef } from './weapons';

/** Distance falloff: full damage to 10m, then linear decay, floor at 70%. */
export function falloffMult(def: WeaponDef, distance: number): number {
  if (!def.falloff) return 1;
  return Math.max(0.7, 1 - 0.006 * Math.max(0, distance - 10));
}

export function regionMult(def: WeaponDef, region: HitRegion): number {
  switch (region) {
    case 'head': return def.headshotMult;
    case 'chest': return 1;
    case 'legs': return def.legMult;
  }
}

export function computeDamage(def: WeaponDef, region: HitRegion, distance: number): number {
  return Math.round(def.damage * regionMult(def, region) * falloffMult(def, distance));
}
