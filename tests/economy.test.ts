import { describe, expect, it } from 'vitest';
import { clampMoney, lossBonus, roundEndMoney, MAX_MONEY, WIN_REWARD } from '../src/game/economy';

describe('economy', () => {
  it('loss bonus escalates and caps', () => {
    expect(lossBonus(1)).toBe(1400);
    expect(lossBonus(2)).toBe(1900);
    expect(lossBonus(3)).toBe(2400);
    expect(lossBonus(4)).toBe(2900);
    expect(lossBonus(5)).toBe(3400);
    expect(lossBonus(9)).toBe(3400); // capped
  });

  it('win pays full reward and resets streak', () => {
    const r = roundEndMoney(1000, true, 3);
    expect(r.money).toBe(1000 + WIN_REWARD);
    expect(r.lossStreak).toBe(0);
  });

  it('loss pays streak bonus and increments streak', () => {
    const r = roundEndMoney(800, false, 0);
    expect(r.money).toBe(800 + 1400);
    expect(r.lossStreak).toBe(1);
    const r2 = roundEndMoney(r.money, false, r.lossStreak);
    expect(r2.money).toBe(r.money + 1900);
    expect(r2.lossStreak).toBe(2);
  });

  it('money never exceeds cap or goes negative', () => {
    expect(roundEndMoney(MAX_MONEY, true, 0).money).toBe(MAX_MONEY);
    expect(clampMoney(-500)).toBe(0);
  });
});
