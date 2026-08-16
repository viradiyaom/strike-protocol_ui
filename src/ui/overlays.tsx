import { useEffect } from 'react';
import { useStore } from '../state/store';
import { BUYABLE, WEAPONS } from '../game/weapons';
import { getGame } from '../gameSingleton';
import { audio } from '../game/audio';

export function BuyMenu() {
  const hud = useStore((s) => s.hud);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        getGame()?.closeBuyMenu();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  return (
    <div className="overlay buy-overlay">
      <div className="panel buy-panel">
        <header className="panel-head">
          <h2>BUY EQUIPMENT</h2>
          <span className="buy-money">$ {hud.money.toLocaleString()}</span>
        </header>
        <div className="buy-grid">
          {BUYABLE.map((id) => {
            const def = WEAPONS[id];
            const owned = hud.weapon === id;
            const affordable = def.price <= hud.money;
            return (
              <button
                key={id}
                className={`buy-card ${!affordable ? 'locked' : ''} ${owned ? 'owned' : ''}`}
                disabled={!affordable || owned}
                onClick={() => getGame()?.buyWeapon(id)}
              >
                <span className="buy-name">{def.name}</span>
                <span className="buy-slot">{def.slot.toUpperCase()}</span>
                <div className="buy-stats">
                  <div className="stat-bar"><span>DMG</span><div><i style={{ width: `${Math.min(100, def.damage)}%` }} /></div></div>
                  <div className="stat-bar"><span>ROF</span><div><i style={{ width: `${Math.min(100, def.fireRateRPM / 9)}%` }} /></div></div>
                </div>
                <span className="buy-price">{owned ? 'EQUIPPED' : `$ ${def.price.toLocaleString()}`}</span>
              </button>
            );
          })}
        </div>
        <footer className="panel-foot">
          <span>Freeze time: {Math.ceil(hud.timer)}s</span>
          <button className="btn btn-primary" onClick={() => getGame()?.closeBuyMenu()}>READY (B)</button>
        </footer>
      </div>
    </div>
  );
}

export function Scoreboard() {
  const rows = useStore((s) => s.scoreRows);
  const hud = useStore((s) => s.hud);
  const ct = rows.filter((r) => r.team === 'CT');
  const t = rows.filter((r) => r.team === 'T');
  const Table = ({ list, label, cls }: { list: typeof rows; label: string; cls: string }) => (
    <div className={`sb-team ${cls}`}>
      <h3>{label}</h3>
      <table>
        <thead><tr><th className="sb-name">OPERATIVE</th><th>K</th><th>D</th><th>$</th></tr></thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.name} className={`${r.isPlayer ? 'me' : ''} ${!r.alive ? 'dead' : ''}`}>
              <td className="sb-name">{r.name}</td>
              <td>{r.kills}</td>
              <td>{r.deaths}</td>
              <td>{r.money.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <div className="overlay sb-overlay">
      <div className="panel sb-panel">
        <header className="sb-head">
          <span className="sb-score ct">{hud.scoreCT}</span>
          <span className="sb-vs">ROUND {hud.round}</span>
          <span className="sb-score t">{hud.scoreT}</span>
        </header>
        <div className="sb-body">
          <Table list={ct} label="COUNTER-TERRORISTS" cls="ct" />
          <Table list={t} label="TERRORISTS" cls="t" />
        </div>
      </div>
    </div>
  );
}

export function PauseMenu() {
  const setScreen = useStore((s) => s.setScreen);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <div className="overlay pause-overlay">
      <div className="panel pause-panel">
        <h2>PAUSED</h2>
        <div className="settings-list compact">
          <label className="setting-row">
            <span>Sensitivity</span>
            <input type="range" min={0.2} max={3} step={0.05} value={settings.sensitivity}
              onChange={(e) => setSettings({ sensitivity: Number(e.target.value) })} />
            <b>{settings.sensitivity.toFixed(2)}</b>
          </label>
          <label className="setting-row">
            <span>Volume</span>
            <input type="range" min={0} max={1} step={0.05} value={settings.volume}
              onChange={(e) => { setSettings({ volume: Number(e.target.value) }); audio.setVolume(Number(e.target.value)); }} />
            <b>{Math.round(settings.volume * 100)}%</b>
          </label>
        </div>
        <div className="pause-actions">
          <button className="btn btn-primary" onClick={() => getGame()?.resume()}>RESUME</button>
          <button
            className="btn btn-danger"
            onClick={() => { getGame()?.quitToMenu(); setScreen('menu'); }}
          >
            ABANDON MATCH
          </button>
        </div>
      </div>
    </div>
  );
}

export function MatchEnd() {
  const result = useStore((s) => s.matchResult)!;
  const mode = useStore((s) => s.mode);
  const setScreen = useStore((s) => s.setScreen);
  return (
    <div className="overlay end-overlay">
      <div className="panel end-panel">
        <h1 className={result.won ? 'end-title won' : 'end-title lost'}>
          {result.won ? 'VICTORY' : 'DEFEAT'}
        </h1>
        <div className="end-score">
          <span className="ct">{result.scoreCT}</span>
          <span className="end-sep">:</span>
          <span className="t">{result.scoreT}</span>
        </div>
        <div className="end-stats">
          <div><b>{result.kills}</b><span>KILLS</span></div>
          <div><b>{result.deaths}</b><span>DEATHS</span></div>
          <div><b>{result.deaths > 0 ? (result.kills / result.deaths).toFixed(2) : result.kills}</b><span>K/D</span></div>
        </div>
        <div className="pause-actions">
          <button className="btn btn-primary" onClick={() => getGame()?.startMatch(mode)}>REMATCH</button>
          <button className="btn" onClick={() => { getGame()?.quitToMenu(); setScreen('menu'); }}>MAIN MENU</button>
        </div>
      </div>
    </div>
  );
}
