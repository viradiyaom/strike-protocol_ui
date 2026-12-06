import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { BUYABLE, WEAPONS } from '../game/weapons';
import { DEFAULT_MATCH } from '../game/round';
import type { WeaponId } from '../game/types';
import { getGame } from '../gameSingleton';
import { audio } from '../game/audio';
import { Icon, WeaponArt } from './art';
import { shotsToKill, statRows, WEAPON_BLURB } from './loadout';

const SLOT_LABEL = { primary: 'PRIMARY', secondary: 'SIDEARM', melee: 'MELEE' } as const;

export function BuyMenu() {
  const hud = useStore((s) => s.hud);
  const [selected, setSelected] = useState<WeaponId>(() => {
    const { hud: h } = useStore.getState();
    return BUYABLE.find((id) => !h.owned.includes(id) && WEAPONS[id].price <= h.money && WEAPONS[id].slot === 'primary') ?? BUYABLE[2];
  });
  const [flash, setFlash] = useState<{ id: WeaponId; spent: number; at: number } | null>(null);

  const canBuy = (id: WeaponId) => !hud.owned.includes(id) && WEAPONS[id].price <= hud.money;

  const buy = (id: WeaponId) => {
    setSelected(id);
    if (!canBuy(id)) return;
    const price = WEAPONS[id].price;
    if (getGame()?.buyWeapon(id)) setFlash({ id, spent: price, at: Date.now() });
  };

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 1400);
    return () => window.clearTimeout(t);
  }, [flash]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        getGame()?.closeBuyMenu();
        return;
      }
      const digit = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
      if (digit >= 0 && BUYABLE[digit] && !e.repeat) {
        e.preventDefault();
        buy(BUYABLE[digit]);
      } else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        e.preventDefault();
        setSelected((cur) => {
          const i = BUYABLE.indexOf(cur) + (e.code === 'ArrowDown' ? 1 : -1);
          return BUYABLE[(i + BUYABLE.length) % BUYABLE.length];
        });
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
    // buy() closes over hud, so re-bind when money or loadout changes
  }, [hud.money, hud.owned]);

  const def = WEAPONS[selected];
  const held = hud.owned.map((id) => WEAPONS[id]).find((w) => w.slot === def.slot && w.id !== def.id);
  const rows = useMemo(() => statRows(def), [def]);
  const heldRows = useMemo(() => (held ? statRows(held) : null), [held]);
  const owned = hud.owned.includes(selected);
  const short = def.price - hud.money;
  const freezePct = Math.max(0, Math.min(1, hud.timer / DEFAULT_MATCH.buyTime));
  const sections = (['secondary', 'primary'] as const).map((slot) => ({ slot, ids: BUYABLE.filter((id) => WEAPONS[id].slot === slot) }));

  return (
    <div className="overlay buy-overlay">
      <div className="panel buy-panel">
        <header className="buy-head">
          <div className="buy-title">
            <h2>BUY EQUIPMENT</h2>
            <div className="freeze" aria-label={`Freeze time ${Math.ceil(hud.timer)} seconds`}>
              <div className="freeze-track"><i style={{ transform: `scaleX(${freezePct})` }} /></div>
              <span>{Math.ceil(hud.timer)}s</span>
            </div>
          </div>
          <div className="buy-wallet">
            <span className="wallet-label">FUNDS</span>
            <span className="buy-money">$ {hud.money.toLocaleString()}</span>
            {flash && <span key={flash.at} className="spent">−${flash.spent.toLocaleString()}</span>}
          </div>
        </header>

        <div className="buy-body">
          <div className="buy-list">
            {sections.map(({ slot, ids }) => (
              <section key={slot} aria-label={SLOT_LABEL[slot]}>
                <h3 className="buy-section">{SLOT_LABEL[slot]}</h3>
                <div className="buy-grid">
                  {ids.map((id) => {
                    const w = WEAPONS[id];
                    const isOwned = hud.owned.includes(id);
                    const affordable = w.price <= hud.money;
                    return (
                      <button
                        key={id}
                        className={[
                          'buy-card',
                          !affordable && !isOwned ? 'locked' : '',
                          isOwned ? 'owned' : '',
                          selected === id ? 'selected' : '',
                          flash?.id === id ? 'bought' : '',
                        ].join(' ')}
                        aria-disabled={!affordable || isOwned}
                        aria-label={`${w.name}, ${isOwned ? 'owned' : `$${w.price}`}`}
                        onClick={() => buy(id)}
                        onMouseEnter={() => setSelected(id)}
                        onFocus={() => setSelected(id)}
                      >
                        <kbd>{BUYABLE.indexOf(id) + 1}</kbd>
                        <WeaponArt id={id} />
                        <span className="buy-name">{w.name}</span>
                        <span className="buy-price">
                          {isOwned ? (hud.weapon === id ? 'EQUIPPED' : 'OWNED') : `$ ${w.price.toLocaleString()}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <aside className="buy-detail" aria-label={`${def.name} details`} aria-live="polite">
            <div className="detail-art"><WeaponArt id={selected} /></div>
            <div className="detail-head">
              <div>
                <span className="detail-slot">{SLOT_LABEL[def.slot]}</span>
                <h3 className="detail-name">{def.name}</h3>
              </div>
              <span className="detail-price">${def.price.toLocaleString()}</span>
            </div>
            <p className="detail-blurb">{WEAPON_BLURB[selected]}</p>

            <ul className="stat-rows">
              {rows.map((r, i) => {
                const h = heldRows?.[i];
                const delta = h ? r.value - h.value : 0;
                return (
                  <li key={r.key}>
                    <span className="stat-label">{r.label}</span>
                    <span className="stat-track">
                      <i style={{ transform: `scaleX(${r.value})` }} />
                      {h && <b style={{ left: `${h.value * 100}%` }} title={`${held!.name}: ${h.display}`} />}
                    </span>
                    <span className="stat-val">{r.display}</span>
                    <span className={`stat-delta ${delta > 0.02 ? 'up' : delta < -0.02 ? 'down' : ''}`}>
                      {h ? (delta > 0.02 ? '▲' : delta < -0.02 ? '▼' : '=') : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
            {held && <p className="compare-note"><i /> {held.name} (held)</p>}

            <div className="kill-facts">
              <div><b>{shotsToKill(def, 'chest')}</b><span>BODY SHOTS TO KILL</span></div>
              <div><b>{shotsToKill(def, 'head')}</b><span>HEADSHOT{shotsToKill(def, 'head') === 1 ? '' : 'S'} TO KILL</span></div>
              <div><b>{def.reloadTime.toFixed(1)}s</b><span>RELOAD</span></div>
            </div>

            <div className={`detail-action ${owned ? 'is-owned' : short > 0 ? 'is-short' : 'is-ready'}`}>
              {owned ? (
                <><Icon name="check" size={16} /> {hud.weapon === selected ? 'EQUIPPED' : 'IN YOUR LOADOUT'}</>
              ) : short > 0 ? (
                <><Icon name="lock" size={16} /> NEED ${short.toLocaleString()} MORE</>
              ) : (
                <>CLICK OR PRESS <kbd>{BUYABLE.indexOf(selected) + 1}</kbd> TO BUY{held ? ` · REPLACES ${held.name.toUpperCase()}, NO REFUND` : ''}</>
              )}
            </div>
          </aside>
        </div>

        <footer className="panel-foot">
          <span className="buy-keys"><kbd>1–5</kbd> buy <kbd>↑↓</kbd> browse <kbd>Enter</kbd> ready</span>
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
