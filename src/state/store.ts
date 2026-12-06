import { create } from 'zustand';
import type { KillEvent, ModeId, Team, WeaponId } from '../game/types';
import type { Phase } from '../game/round';
import {
  DEFAULT_SETTINGS, loadBonusXp, loadDaily, loadLastMode, loadSeen, loadSettings, loadStats,
  saveBonusXp, saveDaily, saveLastMode, saveSeen, saveSettings,
  type DailyState, type LifetimeStats, type SeenState, type Settings,
} from '../persist';
import { dateKey } from '../progress';
import { START_MONEY } from '../game/economy';

export type Screen = 'menu' | 'modes' | 'settings' | 'stats' | 'playing';

export interface ScoreRow {
  name: string;
  team: Team;
  kills: number;
  deaths: number;
  money: number;
  alive: boolean;
  isPlayer: boolean;
}

export interface HudState {
  hp: number;
  armor: number;
  money: number;
  weapon: WeaponId;
  weaponName: string;
  owned: WeaponId[]; // primary + secondary currently held (buy menu gating)
  mag: number;
  reserve: number;
  reloading: boolean;
  phase: Phase;
  timer: number;
  round: number;
  scoreCT: number;
  scoreT: number;
  aliveCT: number;
  aliveT: number;
  scoped: boolean;
  dead: boolean;
  spread: number; // radians, current effective weapon spread — drives crosshair gap
  bombPhase: 'none' | 'planting' | 'planted' | 'defusing';
  bombSite: 'A' | 'B' | null;
  bombTimer: number;
  bombProgress: number;
  bombProgressMax: number;
  canDefuse: boolean;
}

export interface FeedEntry extends KillEvent {
  id: number;
  time: number;
}

interface Store {
  screen: Screen;
  mode: ModeId;
  settings: Settings;
  stats: LifetimeStats;
  hud: HudState;
  killFeed: FeedEntry[];
  hitmarkerAt: number; // timestamp of last hit dealt
  headshotAt: number;
  damagedAt: number; // timestamp of last damage taken
  damageDir: number; // radians relative to view (for indicator)
  buyOpen: boolean;
  scoreboardOpen: boolean;
  paused: boolean;
  roundBanner: string;
  matchResult: { won: boolean; scoreCT: number; scoreT: number; kills: number; deaths: number } | null;

  daily: DailyState;
  bonusXp: number;
  seen: SeenState;
  claimMission: (id: string, xp: number) => void;
  markSeen: (s: SeenState) => void;

  setScreen: (s: Screen) => void;
  setMode: (m: ModeId) => void;
  setSettings: (s: Partial<Settings>) => void;
  setStats: (s: LifetimeStats) => void;
  setHud: (h: Partial<HudState>) => void;
  pushKill: (k: KillEvent) => void;
  setBuyOpen: (v: boolean) => void;
  setScoreboardOpen: (v: boolean) => void;
  setPaused: (v: boolean) => void;
  setBanner: (t: string) => void;
  setMatchResult: (r: Store['matchResult']) => void;
  scoreRows: ScoreRow[];
  setScoreRows: (rows: ScoreRow[]) => void;
}

const initialHud: HudState = {
  hp: 100, armor: 0, money: START_MONEY, weapon: 'pistol', weaponName: 'P-9 Sidearm', owned: ['pistol'],
  mag: 12, reserve: 36, reloading: false, phase: 'buy', timer: 0, round: 1,
  scoreCT: 0, scoreT: 0, aliveCT: 0, aliveT: 0, scoped: false, dead: false, spread: 0,
  bombPhase: 'none', bombSite: null, bombTimer: 0, bombProgress: 0, bombProgressMax: 1, canDefuse: false,
};

let feedId = 0;

const hasStorage = typeof localStorage !== 'undefined';
const emptyStats: LifetimeStats = { kills: 0, deaths: 0, headshots: 0, matches: 0, wins: 0 };
const initialStats = hasStorage ? loadStats() : emptyStats;
const initialDaily: DailyState = hasStorage ? loadDaily(dateKey(), initialStats) : { date: dateKey(), base: emptyStats, claimed: [] };

export const useStore = create<Store>((set) => ({
  screen: 'menu',
  mode: hasStorage ? loadLastMode() : 'elim5v5',
  daily: initialDaily,
  bonusXp: hasStorage ? loadBonusXp() : 0,
  // null seen-state = first visit: seed it on first read so a new player isn't greeted by retroactive toasts
  seen: (hasStorage ? loadSeen() : null) ?? { ach: [], rank: 0 },
  settings: typeof localStorage !== 'undefined' ? loadSettings() : DEFAULT_SETTINGS,
  stats: typeof localStorage !== 'undefined' ? loadStats() : { kills: 0, deaths: 0, headshots: 0, matches: 0, wins: 0 },
  hud: initialHud,
  killFeed: [],
  hitmarkerAt: 0,
  headshotAt: 0,
  damagedAt: 0,
  damageDir: 0,
  buyOpen: false,
  scoreboardOpen: false,
  paused: false,
  roundBanner: '',
  matchResult: null,
  scoreRows: [],

  setScreen: (screen) => set({ screen }),
  setMode: (mode) => {
    saveLastMode(mode);
    set({ mode });
  },
  claimMission: (id, xp) =>
    set((st) => {
      if (st.daily.claimed.includes(id)) return {};
      const daily = { ...st.daily, claimed: [...st.daily.claimed, id] };
      const bonusXp = st.bonusXp + xp;
      saveDaily(daily);
      saveBonusXp(bonusXp);
      return { daily, bonusXp };
    }),
  markSeen: (seen) => {
    saveSeen(seen);
    set({ seen });
  },
  setSettings: (partial) =>
    set((st) => {
      const settings = { ...st.settings, ...partial };
      saveSettings(settings);
      return { settings };
    }),
  setStats: (stats) => set({ stats }),
  setHud: (h) => set((st) => ({ hud: { ...st.hud, ...h } })),
  pushKill: (k) =>
    set((st) => ({
      killFeed: [...st.killFeed.slice(-5), { ...k, id: feedId++, time: performance.now() }],
    })),
  setBuyOpen: (buyOpen) => set({ buyOpen }),
  setScoreboardOpen: (scoreboardOpen) => set({ scoreboardOpen }),
  setPaused: (paused) => set({ paused }),
  setBanner: (roundBanner) => set({ roundBanner }),
  setMatchResult: (matchResult) => set({ matchResult }),
  setScoreRows: (scoreRows) => set({ scoreRows }),
}));

/** Imperative accessors for the game loop (avoid React re-render cost). */
export const store = useStore;
