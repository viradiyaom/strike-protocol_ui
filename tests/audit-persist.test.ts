import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, DEFAULT_STATS, loadHistory, loadSettings, loadStats } from '../src/persist';
import { audio } from '../src/game/audio';

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
};

describe('persist validation', () => {
  beforeEach(() => mem.clear());

  it('rejects wrong types and clamps ranges in settings', () => {
    mem.set('sp_settings', JSON.stringify({ sensitivity: 'abc', volume: 50, fov: 5000, extra: 1 }));
    const s = loadSettings();
    expect(s.sensitivity).toBe(DEFAULT_SETTINGS.sensitivity);
    expect(s.volume).toBe(1);
    expect(s.fov).toBe(110);
    expect((s as any).extra).toBeUndefined();
  });

  it('ignores non-object settings JSON', () => {
    mem.set('sp_settings', '[1,2]');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    mem.set('sp_settings', 'null');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('sanitizes stats', () => {
    mem.set('sp_stats', JSON.stringify({ kills: -5, deaths: 'x', headshots: 3.7, matches: null, wins: 2 }));
    const s = loadStats();
    expect(s).toEqual({ ...DEFAULT_STATS, kills: 0, headshots: 3, wins: 2 });
  });

  it('drops malformed history entries', () => {
    mem.set('sp_history', JSON.stringify([{ date: 'x' }, null, 5,
      { date: '2024-01-01', mode: 'elim5v5', won: true, scoreCT: 8, scoreT: 3, kills: 4, deaths: 2 }]));
    const h = loadHistory();
    expect(h).toHaveLength(1);
    expect(h[0].kills).toBe(4);
  });
});

describe('audio volume', () => {
  it('clamps and rejects NaN', () => {
    audio.setVolume(5);
    expect(audio.volume).toBe(1);
    audio.setVolume(-1);
    expect(audio.volume).toBe(0);
    audio.setVolume(0.4);
    audio.setVolume(NaN);
    expect(audio.volume).toBe(0.4);
  });
});
