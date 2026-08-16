import { Game } from './game/Game';

let game: Game | null = null;

export function initGame(canvas: HTMLCanvasElement): Game {
  if (!game) game = new Game(canvas);
  return game;
}

export function getGame(): Game | null {
  return game;
}
