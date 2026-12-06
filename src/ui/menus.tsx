import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { MODES, type ModeId } from '../game/types';
import { BUYABLE, WEAPONS } from '../game/weapons';
import { getGame } from '../gameSingleton';
import { audio } from '../game/audio';
import { CROSSHAIR_COLORS, DEFAULT_SETTINGS, loadHistory, loadSeen } from '../persist';
import { QUALITIES, QUALITY_PRESETS } from '../game/quality';
import {
  RANKS, XP_PER, achievementStates, careerSummary, kdRatio, missionProgress, missionsFor, rankFor, relativeDay, totalXp,
  type AchievementState, type Mission,
} from '../progress';
import { HeroArt, Icon, Insignia, MapThumb, ModeArt, WeaponArt } from './art';
import { MatchBars, Ring } from './charts';
import { Crosshair } from './hud';

function MenuShell({ title, children, back, actions }: { title: string; children: React.ReactNode; back?: boolean; actions?: React.ReactNode }) {
  const setScreen = useStore((s) => s.setScreen);
  return (
    <div className="screen">
      <div className="screen-inner">
        <header className="shell-head">
          {back && (
            <button className="btn btn-ghost back-btn" onClick={() => { audio.uiClick(); setScreen('menu'); }}>
              ← BACK
            </button>
          )}
          <h1 className="screen-title">{title}</h1>
          {actions && <div className="shell-actions">{actions}</div>}
        </header>
        <div className="shell-body">{children}</div>
      </div>
    </div>
  );
}

/** Start a match in `id` (shared by Quick Deploy and the mode cards). */
function deploy(id: ModeId) {
  const game = getGame();
  if (!game) return;
  const st = useStore.getState();
  audio.uiClick();
  audio.setVolume(st.settings.volume);
  game.setFov(st.settings.fov);
  st.setMode(id);
  st.setScreen('playing');
  game.startMatch(id);
}

function useProgress() {
  const stats = useStore((s) => s.stats);
  const bonusXp = useStore((s) => s.bonusXp);
  return useMemo(() => ({ stats, info: rankFor(totalXp(stats, bonusXp)), achievements: achievementStates(stats) }), [stats, bonusXp]);
}

interface ToastData { id: string; kind: 'rank' | 'achievement'; title: string; sub: string }

function Toasts({ toasts, onDismiss }: { toasts: ToastData[]; onDismiss: (id: string) => void }) {
  useEffect(() => {
    if (toasts.length === 0) return;
    const t = window.setTimeout(() => onDismiss(toasts[0].id), 5200);
    return () => window.clearTimeout(t);
  }, [toasts, onDismiss]);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.slice(0, 3).map((t) => (
        <button key={t.id} className={`toast toast-${t.kind}`} onClick={() => onDismiss(t.id)}>
          <span className="toast-icon"><Icon name={t.kind === 'rank' ? 'star' : 'trophy'} size={22} /></span>
          <span className="toast-body">
            <b>{t.title}</b>
            <span>{t.sub}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function OperatorCard({ compact = false, overlay = false }: { compact?: boolean; overlay?: boolean }) {
  const { stats, info } = useProgress();
  return (
    <section className={`op-card ${compact ? 'compact' : ''} ${overlay ? 'on-poster' : ''}`} aria-label="Operator rank">
      <div className="op-head">
        <Insignia index={info.index} size={compact ? 56 : overlay ? 60 : 72} />
        <div className="op-id">
          <span className="op-label">OPERATOR · LEVEL {info.index + 1}</span>
          <b className="op-rank">{info.rank.name}</b>
        </div>
      </div>
      <div className="xp" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(info.pct * 100)} aria-label="Rank progress">
        <div className="xp-track"><i style={{ transform: `scaleX(${info.pct})` }} /></div>
        <div className="xp-text">
          <span>{info.xp.toLocaleString()} XP</span>
          <span>{info.next ? `${info.toNext.toLocaleString()} TO ${info.next.name}` : 'MAX RANK'}</span>
        </div>
      </div>
      <div className="op-stats">
        <div><Icon name="crosshair" /><b>{stats.kills}</b><span>KILLS</span></div>
        <div><Icon name="head" /><b>{stats.headshots}</b><span>HEADSHOTS</span></div>
        <div><Icon name="trophy" /><b>{stats.wins}</b><span>WINS</span></div>
        <div><Icon name="bolt" /><b>{kdRatio(stats)}</b><span>K/D</span></div>
      </div>
    </section>
  );
}

function Orders({ onClaim }: { onClaim: (m: Mission) => void }) {
  const daily = useStore((s) => s.daily);
  const stats = useStore((s) => s.stats);
  const missions = useMemo(() => missionsFor(daily.date), [daily.date]);
  const done = missions.filter((m) => daily.claimed.includes(m.id)).length;
  return (
    <section className="panel-block" aria-label="Daily orders">
      <header className="block-head">
        <h2>DAILY ORDERS</h2>
        <span className="block-meta">{done}/{missions.length} COMPLETE · RESETS AT MIDNIGHT</span>
      </header>
      <ul className="orders">
        {missions.map((m) => {
          const p = missionProgress(m, stats, daily.base);
          const claimed = daily.claimed.includes(m.id);
          return (
            <li key={m.id} className={`order ${claimed ? 'claimed' : p.done ? 'ready' : ''}`}>
              <div className="order-main">
                <span className="order-label">{m.label}</span>
                <div className="order-bar"><i style={{ transform: `scaleX(${p.cur / p.target})` }} /></div>
              </div>
              <span className="order-count">{p.cur}/{p.target}</span>
              {claimed ? (
                <span className="order-reward done"><Icon name="check" size={16} /> CLAIMED</span>
              ) : p.done ? (
                <button className="btn btn-primary order-claim" onClick={() => onClaim(m)}>CLAIM +{m.xp} XP</button>
              ) : (
                <span className="order-reward">+{m.xp} XP</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Badge({ a }: { a: AchievementState }) {
  return (
    <li className={`badge ${a.unlocked ? 'unlocked' : ''}`} title={a.desc}>
      <span className="badge-icon"><Icon name={a.unlocked ? 'trophy' : 'lock'} size={20} /></span>
      <span className="badge-name">{a.name}</span>
      <span className="badge-desc">{a.desc}</span>
      <span className="badge-bar"><i style={{ transform: `scaleX(${a.cur / a.target})` }} /></span>
      <span className="badge-count">{a.cur}/{a.target}</span>
    </li>
  );
}

function AchievementPreview() {
  const { achievements } = useProgress();
  const setScreen = useStore((s) => s.setScreen);
  const unlocked = achievements.filter((a) => a.unlocked).length;
  // closest-to-unlocking first: gives the player a visible next goal
  const next = achievements.filter((a) => !a.unlocked).sort((a, b) => b.cur / b.target - a.cur / a.target).slice(0, 4);
  const shown = [...next, ...achievements.filter((a) => a.unlocked)].slice(0, 4);
  return (
    <section className="panel-block" aria-label="Achievements">
      <header className="block-head">
        <h2>NEXT UNLOCKS</h2>
        <button className="link-btn" onClick={() => { audio.uiClick(); setScreen('stats'); }}>{unlocked}/{achievements.length} UNLOCKED <Icon name="arrow" size={14} /></button>
      </header>
      <ul className="badges">{shown.map((a) => <Badge key={a.id} a={a} />)}</ul>
    </section>
  );
}

function ArsenalStrip() {
  const ids = ['knife', ...BUYABLE] as const;
  return (
    <section className="arsenal" aria-label="Arsenal">
      <span className="arsenal-title">ARSENAL</span>
      <ul>
        {ids.map((id) => (
          <li key={id}>
            <WeaponArt id={id} />
            <span className="arsenal-name">{WEAPONS[id].name}</span>
            <span className="arsenal-price">{WEAPONS[id].price > 0 ? `$${WEAPONS[id].price.toLocaleString()}` : 'STANDARD ISSUE'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function MainMenu() {
  const setScreen = useStore((s) => s.setScreen);
  const mode = useStore((s) => s.mode);
  const claimMission = useStore((s) => s.claimMission);
  const markSeen = useStore((s) => s.markSeen);
  const { stats, info, achievements } = useProgress();
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const modeDef = MODES.find((m) => m.id === mode) ?? MODES[0];
  const go = (s: Parameters<typeof setScreen>[0]) => { audio.uiClick(); setScreen(s); };

  // announce promotions and new unlocks once per visit; a brand-new profile is silently baselined
  useEffect(() => {
    const stored = loadSeen();
    const unlockedIds = achievements.filter((a) => a.unlocked).map((a) => a.id);
    if (stored) {
      const fresh: ToastData[] = [];
      if (info.index > stored.rank) fresh.push({ id: `rank${info.index}`, kind: 'rank', title: `PROMOTED TO ${info.rank.name}`, sub: `Level ${info.index + 1} reached` });
      for (const a of achievements) {
        if (a.unlocked && !stored.ach.includes(a.id)) fresh.push({ id: a.id, kind: 'achievement', title: `ACHIEVEMENT: ${a.name.toUpperCase()}`, sub: a.desc });
      }
      if (fresh.length) setToasts(fresh);
    }
    markSeen({ ach: unlockedIds, rank: info.index });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) deploy(mode);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode]);

  const onClaim = (m: Mission) => {
    audio.buy();
    const before = info.index;
    claimMission(m.id, m.xp);
    const st = useStore.getState();
    const after = rankFor(totalXp(st.stats, st.bonusXp));
    setToasts((t) => [
      ...t,
      { id: `claim${m.id}`, kind: 'achievement', title: `ORDER COMPLETE +${m.xp} XP`, sub: m.label },
      ...(after.index > before ? [{ id: `rank${after.index}`, kind: 'rank' as const, title: `PROMOTED TO ${after.rank.name}`, sub: `Level ${after.index + 1} reached` }] : []),
    ]);
    markSeen({ ach: achievements.filter((a) => a.unlocked).map((a) => a.id), rank: after.index });
  };

  return (
    <div className="screen menu-root">
      <div className="home-bg" aria-hidden="true"><MapThumb /></div>
      <div className="home">
        <div className="home-left">
          <header className="brand">
            <div className="brand-mark" />
            <h1 className="brand-title">STRIKE PROTOCOL</h1>
            <p className="brand-sub">TACTICAL OFFLINE OPERATIONS</p>
          </header>

          <div className="home-cta">
            <button className="btn btn-primary deploy-btn" onClick={() => deploy(mode)} autoFocus>
              <span className="deploy-main">QUICK DEPLOY</span>
              <span className="deploy-sub">{modeDef.name} · press Enter</span>
              <Icon name="arrow" size={26} />
            </button>
            <nav className="home-nav" aria-label="Main">
              <button className="btn" onClick={() => go('modes')}>PLAY</button>
              <button className="btn" onClick={() => go('settings')}>SETTINGS</button>
              <button className="btn" onClick={() => go('stats')}>CAREER</button>
            </nav>
          </div>
          <p className="home-foot">{stats.matches} matches · {stats.kills} kills · {stats.wins} wins</p>

          <Orders onClaim={onClaim} />
        </div>

        <aside className="home-right">
          <div className="poster">
            <HeroArt />
            <OperatorCard overlay />
          </div>
          <AchievementPreview />
        </aside>

        <ArsenalStrip />
      </div>
      <Toasts toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
    </div>
  );
}

const MODE_META: Record<ModeId, { tag: string; level: number; hint: string }> = {
  elim5v5: { tag: 'TEAM ELIMINATION', level: 2, hint: 'Balanced · squad of 5' },
  bombDefuse: { tag: 'OBJECTIVE', level: 3, hint: 'Hold E to defuse' },
  solo1v5: { tag: 'SURVIVAL', level: 3, hint: 'Hardest · no teammates' },
};

export function ModeSelect() {
  const setScreen = useStore((s) => s.setScreen);
  const lastMode = useStore((s) => s.mode);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const idx = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      if (idx >= 0 && MODES[idx]) deploy(MODES[idx].id);
      else if (e.code === 'Escape') setScreen('menu');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setScreen]);

  return (
    <MenuShell title="SELECT MODE" back>
      <div className="mode-grid">
        {MODES.map((m, i) => {
          const meta = MODE_META[m.id];
          return (
            <button key={m.id} className={`mode-card ${m.id === lastMode ? 'is-last' : ''}`} onClick={() => deploy(m.id)}>
              <ModeArt id={m.id} />
              <span className="mode-top">
                <span className="mode-tag">{meta.tag}</span>
                {m.id === lastMode && <span className="mode-last">LAST DEPLOYED</span>}
              </span>
              <span className="mode-name">{m.name}</span>
              <span className="mode-desc">{m.desc}</span>
              <span className="mode-meta">
                <span className="intensity" aria-label={`Intensity ${meta.level} of 3`}>
                  {[1, 2, 3].map((n) => <i key={n} className={n <= meta.level ? 'on' : ''} />)}
                </span>
                <span>{meta.hint}</span>
              </span>
              <span className="mode-cta"><kbd>{i + 1}</kbd> DEPLOY <Icon name="arrow" size={14} /></span>
            </button>
          );
        })}
      </div>
      <p className="hint-line shell-hint">First to 8 rounds wins · Buy weapons during freeze time · WASD move · B buy · Tab score</p>
    </MenuShell>
  );
}

function SliderRow({ label, hint, value, min, max, step, def, format, onChange, onCommit }: {
  label: string; hint: string; value: number; min: number; max: number; step: number; def: number;
  format: (v: number) => string; onChange: (v: number) => void; onCommit?: () => void;
}) {
  const changed = Math.abs(value - def) > 1e-9;
  return (
    <div className="srow">
      <div className="srow-text">
        <span className="srow-label">{label}</span>
        <span className="srow-hint">{hint}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value} aria-label={label}
        style={{ ['--fill' as string]: `${((value - min) / (max - min)) * 100}%` }}
        onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onCommit} onKeyUp={onCommit}
      />
      <b className="srow-value">{format(value)}</b>
      <button className="reset-btn" disabled={!changed} onClick={() => onChange(def)} aria-label={`Reset ${label}`} title="Reset to default">↺</button>
    </div>
  );
}

function ToggleRow({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="srow toggle">
      <div className="srow-text">
        <span className="srow-label">{label}</span>
        <span className="srow-hint">{hint}</span>
      </div>
      <button role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
        <i />
        <span>{on ? 'ON' : 'OFF'}</span>
      </button>
    </div>
  );
}

const KEY_GROUPS: { title: string; rows: [string[], string][] }[] = [
  { title: 'MOVEMENT', rows: [[['W', 'A', 'S', 'D'], 'Move'], [['Shift'], 'Walk (silent)'], [['Ctrl', 'C'], 'Crouch'], [['Space'], 'Jump']] },
  { title: 'COMBAT', rows: [[['Mouse 1'], 'Fire'], [['Mouse 2'], 'Scope (sniper)'], [['R'], 'Reload'], [['1', '2', '3'], 'Primary / Pistol / Knife'], [['Q'], 'Quick switch'], [['E'], 'Defuse (hold)']] },
  { title: 'INTERFACE', rows: [[['B'], 'Buy menu'], [['Tab'], 'Scoreboard'], [['Esc'], 'Pause']] },
];

export function SettingsScreen() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const [confirmReset, setConfirmReset] = useState(false);
  const D = DEFAULT_SETTINGS;
  const dirty = (Object.keys(D) as (keyof typeof D)[]).some((k) => settings[k] !== D[k]);

  return (
    <MenuShell
      title="SETTINGS" back
      actions={
        <>
          <span className="autosave"><Icon name="check" size={14} /> Saved automatically</span>
          {confirmReset ? (
            <span className="reset-confirm">
              Reset every setting?
              <button className="btn btn-danger" onClick={() => { setSettings({ ...D }); setConfirmReset(false); }}>YES, RESET</button>
              <button className="btn btn-ghost" onClick={() => setConfirmReset(false)}>CANCEL</button>
            </span>
          ) : (
            <button className="btn" disabled={!dirty} onClick={() => setConfirmReset(true)}>RESET ALL TO DEFAULTS</button>
          )}
        </>
      }
    >
      <div className="settings-grid">
        <div className="settings-list settings-col">
          <section className="panel-block" aria-label="Controls">
            <header className="block-head"><h2>CONTROLS</h2></header>
            <SliderRow
              label="Mouse sensitivity" hint="Scoped sensitivity scales down automatically."
              value={settings.sensitivity} min={0.2} max={3} step={0.05} def={D.sensitivity}
              format={(v) => v.toFixed(2)} onChange={(v) => setSettings({ sensitivity: v })}
            />
            <ToggleRow label="Invert Y axis" hint="Push the mouse forward to look down." on={settings.invertY} onChange={(v) => setSettings({ invertY: v })} />
          </section>

          <section className="panel-block" aria-label="Video">
            <header className="block-head"><h2>VIDEO</h2></header>
            <SliderRow
              label="Field of view" hint="Wider sees more of the room but makes targets smaller."
              value={settings.fov} min={60} max={110} step={1} def={D.fov}
              format={(v) => `${v}°`} onChange={(v) => setSettings({ fov: v })}
            />
            <div className="srow quality">
              <div className="srow-text">
                <span className="srow-label">Graphics quality</span>
                <span className="srow-hint">{QUALITY_PRESETS[settings.quality].desc}</span>
              </div>
              <div className="segmented" role="radiogroup" aria-label="Graphics quality">
                {QUALITIES.map((q) => (
                  <button key={q} role="radio" aria-checked={settings.quality === q} className={settings.quality === q ? 'on' : ''} onClick={() => setSettings({ quality: q })}>
                    {QUALITY_PRESETS[q].label}
                  </button>
                ))}
              </div>
            </div>
            <ToggleRow label="Show FPS" hint="A small frame counter in the corner while playing." on={settings.showFps} onChange={(v) => setSettings({ showFps: v })} />
          </section>
        </div>

        <div className="settings-col">
          <section className="panel-block" aria-label="Audio">
            <header className="block-head"><h2>AUDIO</h2></header>
            <SliderRow
              label="Master volume" hint="Footsteps and gunfire are positional."
              value={settings.volume} min={0} max={1} step={0.05} def={D.volume}
              format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setSettings({ volume: v })} onCommit={() => audio.uiClick()}
            />
            <button className="btn test-btn" onClick={() => { audio.setVolume(settings.volume); audio.shot('m4'); }}>TEST SOUND</button>
          </section>

          <section className="panel-block" aria-label="Crosshair">
            <header className="block-head"><h2>CROSSHAIR</h2></header>
            <div className="xh-preview" aria-hidden="true">
              <Crosshair gap={7} color={settings.crosshairColor} size={settings.crosshairSize} dot={settings.crosshairDot} />
            </div>
            <div className="srow swatch-row">
              <div className="srow-text"><span className="srow-label">Colour</span></div>
              <div className="swatches" role="radiogroup" aria-label="Crosshair colour">
                {CROSSHAIR_COLORS.map((c) => (
                  <button
                    key={c.id} role="radio" aria-checked={settings.crosshairColor === c.id} aria-label={c.name} title={c.name}
                    className={settings.crosshairColor === c.id ? 'on' : ''} style={{ background: c.id }}
                    onClick={() => setSettings({ crosshairColor: c.id })}
                  />
                ))}
              </div>
            </div>
            <SliderRow
              label="Size" hint="Scales the whole crosshair."
              value={settings.crosshairSize} min={0.6} max={2} step={0.1} def={D.crosshairSize}
              format={(v) => `${v.toFixed(1)}×`} onChange={(v) => setSettings({ crosshairSize: v })}
            />
            <ToggleRow label="Centre dot" hint="Helps with precise aim on distant targets." on={settings.crosshairDot} onChange={(v) => setSettings({ crosshairDot: v })} />
          </section>
        </div>

        <div className="settings-col">
          <section className="panel-block keys-card" aria-label="Key reference">
            <header className="block-head">
              <h2>KEY REFERENCE</h2>
              <span className="block-meta">BINDINGS ARE FIXED</span>
            </header>
            {KEY_GROUPS.map((g) => (
              <div key={g.title} className="keys-group">
                <h3>{g.title}</h3>
                {g.rows.map(([keys, action]) => (
                  <div key={action} className="key-row">
                    <span className="keycaps">{keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>
                    <span>{action}</span>
                  </div>
                ))}
              </div>
            ))}
          </section>
        </div>
      </div>
    </MenuShell>
  );
}

const MODE_LABEL: Record<string, string> = { elim5v5: '5v5 Elimination', bombDefuse: 'Bomb Defuse', solo1v5: 'Lone Wolf 1v5' };
const MODE_SHORT: Record<string, string> = { elim5v5: '5v5', bombDefuse: 'DEFUSE', solo1v5: '1v5' };

function RankHero() {
  const { stats, info } = useProgress();
  return (
    <section className="rank-hero c-hero" aria-label="Rank">
      <div className="rank-main">
        <Insignia index={info.index} size={88} />
        <div className="rank-id">
          <span className="op-label">OPERATOR · LEVEL {info.index + 1} OF {RANKS.length}</span>
          <b className="rank-name">{info.rank.name}</b>
          <div className="xp" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(info.pct * 100)} aria-label="Rank progress">
            <div className="xp-track"><i style={{ transform: `scaleX(${info.pct})` }} /></div>
            <div className="xp-text">
              <span>{info.xp.toLocaleString()} XP</span>
              <span>{info.next ? `${info.toNext.toLocaleString()} TO ${info.next.name}` : 'MAX RANK'}</span>
            </div>
          </div>
        </div>
      </div>
      <ol className="ladder" aria-label="Rank ladder">
        {RANKS.map((r, i) => (
          <li key={r.name} className={i < info.index ? 'done' : i === info.index ? 'now' : ''} title={`${r.name} · ${r.xp.toLocaleString()} XP`}>
            <i />
            <span>{i + 1}</span>
          </li>
        ))}
      </ol>
      <p className="xp-rules">
        <b>EARN XP</b>
        <span>Kill +{XP_PER.kill}</span><span>Headshot +{XP_PER.headshot}</span><span>Match +{XP_PER.match}</span><span>Win +{XP_PER.win}</span>
        <span className="xp-note">{stats.matches === 0 ? 'Finish a match to start ranking up.' : ''}</span>
      </p>
    </section>
  );
}

const HISTORY_ROWS = 7;

export function StatsScreen() {
  const stats = useStore((s) => s.stats);
  const setScreen = useStore((s) => s.setScreen);
  const { achievements } = useProgress();
  const history = loadHistory();
  const c = useMemo(() => careerSummary(stats, history), [stats, history.length]);
  const unlocked = achievements.filter((a) => a.unlocked).length;
  const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);
  return (
    <MenuShell title="CAREER" back>
      <div className={`career-layout ${history.length === 0 ? 'no-history' : ''}`}>
        <RankHero />

        <div className="career-stats c-stats">
          <Ring pct={c.winRate} label={pct(c.winRate)} sub="WIN RATE" />
          <Ring pct={c.hsRate} label={pct(c.hsRate)} sub="HEADSHOT %" />
          <div className="stat-tile"><b>{kdRatio(stats)}</b><span>K/D RATIO</span></div>
          <div className="stat-tile"><b>{c.killsPerMatch === null ? '—' : c.killsPerMatch.toFixed(1)}</b><span>KILLS / MATCH</span></div>
          <div className="stat-tile"><b>{stats.kills}</b><span>KILLS</span></div>
          <div className="stat-tile"><b>{stats.wins}<small>/{stats.matches}</small></b><span>WINS</span></div>
        </div>

        <section className="panel-block c-ach" aria-label="Achievements">
          <header className="block-head">
            <h2>ACHIEVEMENTS</h2>
            <span className="block-meta">{unlocked}/{achievements.length} UNLOCKED</span>
          </header>
          <ul className="badges compact">{achievements.map((a) => <Badge key={a.id} a={a} />)}</ul>
        </section>

        {history.length === 0 ? (
          <section className="career-empty c-empty">
            <Icon name="flag" size={28} />
            <div>
              <b>No service record yet</b>
              <span>Finish a match to see your form, kill charts and per-mode record here.</span>
            </div>
            <button className="btn btn-primary" onClick={() => setScreen('modes')}>DEPLOY</button>
          </section>
        ) : (
          <>
            <section className="panel-block c-form">
              <header className="block-head">
                <h2>RECENT FORM</h2>
                <span className="block-meta">
                  {c.streak ? `${c.streak.count} ${c.streak.won ? 'WIN' : 'LOSS'}${c.streak.count > 1 ? (c.streak.won ? ' STREAK' : 'ES IN A ROW') : ''}` : ''}
                  {c.best ? ` · BEST ${c.best.kills} KILLS` : ''}
                </span>
              </header>
              <MatchBars matches={c.recent} />
              <p className="legend"><i className="k" /> KILLS <i className="d" /> DEATHS · LAST {c.recent.length} MATCHES</p>
            </section>

            <section className="panel-block c-mode">
              <header className="block-head">
                <h2>BY MODE</h2>
                <span className="block-meta">LAST {Math.min(10, history.length)} MATCHES</span>
              </header>
              <ul className="mode-rows">
                {Object.entries(c.byMode).map(([mode, r]) => (
                  <li key={mode}>
                    <span className="mode-row-name">{MODE_LABEL[mode] ?? mode}</span>
                    <span className="mode-row-bar"><i style={{ transform: `scaleX(${r.wins / r.matches})` }} /></span>
                    <span className="mode-row-rec">{r.wins}W · {r.matches - r.wins}L</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel-block c-hist">
              <header className="block-head">
                <h2>MATCH HISTORY</h2>
                <span className="block-meta">LATEST {Math.min(HISTORY_ROWS, history.length)}</span>
              </header>
              <table className="history-table">
                <thead>
                  <tr><th>WHEN</th><th>MODE</th><th>RESULT</th><th>SCORE</th><th>K / D</th></tr>
                </thead>
                <tbody>
                  {history.slice(0, HISTORY_ROWS).map((h, i) => (
                    <tr key={i}>
                      <td>{relativeDay(h.date)}</td>
                      <td><span className="mode-chip">{MODE_SHORT[h.mode] ?? h.mode}</span></td>
                      <td><span className={`result-badge ${h.won ? 'won' : 'lost'}`}>{h.won ? 'VICTORY' : 'DEFEAT'}</span></td>
                      <td className="mono">{h.scoreCT} : {h.scoreT}</td>
                      <td className="mono">{h.kills} / {h.deaths}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
    </MenuShell>
  );
}
