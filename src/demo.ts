import {
  clearProfile, loadHistory, loadStats, saveBonusXp, saveDaily, saveHistory, saveLastMode, saveSeen, saveStats,
  type LifetimeStats, type MatchRecord,
} from './persist';
import { achievementStates, dateKey, rankFor, totalXp } from './progress';

/**
 * Sample profile for screenshots and demos, opt-in via the URL:
 *   ?demo        fill an EMPTY profile with sample data (never overwrites real progress)
 *   ?demo=force  replace whatever is saved with the sample profile
 *   ?demo=clear  wipe progression (settings are kept)
 */

const DEMO_STATS: LifetimeStats = { kills: 187, deaths: 121, headshots: 52, matches: 16, wins: 9 };
const DEMO_BONUS_XP = 170;

export function demoHistory(now = Date.now()): MatchRecord[] {
  const modes = ['elim5v5', 'bombDefuse', 'solo1v5', 'elim5v5', 'bombDefuse', 'elim5v5', 'solo1v5', 'bombDefuse', 'elim5v5', 'bombDefuse'];
  const won = [1, 1, 0, 1, 0, 1, 0, 1, 1, 0];
  const kills = [14, 11, 6, 13, 7, 15, 5, 12, 10, 8];
  const deaths = [7, 8, 11, 6, 10, 5, 12, 7, 9, 10];
  const day = 86_400_000;
  return modes.map((mode, i) => ({
    date: new Date(now - i * day * 0.65).toISOString(),
    mode,
    won: !!won[i],
    scoreCT: won[i] ? 8 : 4 + (i % 4),
    scoreT: won[i] ? 3 + (i % 5) : 8,
    kills: kills[i],
    deaths: deaths[i],
  }));
}

export function seedDemoProfile(now = new Date()) {
  const stats = { ...DEMO_STATS };
  saveStats(stats);
  saveHistory(demoHistory(now.getTime()));
  saveBonusXp(DEMO_BONUS_XP);
  saveLastMode('bombDefuse');
  // today's orders start part-way done (so the progress bars have something to show)
  saveDaily({ date: dateKey(now), base: { kills: stats.kills - 12, deaths: stats.deaths - 6, headshots: stats.headshots - 2, matches: stats.matches - 1, wins: stats.wins }, claimed: [] });
  // already "seen" everything so the menu doesn't greet the demo with a pile of toasts
  saveSeen({ ach: achievementStates(stats).filter((a) => a.unlocked).map((a) => a.id), rank: rankFor(totalXp(stats, DEMO_BONUS_XP)).index });
}

export function profileIsEmpty(): boolean {
  return loadStats().matches === 0 && loadHistory().length === 0;
}

/** Returns what was done, for logging/tests. */
export function applyDemo(search: string, now = new Date()): 'seeded' | 'forced' | 'cleared' | 'kept' | 'none' {
  const v = new URLSearchParams(search).get('demo');
  if (v === null) return 'none';
  if (v === 'clear') {
    clearProfile();
    return 'cleared';
  }
  if (v === 'force') {
    seedDemoProfile(now);
    return 'forced';
  }
  if (profileIsEmpty()) {
    seedDemoProfile(now);
    return 'seeded';
  }
  return 'kept';
}

// Runs on import, and this module must be imported before the store, which reads storage at load.
if (typeof location !== 'undefined' && typeof localStorage !== 'undefined' && new URLSearchParams(location.search).has('demo')) {
  try {
    applyDemo(location.search);
    const url = new URL(location.href);
    url.searchParams.delete('demo');
    history.replaceState(null, '', url.pathname + url.search + url.hash); // so a reload doesn't re-apply it
  } catch {
    // never block the game on a demo helper
  }
}
