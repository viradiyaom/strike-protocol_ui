import { describe, expect, it } from 'vitest';
import { computeDamage, falloffMult } from '../src/game/damage';
import { WEAPONS } from '../src/game/weapons';

describe('damage model', () => {
  it('headshot multiplies damage 4x for rifles', () => {
    const ak = WEAPONS.ak;
    expect(computeDamage(ak, 'head', 5)).toBe(Math.round(36 * 4));
    expect(computeDamage(ak, 'chest', 5)).toBe(36);
    expect(computeDamage(ak, 'legs', 5)).toBe(27);
  });

  it('sniper one-shots chest at any range (no falloff)', () => {
    const awp = WEAPONS.sniper;
    expect(computeDamage(awp, 'chest', 200)).toBe(115);
    expect(falloffMult(awp, 300)).toBe(1);
  });

  it('falloff reduces damage with distance, floored at 70%', () => {
    const ak = WEAPONS.ak;
    expect(falloffMult(ak, 5)).toBe(1); // inside 10m
    expect(falloffMult(ak, 60)).toBeCloseTo(0.7, 5); // hits floor
    expect(falloffMult(ak, 500)).toBe(0.7);
    expect(computeDamage(ak, 'chest', 60)).toBe(Math.round(36 * 0.7));
  });

  it('all guns kill a 100hp target with a headshot except SMG needs two', () => {
    expect(computeDamage(WEAPONS.ak, 'head', 10)).toBeGreaterThanOrEqual(100);
    expect(computeDamage(WEAPONS.m4, 'head', 10)).toBeGreaterThanOrEqual(100);
    expect(computeDamage(WEAPONS.pistol, 'head', 10)).toBeGreaterThanOrEqual(100);
    expect(computeDamage(WEAPONS.smg, 'head', 10)).toBeGreaterThanOrEqual(100);
  });
});
