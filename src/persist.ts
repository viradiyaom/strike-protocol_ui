import type { ModeId } from './game/types';
import { QUALITIES, type Quality } from './game/quality';

export const CROSSHAIR_COLORS = [
  { id: '#52e0c4', name: 'Teal' },
  { id: '#ffffff', name: 'White' },
  { id: '#8dff6a', name: 'Green' },
  { id: '#ffe45c', name: 'Yellow' },
  { id: '#e8a33d', name: 'Amber' },
  { id: '#ff5f6a', name: 'Red' },
] as const;

export interface Settings {
  sensitivity: number; // 0.1 - 3
  volume: number; // 0 - 1
  fov: number; // 60 - 110
  invertY: boolean;
  quality: Quality;
  showFps: boolean;
  crosshairColor: string; // one of CROSSHAIR_COLORS
  crosshairSize: number; // 0.6 - 2
  crosshairDot: boolean;
}

export interface LifetimeStats {
  kills: number;
  deaths: number;
  headshots: number;
  matches: number;
  wins: number;
}

export interface MatchRecord {
  date: string;
  mode: string;
  won: boolean;
  scoreCT: number;
  scoreT: number;
  kills: number;
  deaths: number;
}

const SETTINGS_KEY = 'sp_settings';
const STATS_KEY = 'sp_stats';
const HISTORY_KEY = 'sp_history';

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1, volume: 0.7, fov: 75,
  invertY: false, quality: 'high', showFps: false,
  crosshairColor: CROSSHAIR_COLORS[0].id, crosshairSize: 1, crosshairDot: false,
};
export const DEFAULT_STATS: LifetimeStats = { kills: 0, deaths: 0, headshots: 0, matches: 0, wins: 0 };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

function readJSON(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadSettings(): Settings {
  const r = readJSON(SETTINGS_KEY);
  if (!isObj(r)) return { ...DEFAULT_SETTINGS };
  return {
    sensitivity: num(r.sensitivity, 0.1, 3, DEFAULT_SETTINGS.sensitivity),
    volume: num(r.volume, 0, 1, DEFAULT_SETTINGS.volume),
    fov: num(r.fov, 60, 110, DEFAULT_SETTINGS.fov),
    invertY: r.invertY === true,
    quality: typeof r.quality === 'string' && (QUALITIES as string[]).includes(r.quality) ? (r.quality as Quality) : DEFAULT_SETTINGS.quality,
    showFps: r.showFps === true,
    crosshairColor: CROSSHAIR_COLORS.some((c) => c.id === r.crosshairColor) ? (r.crosshairColor as string) : DEFAULT_SETTINGS.crosshairColor,
    crosshairSize: num(r.crosshairSize, 0.6, 2, DEFAULT_SETTINGS.crosshairSize),
    crosshairDot: r.crosshairDot === true,
  };
}

export function loadStats(): LifetimeStats {
  const r = readJSON(STATS_KEY);
  if (!isObj(r)) return { ...DEFAULT_STATS };
  return { kills: count(r.kills), deaths: count(r.deaths), headshots: count(r.headshots), matches: count(r.matches), wins: count(r.wins) };
}

export function loadHistory(): MatchRecord[] {
  const r = readJSON(HISTORY_KEY);
  if (!Array.isArray(r)) return [];
  const out: MatchRecord[] = [];
  for (const e of r) {
    if (!isObj(e) || typeof e.date !== 'string' || typeof e.mode !== 'string' || typeof e.won !== 'boolean') continue;
    out.push({
      date: e.date, mode: e.mode, won: e.won,
      scoreCT: count(e.scoreCT), scoreT: count(e.scoreT), kills: count(e.kills), deaths: count(e.deaths),
    });
  }
  return out;
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable or full — progress just won't persist
  }
}

export function saveSettings(s: Settings) {
  save(SETTINGS_KEY, s);
}

export function saveStats(s: LifetimeStats) {
  save(STATS_KEY, s);
}

export function pushMatchRecord(r: MatchRecord) {
  save(HISTORY_KEY, [r, ...loadHistory()].slice(0, 10));
}

// ── progression meta: daily orders, bonus XP, seen unlocks, last mode ──

export interface DailyState { date: string; base: LifetimeStats; claimed: string[] }
export interface SeenState { ach: string[]; rank: number }

const DAILY_KEY = 'sp_daily';
const BONUS_KEY = 'sp_bonus_xp';
const SEEN_KEY = 'sp_seen';
const LASTMODE_KEY = 'sp_last_mode';

const MODE_IDS: ModeId[] = ['elim5v5', 'bombDefuse', 'solo1v5'];

function validStats(r: unknown): LifetimeStats | null {
  if (!isObj(r)) return null;
  return { kills: count(r.kills), deaths: count(r.deaths), headshots: count(r.headshots), matches: count(r.matches), wins: count(r.wins) };
}

/** Today's orders baseline: a new day (or missing/corrupt data) re-baselines to the current stats. */
export function loadDaily(today: string, stats: LifetimeStats): DailyState {
  const r = readJSON(DAILY_KEY);
  if (isObj(r) && r.date === today) {
    const base = validStats(r.base);
    if (base) {
      const claimed = Array.isArray(r.claimed) ? r.claimed.filter((c): c is string => typeof c === 'string') : [];
      return { date: today, base, claimed };
    }
  }
  const fresh: DailyState = { date: today, base: { ...stats }, claimed: [] };
  save(DAILY_KEY, fresh);
  return fresh;
}

export function saveDaily(d: DailyState) {
  save(DAILY_KEY, d);
}

export function loadBonusXp(): number {
  const v = readJSON(BONUS_KEY);
  return count(v);
}

export function saveBonusXp(xp: number) {
  save(BONUS_KEY, Math.max(0, Math.floor(xp)));
}

export function loadSeen(): SeenState | null {
  const r = readJSON(SEEN_KEY);
  if (!isObj(r)) return null;
  return { ach: Array.isArray(r.ach) ? r.ach.filter((a): a is string => typeof a === 'string') : [], rank: count(r.rank) };
}

export function saveSeen(s: SeenState) {
  save(SEEN_KEY, s);
}

export function loadLastMode(): ModeId {
  const v = readJSON(LASTMODE_KEY);
  return typeof v === 'string' && (MODE_IDS as string[]).includes(v) ? (v as ModeId) : 'elim5v5';
}

export function saveLastMode(m: ModeId) {
  save(LASTMODE_KEY, m);
}

export function saveHistory(records: MatchRecord[]) {
  save(HISTORY_KEY, records.slice(0, 10));
}

/** Forget progression (stats, history, daily orders, XP, unlock memory, last mode). Settings are kept. */
export function clearProfile() {
  try {
    for (const k of [STATS_KEY, HISTORY_KEY, DAILY_KEY, BONUS_KEY, SEEN_KEY, LASTMODE_KEY]) localStorage.removeItem(k);
  } catch {
    // storage unavailable
  }
}
