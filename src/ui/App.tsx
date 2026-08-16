import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store';
import { initGame, getGame } from '../gameSingleton';
import { MainMenu, ModeSelect, SettingsScreen, StatsScreen } from './menus';
import { Hud } from './hud';
import { BuyMenu, MatchEnd, PauseMenu, Scoreboard } from './overlays';

function usePointerLocked(): boolean {
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const h = () => setLocked(document.pointerLockElement !== null);
    document.addEventListener('pointerlockchange', h);
    return () => document.removeEventListener('pointerlockchange', h);
  }, []);
  return locked;
}

function PlayingUI() {
  const buyOpen = useStore((s) => s.buyOpen);
  const scoreboardOpen = useStore((s) => s.scoreboardOpen);
  const paused = useStore((s) => s.paused);
  const matchResult = useStore((s) => s.matchResult);
  const locked = usePointerLocked();

  const needsClick = !locked && !buyOpen && !paused && !matchResult;

  return (
    <>
      <Hud />
      {scoreboardOpen && <Scoreboard />}
      {buyOpen && !matchResult && <BuyMenu />}
      {paused && !matchResult && <PauseMenu />}
      {matchResult && <MatchEnd />}
      {needsClick && (
        <div className="click-catcher" onClick={() => getGame()?.lock()}>
          <span>CLICK TO PLAY</span>
        </div>
      )}
    </>
  );
}

export function App() {
  const screen = useStore((s) => s.screen);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvasRef.current) initGame(canvasRef.current);
  }, []);

  return (
    <div className="app">
      <canvas ref={canvasRef} className="game-canvas" />
      {screen === 'playing' && <PlayingUI />}
      {screen === 'menu' && <MainMenu />}
      {screen === 'modes' && <ModeSelect />}
      {screen === 'settings' && <SettingsScreen />}
      {screen === 'stats' && <StatsScreen />}
    </div>
  );
}
