export type Team = 'CT' | 'T';
export type WeaponId = 'knife' | 'pistol' | 'smg' | 'ak' | 'm4' | 'sniper';
export type ModeId = 'elim5v5' | 'solo1v5' | 'bombDefuse';
export type HitRegion = 'head' | 'chest' | 'legs';

export interface ModeDef {
  id: ModeId;
  name: string;
  desc: string;
  ctBots: number; // teammates (player is CT)
  tBots: number;
  bomb: boolean;
}

export const MODES: ModeDef[] = [
  {
    id: 'elim5v5',
    name: 'Elimination 5v5',
    desc: 'You and 4 teammates vs 5 enemies. Eliminate the enemy team to win the round.',
    ctBots: 4,
    tBots: 5,
    bomb: false,
  },
  {
    id: 'bombDefuse',
    name: 'Bomb Defuse',
    desc: 'Defend the sites. Enemies plant the bomb — hold E near it to defuse before it detonates.',
    ctBots: 4,
    tBots: 5,
    bomb: true,
  },
  {
    id: 'solo1v5',
    name: 'Lone Wolf 1v5',
    desc: 'Just you against a full enemy squad. Every kill counts.',
    ctBots: 0,
    tBots: 5,
    bomb: false,
  },
];

export interface KillEvent {
  killer: string;
  victim: string;
  weapon: WeaponId;
  headshot: boolean;
  killerTeam: Team;
  victimTeam: Team;
}
