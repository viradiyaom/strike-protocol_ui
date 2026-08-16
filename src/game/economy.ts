export const START_MONEY = 800;
export const MAX_MONEY = 16000;
export const KILL_REWARD = 300;
export const WIN_REWARD = 3250;
export const LOSS_BONUS_BASE = 1400;
export const LOSS_BONUS_STEP = 500;
export const LOSS_BONUS_CAP = 3400;

export function lossBonus(lossStreak: number): number {
  if (lossStreak <= 0) return 0;
  return Math.min(LOSS_BONUS_BASE + LOSS_BONUS_STEP * (lossStreak - 1), LOSS_BONUS_CAP);
}

export function clampMoney(m: number): number {
  return Math.max(0, Math.min(MAX_MONEY, m));
}

export function roundEndMoney(money: number, won: boolean, lossStreakBefore: number): { money: number; lossStreak: number } {
  if (won) return { money: clampMoney(money + WIN_REWARD), lossStreak: 0 };
  const streak = lossStreakBefore + 1;
  return { money: clampMoney(money + lossBonus(streak)), lossStreak: streak };
}
