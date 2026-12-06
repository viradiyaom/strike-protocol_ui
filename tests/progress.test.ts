import { beforeEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, RANKS, achievementStates, dateKey, missionProgress, missionsFor, rankFor, totalXp, kdRatio } from '../src/progress';
import { loadBonusXp, loadDaily, loadLastMode, loadSeen, saveBonusXp, saveDaily, saveLastMode, saveSeen, type LifetimeStats } from '../src/persist';

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
};

const S = (o: Partial<LifetimeStats> = {}): LifetimeStats => ({ kills: 0, deaths: 0, headshots: 0, matches: 0, wins: 0, ...o });

describe('xp and ranks', () => {
  it('xp weights kills, headshots, wins, matches and bonus', () => {
    expect(totalXp(S({ kills: 10, headshots: 2, wins: 1, matches: 3 }), 50)).toBe(100 + 10 + 100 + 60 + 50);
  });

  it('rank thresholds are strictly increasing and start at 0', () => {
    expect(RANKS[0].xp).toBe(0);
    for (let i = 1; i < RANKS.length; i++) expect(RANKS[i].xp).toBeGreaterThan(RANKS[i - 1].xp);
  });

  it('rankFor picks the right rank and progress', () => {
    expect(rankFor(0).rank.name).toBe('RECRUIT');
    const r = rankFor(150);
    expect(r.rank.name).toBe('PRIVATE');
    expect(r.next?.name).toBe('CORPORAL');
    expect(r.toNext).toBe(150);
    expect(r.pct).toBeCloseTo(50 / 200);
    expect(rankFor(299).rank.name).toBe('PRIVATE');
    expect(rankFor(300).rank.name).toBe('CORPORAL');
  });

  it('max rank has full progress and no next', () => {
    const r = rankFor(1_000_000);
    expect(r.index).toBe(RANKS.length - 1);
    expect(r.next).toBeNull();
    expect(r.pct).toBe(1);
    expect(r.toNext).toBe(0);
  });
});

describe('daily missions', () => {
  it('is deterministic per date and gives three distinct stats/groups', () => {
    const a = missionsFor('2026-12-06');
    expect(missionsFor('2026-12-06')).toEqual(a);
    expect(a).toHaveLength(3);
    expect(new Set(a.map((m) => m.id)).size).toBe(3);
  });

  it('rotates across days', () => {
    const sets = new Set<string>();
    for (let d = 1; d <= 28; d++) sets.add(missionsFor(`2026-11-${String(d).padStart(2, '0')}`).map((m) => m.id).join());
    expect(sets.size).toBeGreaterThan(5);
  });

  it('progress counts only what happened since the baseline and caps at the target', () => {
    const m = missionsFor('2026-12-06')[0];
    const base = S({ kills: 40 });
    expect(missionProgress(m, S({ kills: 40 }), base)).toMatchObject({ cur: 0, done: false });
    expect(missionProgress(m, S({ kills: 40 + m.target - 1 }), base).done).toBe(false);
    expect(missionProgress(m, S({ kills: 500 }), base)).toMatchObject({ cur: m.target, done: true });
    expect(missionProgress(m, S({ kills: 10 }), base).cur).toBe(0); // stats can never go negative
  });

  it('dateKey is local YYYY-MM-DD', () => {
    expect(dateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('achievements', () => {
  it('unlock exactly at their target and report capped progress', () => {
    const none = achievementStates(S());
    expect(none.every((a) => !a.unlocked && a.cur === 0)).toBe(true);
    const some = achievementStates(S({ kills: 100, headshots: 9, wins: 1 }));
    const by = Object.fromEntries(some.map((a) => [a.id, a]));
    expect(by.first_blood.unlocked).toBe(true);
    expect(by.centurion.unlocked).toBe(true);
    expect(by.marksman.unlocked).toBe(false);
    expect(by.marksman.cur).toBe(9);
    expect(by.first_win.unlocked).toBe(true);
    expect(by.warlord.cur).toBe(100);
  });

  it('ids are unique', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });

  it('kd ratio handles zero deaths', () => {
    expect(kdRatio(S({ kills: 5 }))).toBe('5.00');
    expect(kdRatio(S({ kills: 3, deaths: 2 }))).toBe('1.50');
  });
});

describe('progression persistence', () => {
  beforeEach(() => mem.clear());

  it('daily baseline is created once per day and survives reloads', () => {
    const d1 = loadDaily('2026-12-06', S({ kills: 7 }));
    expect(d1.base.kills).toBe(7);
    const d2 = loadDaily('2026-12-06', S({ kills: 99 })); // same day: keeps the original baseline
    expect(d2.base.kills).toBe(7);
    const d3 = loadDaily('2026-12-07', S({ kills: 99 })); // new day: re-baselines, claims reset
    expect(d3.base.kills).toBe(99);
    expect(d3.claimed).toEqual([]);
  });

  it('claims persist', () => {
    const d = loadDaily('2026-12-06', S());
    saveDaily({ ...d, claimed: ['k10'] });
    expect(loadDaily('2026-12-06', S()).claimed).toEqual(['k10']);
  });

  it('survives corrupt storage', () => {
    mem.set('sp_daily', '{"date":"2026-12-06","base":5,"claimed":"x"}');
    expect(loadDaily('2026-12-06', S({ kills: 3 })).base.kills).toBe(3);
    mem.set('sp_bonus_xp', '"lots"');
    expect(loadBonusXp()).toBe(0);
    mem.set('sp_seen', '[1,2]');
    expect(loadSeen()).toBeNull();
    mem.set('sp_last_mode', '"bogus"');
    expect(loadLastMode()).toBe('elim5v5');
  });

  it('bonus xp, seen state and last mode round-trip', () => {
    saveBonusXp(120.7);
    expect(loadBonusXp()).toBe(120);
    saveSeen({ ach: ['first_blood'], rank: 2 });
    expect(loadSeen()).toEqual({ ach: ['first_blood'], rank: 2 });
    saveLastMode('bombDefuse');
    expect(loadLastMode()).toBe('bombDefuse');
  });
});

import { careerSummary, relativeDay } from '../src/progress';

const M = (won: boolean, kills: number, mode = 'elim5v5', deaths = 5) => ({ date: '2026-12-06T10:00:00Z', mode, won, kills, deaths });

describe('career summary', () => {
  it('is empty-safe for a new player', () => {
    const c = careerSummary(S(), []);
    expect(c.winRate).toBeNull();
    expect(c.hsRate).toBeNull();
    expect(c.killsPerMatch).toBeNull();
    expect(c.streak).toBeNull();
    expect(c.best).toBeNull();
    expect(c.recent).toEqual([]);
  });

  it('derives rates from lifetime stats', () => {
    const c = careerSummary(S({ kills: 100, headshots: 25, matches: 10, wins: 6 }), []);
    expect(c.winRate).toBeCloseTo(0.6);
    expect(c.hsRate).toBeCloseTo(0.25);
    expect(c.killsPerMatch).toBeCloseTo(10);
  });

  it('streak counts the newest run, recent is oldest-first, best is the top-kill match', () => {
    const history = [M(true, 8), M(true, 15), M(false, 4), M(true, 9)]; // newest first
    const c = careerSummary(S({ matches: 4 }), history);
    expect(c.streak).toEqual({ won: true, count: 2 });
    expect(c.recent.map((m) => m.kills)).toEqual([9, 4, 15, 8]);
    expect(c.best?.kills).toBe(15);
  });

  it('groups the recent record by mode and caps recent at ten', () => {
    const history = Array.from({ length: 12 }, (_, i) => M(i % 2 === 0, i, i < 6 ? 'bombDefuse' : 'solo1v5'));
    const c = careerSummary(S({ matches: 12 }), history);
    expect(c.recent).toHaveLength(10);
    expect(c.byMode.bombDefuse).toEqual({ matches: 6, wins: 3 });
    expect(c.byMode.solo1v5).toEqual({ matches: 6, wins: 3 });
  });

  it('formats relative days', () => {
    const now = new Date(2026, 11, 6, 15, 0);
    expect(relativeDay(new Date(2026, 11, 6, 1, 0).toISOString(), now)).toBe('Today');
    expect(relativeDay(new Date(2026, 11, 5, 23, 0).toISOString(), now)).toBe('Yesterday');
    expect(relativeDay(new Date(2026, 11, 3, 12, 0).toISOString(), now)).toBe('3d ago');
    expect(relativeDay('garbage', now)).toBe('—');
  });
});
