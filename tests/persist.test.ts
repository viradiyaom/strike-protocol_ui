import { beforeEach, describe, expect, it } from 'vitest';
import { loadHistory, pushMatchRecord, type MatchRecord } from '../src/persist';

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
};

const rec = (n: number): MatchRecord => ({ date: String(n), mode: 'elim5v5', won: true, scoreCT: 8, scoreT: n, kills: 1, deaths: 1 });

describe('match history persistence', () => {
  beforeEach(() => mem.clear());

  it('stays an array across repeated saves (regression: object-spread corrupted it)', () => {
    pushMatchRecord(rec(1));
    pushMatchRecord(rec(2));
    pushMatchRecord(rec(3));
    const h = loadHistory();
    expect(Array.isArray(h)).toBe(true);
    expect(h.map((r) => r.date)).toEqual(['3', '2', '1']);
  });

  it('keeps only the latest 10', () => {
    for (let i = 0; i < 15; i++) pushMatchRecord(rec(i));
    expect(loadHistory()).toHaveLength(10);
  });

  it('survives corrupt storage', () => {
    mem.set('sp_history', '{not json');
    expect(loadHistory()).toEqual([]);
    mem.set('sp_history', '{"0":{}}');
    expect(loadHistory()).toEqual([]);
  });
});
