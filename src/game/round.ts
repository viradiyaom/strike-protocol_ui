import type { Team } from './types';

export type Phase = 'buy' | 'live' | 'roundEnd' | 'matchEnd';

export interface MatchConfig {
  roundsToWin: number;
  buyTime: number;
  roundTime: number;
  endTime: number;
}

export const DEFAULT_MATCH: MatchConfig = {
  roundsToWin: 8,
  buyTime: 12,
  roundTime: 105,
  endTime: 4,
};

export type RoundEndReason = 'elimination' | 'timeout' | 'bombExplode' | 'bombDefuse';

export type MatchEvent =
  | { type: 'roundStart'; round: number }
  | { type: 'live' }
  | { type: 'roundEnd'; winner: Team; reason: RoundEndReason }
  | { type: 'matchEnd'; winner: Team };

/**
 * Pure round/match state machine. Owner calls update(dt, aliveCT, aliveT)
 * every tick and consumes emitted events.
 */
export class Match {
  phase: Phase = 'buy';
  timer: number;
  round = 1;
  score: Record<Team, number> = { CT: 0, T: 0 };
  lossStreak: Record<Team, number> = { CT: 0, T: 0 };
  lastWinner: Team | null = null;

  constructor(public cfg: MatchConfig = DEFAULT_MATCH) {
    this.timer = cfg.buyTime;
  }

  /**
   * `bombPlanted` suppresses the normal elimination/timeout win checks while true —
   * once the bomb is down, the round is decided by defuse/detonation, which the
   * owner (Game) resolves externally via forceRoundEnd().
   */
  update(dt: number, aliveCT: number, aliveT: number, bombPlanted = false): MatchEvent[] {
    const events: MatchEvent[] = [];

    switch (this.phase) {
      case 'buy':
        this.timer -= dt;
        if (this.timer <= 0) {
          this.phase = 'live';
          this.timer = this.cfg.roundTime;
          events.push({ type: 'live' });
        }
        break;

      case 'live': {
        if (bombPlanted) break;
        if (aliveT === 0) this.endRound('CT', 'elimination', events);
        else if (aliveCT === 0) this.endRound('T', 'elimination', events);
        else {
          this.timer -= dt;
          if (this.timer <= 0) this.endRound('CT', 'timeout', events); // defenders hold on timeout
        }
        break;
      }

      case 'roundEnd':
        this.timer -= dt;
        if (this.timer <= 0) {
          const w = this.lastWinner!;
          if (this.score[w] >= this.cfg.roundsToWin) {
            this.phase = 'matchEnd';
            events.push({ type: 'matchEnd', winner: w });
          } else {
            this.round += 1;
            this.phase = 'buy';
            this.timer = this.cfg.buyTime;
            events.push({ type: 'roundStart', round: this.round });
          }
        }
        break;

      case 'matchEnd':
        break;
    }
    return events;
  }

  /** Externally trigger a round end (bomb detonation / defusal) outside the normal update() flow. */
  forceRoundEnd(winner: Team, reason: RoundEndReason): MatchEvent[] {
    if (this.phase !== 'live') return [];
    const events: MatchEvent[] = [];
    this.endRound(winner, reason, events);
    return events;
  }

  private endRound(winner: Team, reason: RoundEndReason, events: MatchEvent[]) {
    this.phase = 'roundEnd';
    this.timer = this.cfg.endTime;
    this.score[winner] += 1;
    this.lastWinner = winner;
    const loser: Team = winner === 'CT' ? 'T' : 'CT';
    this.lossStreak[winner] = 0;
    this.lossStreak[loser] += 1;
    events.push({ type: 'roundEnd', winner, reason });
  }
}
