import { useStore } from '../state/store';
import { MODES, type ModeId } from '../game/types';
import { getGame } from '../gameSingleton';
import { audio } from '../game/audio';
import { loadHistory } from '../persist';

function MenuShell({ title, children, back }: { title: string; children: React.ReactNode; back?: boolean }) {
  const setScreen = useStore((s) => s.setScreen);
  return (
    <div className="screen">
      <div className="screen-inner">
        {back && (
          <button className="btn btn-ghost back-btn" onClick={() => { audio.uiClick(); setScreen('menu'); }}>
            ← BACK
          </button>
        )}
        <h1 className="screen-title">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export function MainMenu() {
  const setScreen = useStore((s) => s.setScreen);
  const stats = useStore((s) => s.stats);
  const go = (s: Parameters<typeof setScreen>[0]) => { audio.uiClick(); setScreen(s); };
  return (
    <div className="screen menu-root">
      <div className="screen-inner">
        <div className="brand">
          <div className="brand-mark" />
          <h1 className="brand-title">STRIKE PROTOCOL</h1>
          <p className="brand-sub">TACTICAL OFFLINE OPERATIONS</p>
        </div>
        <nav className="menu-nav">
          <button className="btn btn-primary" onClick={() => go('modes')}>PLAY</button>
          <button className="btn" onClick={() => go('settings')}>SETTINGS</button>
          <button className="btn" onClick={() => go('stats')}>CAREER</button>
        </nav>
        <footer className="menu-foot">
          <span>{stats.matches} matches · {stats.kills} kills · {stats.wins} wins</span>
        </footer>
      </div>
    </div>
  );
}

export function ModeSelect() {
  const setScreen = useStore((s) => s.setScreen);
  const setMode = useStore((s) => s.setMode);
  const settings = useStore((s) => s.settings);

  const start = (id: ModeId) => {
    const game = getGame();
    if (!game) return;
    audio.uiClick();
    audio.setVolume(settings.volume);
    game.setFov(settings.fov);
    setMode(id);
    setScreen('playing');
    game.startMatch(id);
  };

  return (
    <MenuShell title="SELECT MODE" back>
      <div className="mode-grid">
        {MODES.map((m) => (
          <button key={m.id} className="mode-card" onClick={() => start(m.id)}>
            <span className="mode-name">{m.name}</span>
            <span className="mode-desc">{m.desc}</span>
            <span className="mode-cta">DEPLOY →</span>
          </button>
        ))}
      </div>
      <p className="hint-line">First to 8 rounds wins · Buy weapons during freeze time · WASD move · B buy · Tab score</p>
    </MenuShell>
  );
}

export function SettingsScreen() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <MenuShell title="SETTINGS" back>
      <div className="settings-list">
        <label className="setting-row">
          <span>Mouse sensitivity</span>
          <input
            type="range" min={0.2} max={3} step={0.05} value={settings.sensitivity}
            onChange={(e) => setSettings({ sensitivity: Number(e.target.value) })}
          />
          <b>{settings.sensitivity.toFixed(2)}</b>
        </label>
        <label className="setting-row">
          <span>Volume</span>
          <input
            type="range" min={0} max={1} step={0.05} value={settings.volume}
            onChange={(e) => { setSettings({ volume: Number(e.target.value) }); audio.setVolume(Number(e.target.value)); }}
          />
          <b>{Math.round(settings.volume * 100)}%</b>
        </label>
        <label className="setting-row">
          <span>Field of view</span>
          <input
            type="range" min={60} max={110} step={1} value={settings.fov}
            onChange={(e) => { setSettings({ fov: Number(e.target.value) }); getGame()?.setFov(Number(e.target.value)); }}
          />
          <b>{settings.fov}°</b>
        </label>
      </div>
      <div className="keys-help">
        <h3>CONTROLS</h3>
        <div className="keys-grid">
          <span>WASD</span><span>Move</span>
          <span>Shift</span><span>Walk (silent)</span>
          <span>Ctrl / C</span><span>Crouch</span>
          <span>Space</span><span>Jump</span>
          <span>Mouse 1</span><span>Fire</span>
          <span>Mouse 2</span><span>Scope (sniper)</span>
          <span>R</span><span>Reload</span>
          <span>E</span><span>Defuse (hold)</span>
          <span>1 / 2 / 3</span><span>Primary / Pistol / Knife</span>
          <span>Q</span><span>Quick switch</span>
          <span>B</span><span>Buy menu</span>
          <span>Tab</span><span>Scoreboard</span>
          <span>Esc</span><span>Pause</span>
        </div>
      </div>
    </MenuShell>
  );
}

export function StatsScreen() {
  const stats = useStore((s) => s.stats);
  const history = loadHistory();
  const kd = stats.deaths > 0 ? (stats.kills / stats.deaths).toFixed(2) : String(stats.kills);
  return (
    <MenuShell title="CAREER" back>
      <div className="stat-tiles">
        <div className="stat-tile"><b>{stats.kills}</b><span>KILLS</span></div>
        <div className="stat-tile"><b>{stats.deaths}</b><span>DEATHS</span></div>
        <div className="stat-tile"><b>{kd}</b><span>K/D</span></div>
        <div className="stat-tile"><b>{stats.headshots}</b><span>HEADSHOTS</span></div>
        <div className="stat-tile"><b>{stats.wins}/{stats.matches}</b><span>WINS</span></div>
      </div>
      <h3 className="section-label">MATCH HISTORY</h3>
      {history.length === 0 ? (
        <p className="hint-line">No matches yet. Deploy to start your record.</p>
      ) : (
        <table className="history-table">
          <thead>
            <tr><th>DATE</th><th>MODE</th><th>RESULT</th><th>SCORE</th><th>K / D</th></tr>
          </thead>
          <tbody>
            {history.map((h, i) => (
              <tr key={i}>
                <td>{new Date(h.date).toLocaleDateString()}</td>
                <td>{h.mode === 'elim5v5' ? '5v5' : h.mode === 'bombDefuse' ? 'DEFUSE' : '1v5'}</td>
                <td className={h.won ? 'won' : 'lost'}>{h.won ? 'VICTORY' : 'DEFEAT'}</td>
                <td>{h.scoreCT} : {h.scoreT}</td>
                <td>{h.kills} / {h.deaths}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </MenuShell>
  );
}
