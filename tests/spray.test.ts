import { describe, expect, it } from 'vitest';
import { WEAPONS, effectiveSpread, sprayOffset } from '../src/game/weapons';

describe('spray pattern', () => {
  it('is deterministic: same shot index gives same offset', () => {
    const ak = WEAPONS.ak;
    for (let i = 0; i < 30; i++) {
      const a = sprayOffset(ak, i);
      const b = sprayOffset(ak, i);
      expect(a.yaw).toBe(b.yaw);
      expect(a.pitch).toBe(b.pitch);
    }
  });

  it('first shot has no offset', () => {
    expect(sprayOffset(WEAPONS.ak, 0)).toEqual({ yaw: 0, pitch: 0 });
  });

  it('climbs vertically as spray continues', () => {
    const ak = WEAPONS.ak;
    const early = Math.abs(sprayOffset(ak, 3).pitch);
    const late = Math.abs(sprayOffset(ak, 12).pitch);
    expect(late).toBeGreaterThan(early);
  });

  it('moving increases spread; crouching decreases it', () => {
    const ak = WEAPONS.ak;
    const still = effectiveSpread(ak, 0, false, false);
    const moving = effectiveSpread(ak, 1, false, false);
    const crouched = effectiveSpread(ak, 0, true, false);
    expect(moving).toBeGreaterThan(still);
    expect(crouched).toBeLessThan(still);
  });

  it('sniper is accurate scoped, terrible unscoped', () => {
    const awp = WEAPONS.sniper;
    expect(effectiveSpread(awp, 0, false, true)).toBeLessThan(0.002);
    expect(effectiveSpread(awp, 0, false, false)).toBeGreaterThan(0.05);
  });
});
