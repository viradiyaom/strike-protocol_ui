export interface Settings {
  sensitivity: number; // 0.1 - 3
  volume: number; // 0 - 1
  fov: number; // 60 - 110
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

export const DEFAULT_SETTINGS: Settings = { sensitivity: 1, volume: 0.7, fov: 75 };
export const DEFAULT_STATS: LifetimeStats = { kills: 0, deaths: 0, headshots: 0, matches: 0, wins: 0 };

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export const loadSettings = () => load(SETTINGS_KEY, DEFAULT_SETTINGS);
export const loadStats = () => load(STATS_KEY, DEFAULT_STATS);
export const loadHistory = (): MatchRecord[] => load(HISTORY_KEY, [] as MatchRecord[]);

export function saveSettings(s: Settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export function saveStats(s: LifetimeStats) {
  localStorage.setItem(STATS_KEY, JSON.stringify(s));
}

export function pushMatchRecord(r: MatchRecord) {
  const h = loadHistory();
  h.unshift(r);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 10)));
}
