import { computeDamage } from '../game/damage';
import type { HitRegion, WeaponId } from '../game/types';
import type { WeaponDef } from '../game/weapons';

/** Pure helpers for the buy menu: normalised stat rows and kill maths derived from the weapon table. */

export interface StatRow {
  key: 'damage' | 'rate' | 'mag' | 'accuracy' | 'recoil' | 'mobility';
  label: string;
  /** 0..1 for the bar */
  value: number;
  display: string;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function statRows(def: WeaponDef): StatRow[] {
  const still = def.zoom ? 0.0008 : def.baseSpread; // sniper counts as its scoped spread
  return [
    { key: 'damage', label: 'DAMAGE', value: clamp01(def.damage / 120), display: String(def.damage) },
    { key: 'rate', label: 'FIRE RATE', value: clamp01(def.fireRateRPM / 800), display: `${def.fireRateRPM} RPM` },
    { key: 'mag', label: 'MAGAZINE', value: clamp01(def.magSize / 30), display: Number.isFinite(def.magSize) ? `${def.magSize} / ${def.reserve}` : '—' },
    { key: 'accuracy', label: 'ACCURACY', value: clamp01(1 - still / 0.012), display: `${Math.round(clamp01(1 - still / 0.012) * 100)}` },
    { key: 'recoil', label: 'RECOIL CONTROL', value: clamp01(1 - def.sprayScale / 1.6), display: `${Math.round(clamp01(1 - def.sprayScale / 1.6) * 100)}` },
    { key: 'mobility', label: 'MOBILITY', value: clamp01((def.moveSpeed - 3.5) / 1.7), display: `${def.moveSpeed.toFixed(1)} m/s` },
  ];
}

/** Shots to kill a full-health target with unarmoured hits at point-blank (no distance falloff). */
export function shotsToKill(def: WeaponDef, region: HitRegion, hp = 100): number {
  const dmg = computeDamage(def, region, 10);
  return dmg > 0 ? Math.ceil(hp / dmg) : Infinity;
}

export const WEAPON_BLURB: Record<WeaponId, string> = {
  knife: 'Silent and always with you.',
  pistol: 'Cheap, reliable backup. Accurate in tight bursts.',
  smg: 'Fast fire and quick feet. Deadly up close, weak at range.',
  ak: 'Hits hard but kicks harder. Tap or burst past mid range.',
  m4: 'Controllable all-rounder with a tight spray pattern.',
  sniper: 'One shot to the body. Right-click to scope; slow and loud.',
};
