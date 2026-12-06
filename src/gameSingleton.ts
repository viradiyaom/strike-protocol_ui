import { Game } from './game/Game';
import { useStore } from './state/store';

let game: Game | null = null;

const debugEnabled = () =>
  import.meta.env.DEV || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug'));

export function initGame(canvas: HTMLCanvasElement): Game {
  if (!game) {
    game = new Game(canvas);
    // Test/debug hook for e2e scripts; inert unless ?debug (or dev server).
    if (debugEnabled()) (window as unknown as { __strike: unknown }).__strike = { game, store: useStore };
  }
  return game;
}

export function getGame(): Game | null {
  return game;
}
