import type { LifetimeStats } from './persist';

/** Pure progression logic: XP, ranks, daily missions and achievements, all derived from saved stats. */

export interface Rank { name: string; xp: number }

export const RANKS: Rank[] = [
  { name: 'RECRUIT', xp: 0 },
  { name: 'PRIVATE', xp: 100 },
  { name: 'CORPORAL', xp: 300 },
  { name: 'SERGEANT', xp: 600 },
  { name: 'STAFF SERGEANT', xp: 1000 },
  { name: 'LIEUTENANT', xp: 1600 },
  { name: 'CAPTAIN', xp: 2400 },
  { name: 'MAJOR', xp: 3400 },
  { name: 'COLONEL', xp: 4800 },
  { name: 'GENERAL', xp: 6600 },
];

export const XP_PER = { kill: 10, headshot: 5, win: 100, match: 20 } as const;

export function totalXp(s: LifetimeStats, bonusXp = 0): number {
  return s.kills * XP_PER.kill + s.headshots * XP_PER.headshot + s.wins * XP_PER.win + s.matches * XP_PER.match + Math.max(0, bonusXp);
}

export interface RankInfo {
  index: number;
  rank: Rank;
  next: Rank | null;
  xp: number;
  /** XP earned inside the current rank, and the width of that rank. */
  into: number;
  span: number;
  pct: number; // 0..1 toward the next rank (1 at max rank)
  toNext: number;
}

export function rankFor(xp: number): RankInfo {
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i].xp) index = i;
  const rank = RANKS[index];
  const next = RANKS[index + 1] ?? null;
  const into = xp - rank.xp;
  const span = next ? next.xp - rank.xp : 0;
  return { index, rank, next, xp, into, span, pct: next ? Math.min(1, into / span) : 1, toNext: next ? next.xp - xp : 0 };
}

// ── daily missions ──────────────────────────────────────────────

export type MissionStat = 'kills' | 'headshots' | 'wins' | 'matches';

export interface Mission { id: string; label: string; stat: MissionStat; target: number; xp: number }

const MISSION_GROUPS: Mission[][] = [
  [
    { id: 'k10', label: 'Eliminate 10 hostiles', stat: 'kills', target: 10, xp: 60 },
    { id: 'k20', label: 'Eliminate 20 hostiles', stat: 'kills', target: 20, xp: 110 },
    { id: 'k30', label: 'Eliminate 30 hostiles', stat: 'kills', target: 30, xp: 160 },
  ],
  [
    { id: 'h3', label: 'Land 3 headshots', stat: 'headshots', target: 3, xp: 60 },
    { id: 'h6', label: 'Land 6 headshots', stat: 'headshots', target: 6, xp: 110 },
    { id: 'h10', label: 'Land 10 headshots', stat: 'headshots', target: 10, xp: 170 },
  ],
  [
    { id: 'm2', label: 'Finish 2 matches', stat: 'matches', target: 2, xp: 80 },
    { id: 'w1', label: 'Win a match', stat: 'wins', target: 1, xp: 120 },
    { id: 'w2', label: 'Win 2 matches', stat: 'wins', target: 2, xp: 220 },
  ],
];

/** Local calendar day, e.g. 2026-12-06. */
export function dateKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Three orders per day, one from each group; the same date always gives the same set. */
export function missionsFor(day: string): Mission[] {
  return MISSION_GROUPS.map((g, i) => g[hash(`${day}:${i}`) % g.length]);
}

export interface MissionProgress { cur: number; target: number; done: boolean }

export function missionProgress(m: Mission, stats: LifetimeStats, base: LifetimeStats): MissionProgress {
  const cur = Math.min(m.target, Math.max(0, stats[m.stat] - base[m.stat]));
  return { cur, target: m.target, done: cur >= m.target };
}

// ── achievements ────────────────────────────────────────────────

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  target: number;
  value: (s: LifetimeStats) => number;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_blood', name: 'First Blood', desc: 'Get your first kill', target: 1, value: (s) => s.kills },
  { id: 'marksman', name: 'Marksman', desc: 'Land 10 headshots', target: 10, value: (s) => s.headshots },
  { id: 'first_win', name: 'Victory', desc: 'Win a match', target: 1, value: (s) => s.wins },
  { id: 'veteran', name: 'Veteran', desc: 'Finish 10 matches', target: 10, value: (s) => s.matches },
  { id: 'centurion', name: 'Centurion', desc: 'Reach 100 kills', target: 100, value: (s) => s.kills },
  { id: 'headhunter', name: 'Headhunter', desc: 'Land 50 headshots', target: 50, value: (s) => s.headshots },
  { id: 'champion', name: 'Champion', desc: 'Win 10 matches', target: 10, value: (s) => s.wins },
  { id: 'warlord', name: 'Warlord', desc: 'Reach 500 kills', target: 500, value: (s) => s.kills },
];

export interface AchievementState extends Achievement { cur: number; unlocked: boolean }

export function achievementStates(s: LifetimeStats): AchievementState[] {
  return ACHIEVEMENTS.map((a) => {
    const cur = Math.min(a.target, a.value(s));
    return { ...a, cur, unlocked: cur >= a.target };
  });
}

export function kdRatio(s: LifetimeStats): string {
  return s.deaths > 0 ? (s.kills / s.deaths).toFixed(2) : s.kills.toFixed(2);
}

// ── career summary ──────────────────────────────────────────────

export interface MatchLike { date: string; mode: string; won: boolean; kills: number; deaths: number }

export interface CareerSummary {
  /** null until a match has been finished */
  winRate: number | null;
  /** headshots per kill, null with no kills */
  hsRate: number | null;
  killsPerMatch: number | null;
  /** most recent matches, oldest first (so charts read left to right) */
  recent: MatchLike[];
  streak: { won: boolean; count: number } | null;
  best: MatchLike | null;
  /** record over the recent matches only (lifetime stats are not tracked per mode) */
  byMode: Record<string, { matches: number; wins: number }>;
}

/** `history` is newest first, as stored. */
export function careerSummary(stats: LifetimeStats, history: MatchLike[]): CareerSummary {
  const recent = history.slice(0, 10).reverse();
  let streak: CareerSummary['streak'] = null;
  for (const m of history) {
    if (!streak) streak = { won: m.won, count: 1 };
    else if (m.won === streak.won) streak.count++;
    else break;
  }
  const best = history.reduce<MatchLike | null>((b, m) => (!b || m.kills > b.kills ? m : b), null);
  const byMode: CareerSummary['byMode'] = {};
  for (const m of history) {
    const e = (byMode[m.mode] ??= { matches: 0, wins: 0 });
    e.matches++;
    if (m.won) e.wins++;
  }
  return {
    winRate: stats.matches > 0 ? stats.wins / stats.matches : null,
    hsRate: stats.kills > 0 ? stats.headshots / stats.kills : null,
    killsPerMatch: stats.matches > 0 ? stats.kills / stats.matches : null,
    recent,
    streak,
    best,
    byMode,
  };
}

/** "Today", "Yesterday", "3d ago", else a short date. */
export function relativeDay(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
