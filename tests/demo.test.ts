import { beforeEach, describe, expect, it } from 'vitest';

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
};

import { applyDemo, demoHistory } from '../src/demo';
import { DEFAULT_SETTINGS, loadBonusXp, loadDaily, loadHistory, loadSeen, loadSettings, loadStats, saveSettings, saveStats } from '../src/persist';
import { achievementStates, careerSummary, dateKey, missionProgress, missionsFor, rankFor, totalXp } from '../src/progress';

describe('demo profile', () => {
  beforeEach(() => mem.clear());

  it('does nothing without the flag', () => {
    expect(applyDemo('')).toBe('none');
    expect(loadStats().matches).toBe(0);
  });

  it('fills an empty profile with sample data that looks lived-in', () => {
    expect(applyDemo('?demo')).toBe('seeded');
    const stats = loadStats();
    expect(stats.matches).toBeGreaterThan(10);
    expect(loadHistory()).toHaveLength(10);
    const rank = rankFor(totalXp(stats, loadBonusXp()));
    expect(rank.index).toBeGreaterThanOrEqual(4);
    expect(rank.next).not.toBeNull();
    const ach = achievementStates(stats);
    expect(ach.filter((a) => a.unlocked).length).toBeGreaterThanOrEqual(4);
    expect(ach.some((a) => !a.unlocked && a.cur > 0)).toBe(true); // something in progress
    const c = careerSummary(stats, loadHistory());
    expect(c.byMode.elim5v5.matches).toBeGreaterThan(0);
    expect(c.byMode.bombDefuse.matches).toBeGreaterThan(0);
    expect(c.byMode.solo1v5.matches).toBeGreaterThan(0);
    expect(c.recent.some((m) => m.won) && c.recent.some((m) => !m.won)).toBe(true);
  });

  it("never overwrites real progress unless forced", () => {
    saveStats({ kills: 3, deaths: 1, headshots: 0, matches: 1, wins: 1 });
    expect(applyDemo('?demo')).toBe('kept');
    expect(loadStats().kills).toBe(3);
    expect(applyDemo('?demo=force')).toBe('forced');
    expect(loadStats().kills).toBe(187);
  });

  it('clear wipes progression but keeps settings', () => {
    saveSettings({ ...DEFAULT_SETTINGS, sensitivity: 2, volume: 0.3, fov: 90 });
    applyDemo('?demo');
    expect(applyDemo('?demo=clear')).toBe('cleared');
    expect(loadStats().matches).toBe(0);
    expect(loadHistory()).toEqual([]);
    expect(loadSettings().sensitivity).toBe(2);
  });

  it("today's orders start part-way done and the unlock toasts are pre-seen", () => {
    applyDemo('?demo');
    const now = new Date();
    const daily = loadDaily(dateKey(now), loadStats());
    const stats = loadStats();
    const progress = missionsFor(daily.date).map((m) => missionProgress(m, stats, daily.base));
    expect(progress.some((p) => p.cur > 0)).toBe(true);
    expect(loadSeen()?.ach.length).toBeGreaterThan(0);
  });

  it('history is newest first with realistic dates', () => {
    const h = demoHistory(Date.UTC(2026, 11, 6));
    expect(new Date(h[0].date).getTime()).toBeGreaterThan(new Date(h[9].date).getTime());
  });
});
