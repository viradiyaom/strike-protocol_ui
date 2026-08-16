import { describe, expect, it } from 'vitest';
import { Match } from '../src/game/round';

const cfg = { roundsToWin: 2, buyTime: 1, roundTime: 5, endTime: 1 };

function drain(m: Match, dt: number, aliveCT: number, aliveT: number) {
  return m.update(dt, aliveCT, aliveT);
}

describe('match state machine', () => {
  it('buy -> live after buy time', () => {
    const m = new Match(cfg);
    expect(m.phase).toBe('buy');
    const ev = drain(m, 1.1, 5, 5);
    expect(m.phase).toBe('live');
    expect(ev.some((e) => e.type === 'live')).toBe(true);
  });

  it('team elimination ends round and scores winner', () => {
    const m = new Match(cfg);
    drain(m, 1.1, 5, 5); // -> live
    const ev = drain(m, 0.1, 5, 0); // T wiped
    expect(m.phase).toBe('roundEnd');
    expect(m.score.CT).toBe(1);
    expect(ev[0]).toMatchObject({ type: 'roundEnd', winner: 'CT', reason: 'elimination' });
  });

  it('timeout awards round to CT (defenders)', () => {
    const m = new Match(cfg);
    drain(m, 1.1, 5, 5);
    const ev = drain(m, 5.1, 5, 5);
    expect(ev[0]).toMatchObject({ type: 'roundEnd', winner: 'CT', reason: 'timeout' });
  });

  it('reaching roundsToWin ends the match', () => {
    const m = new Match(cfg);
    drain(m, 1.1, 5, 5);
    drain(m, 0.1, 5, 0); // CT wins round 1
    drain(m, 1.1, 5, 5); // roundEnd timer -> next round buy
    expect(m.phase).toBe('buy');
    expect(m.round).toBe(2);
    drain(m, 1.1, 5, 5); // live
    drain(m, 0.1, 5, 0); // CT wins round 2 = match
    const ev = drain(m, 1.1, 5, 5);
    expect(m.phase).toBe('matchEnd');
    expect(ev[0]).toMatchObject({ type: 'matchEnd', winner: 'CT' });
  });

  it('tracks loss streaks per team', () => {
    const m = new Match({ ...cfg, roundsToWin: 10 });
    drain(m, 1.1, 5, 5);
    drain(m, 0.1, 5, 0); // T loses
    expect(m.lossStreak.T).toBe(1);
    expect(m.lossStreak.CT).toBe(0);
    drain(m, 1.1, 5, 5); // -> buy round 2
    drain(m, 1.1, 5, 5); // -> live
    drain(m, 0.1, 0, 5); // CT loses
    expect(m.lossStreak.T).toBe(0);
    expect(m.lossStreak.CT).toBe(1);
  });
});
