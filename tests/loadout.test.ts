import { describe, expect, it } from 'vitest';
import { BUYABLE, WEAPONS } from '../src/game/weapons';
import { shotsToKill, statRows, WEAPON_BLURB } from '../src/ui/loadout';

describe('buy menu helpers', () => {
  it('every stat is a 0..1 bar and every buyable weapon has a blurb', () => {
    for (const id of BUYABLE) {
      expect(WEAPON_BLURB[id].length).toBeGreaterThan(10);
      for (const row of statRows(WEAPONS[id])) {
        expect(row.value).toBeGreaterThanOrEqual(0);
        expect(row.value).toBeLessThanOrEqual(1);
        expect(row.display.length).toBeGreaterThan(0);
      }
    }
  });

  it('shots to kill matches the damage model', () => {
    expect(shotsToKill(WEAPONS.sniper, 'chest')).toBe(1); // 115 damage
    expect(shotsToKill(WEAPONS.ak, 'head')).toBe(1); // 36 x 4
    expect(shotsToKill(WEAPONS.ak, 'chest')).toBe(3); // 36 x 3 = 108
    expect(shotsToKill(WEAPONS.pistol, 'chest')).toBe(3);
  });

  it('rifles outrank the pistol on damage and the sniper has the best accuracy', () => {
    const v = (id: keyof typeof WEAPONS, key: string) => statRows(WEAPONS[id]).find((r) => r.key === key)!.value;
    expect(v('ak', 'damage')).toBeGreaterThan(v('pistol', 'damage'));
    expect(v('sniper', 'accuracy')).toBeGreaterThan(v('m4', 'accuracy'));
    expect(v('sniper', 'rate')).toBeLessThan(v('smg', 'rate'));
  });
});
