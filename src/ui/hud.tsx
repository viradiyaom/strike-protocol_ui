import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../state/store';

function fmtTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function KillFeed() {
  const feed = useStore((s) => s.killFeed);
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 500);
    return () => clearInterval(id);
  }, []);
  const now = performance.now();
  const visible = feed.filter((f) => now - f.time < 4500);
  return (
    <div className="killfeed">
      {visible.map((f) => (
        <div key={f.id} className="feed-entry">
          <span className={f.killerTeam === 'CT' ? 'ct' : 't'}>{f.killer}</span>
          <span className="feed-weapon">{f.headshot ? '⌖' : '×'}</span>
          <span className={f.victimTeam === 'CT' ? 'ct' : 't'}>{f.victim}</span>
        </div>
      ))}
    </div>
  );
}

function BombStatus({ hud }: { hud: ReturnType<typeof useStore.getState>['hud'] }) {
  if (hud.bombPhase !== 'planted' && hud.bombPhase !== 'defusing') return null;
  const urgent = hud.bombTimer < 10;
  return (
    <div className={`bomb-status ${urgent ? 'urgent' : ''}`}>
      <div className="bomb-row">
        <span className="bomb-icon">●</span>
        <span className="bomb-site">SITE {hud.bombSite}</span>
        <span className="bomb-clock">{hud.bombTimer.toFixed(1)}</span>
      </div>
      {hud.canDefuse && (
        <div className="defuse-wrap">
          <span className="defuse-label">
            {hud.bombPhase === 'defusing' ? 'DEFUSING…' : 'HOLD E TO DEFUSE'}
          </span>
          <div className="defuse-track">
            <i style={{ transform: `scaleX(${Math.min(1, hud.bombProgress / hud.bombProgressMax)})` }} />
          </div>
        </div>
      )}
    </div>
  );
}

/** The crosshair. Used in-game and as the live preview in settings. */
export function Crosshair({ gap, color, size, dot, children }: { gap: number; color: string; size: number; dot: boolean; children?: ReactNode }) {
  return (
    <div className="crosshair" style={{ ['--gap' as string]: `${gap}px`, ['--ch-color' as string]: color }}>
      <div className="ch-scale" style={{ transform: `scale(${size})` }}>
        <i className="ch t" /><i className="ch b" /><i className="ch l" /><i className="ch r" />
        {dot && <i className="ch-dot" />}
      </div>
      {children}
    </div>
  );
}

function FpsCounter() {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    let raf = 0;
    let frames = 0;
    let last = performance.now();
    const loop = (t: number) => {
      frames++;
      if (t - last >= 500) {
        setFps(Math.round((frames * 1000) / (t - last)));
        frames = 0;
        last = t;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div className="fps-counter">{fps} FPS</div>;
}

export function Hud() {
  const hud = useStore((s) => s.hud);
  const banner = useStore((s) => s.roundBanner);
  const buyOpen = useStore((s) => s.buyOpen);
  const hitmarkerRaw = useStore((s) => s.hitmarkerAt);
  const headshotAt = useStore((s) => s.headshotAt);
  const settings = useStore((s) => s.settings);
  const damagedAtRaw = useStore((s) => s.damagedAt);
  // ignore hit/damage stamps from before this HUD mounted (stale from a previous match)
  const born = useRef(performance.now());
  const damagedAt = damagedAtRaw >= born.current ? damagedAtRaw : 0;
  const hitmarkerAt = hitmarkerRaw >= born.current ? hitmarkerRaw : 0;

  const hpPct = Math.max(0, Math.min(100, hud.hp));
  const lowHp = hud.hp <= 30;

  return (
    <div className="hud">
      {settings.showFps && <FpsCounter />}

      {/* damage flash */}
      {damagedAt > 0 && <div key={damagedAt} className="damage-flash" />}

      {/* scope */}
      {hud.scoped && (
        <div className="scope">
          <div className="scope-ring" />
          <div className="scope-line h" />
          <div className="scope-line v" />
        </div>
      )}

      {/* crosshair */}
      {!hud.scoped && !hud.dead && (
        <Crosshair gap={5 + Math.min(40, hud.spread * 400)} color={settings.crosshairColor} size={settings.crosshairSize} dot={settings.crosshairDot}>
          {hitmarkerAt > 0 && (
            <div key={hitmarkerAt} className={`hitmarker ${headshotAt === hitmarkerAt ? 'hs' : ''}`}>
              <i /><i /><i /><i />
            </div>
          )}
        </Crosshair>
      )}

      {/* top center: score + timer */}
      <div className="topbar">
        <div className="score ct-side">
          <span className="score-label">CT</span>
          <span className="score-num">{hud.scoreCT}</span>
          <span className="alive-dots">{'●'.repeat(hud.aliveCT)}</span>
        </div>
        <div className="timer-block">
          <span className={`timer ${hud.phase === 'buy' ? 'buy-time' : ''} ${hud.timer < 10 && hud.phase === 'live' ? 'urgent' : ''}`}>
            {fmtTime(hud.timer)}
          </span>
          <span className="round-label">ROUND {hud.round}</span>
        </div>
        <div className="score t-side">
          <span className="alive-dots">{'●'.repeat(hud.aliveT)}</span>
          <span className="score-num">{hud.scoreT}</span>
          <span className="score-label">T</span>
        </div>
      </div>

      <KillFeed />
      <BombStatus hud={hud} />

      {/* banner */}
      {banner && <div className="banner">{banner}</div>}
      {hud.phase === 'buy' && !buyOpen && !hud.dead && (
        <div className="buy-hint">PRESS <b>B</b> TO OPEN BUY MENU</div>
      )}
      {hud.reloading && <div className="reload-hint">RELOADING</div>}

      {/* dead overlay */}
      {hud.dead && (
        <div className="dead-overlay">
          <span className="dead-title">ELIMINATED</span>
          <span className="dead-sub">Watching round…</span>
        </div>
      )}

      {/* bottom left: health + money */}
      <div className="hud-bl">
        <div className="money">$ {hud.money.toLocaleString()}</div>
        <div className={`health ${lowHp ? 'low' : ''}`}>
          <span className="hp-num">{hud.hp}</span>
          <div className="hp-bar"><i style={{ transform: `scaleX(${hpPct / 100})` }} /></div>
        </div>
      </div>

      {/* bottom right: ammo */}
      <div className="hud-br">
        <span className="weapon-name">{hud.weaponName}</span>
        <div className="ammo">
          {hud.mag >= 0 ? (
            <>
              <span className="mag">{hud.mag}</span>
              <span className="reserve">/ {hud.reserve}</span>
            </>
          ) : (
            <span className="mag">—</span>
          )}
        </div>
      </div>
    </div>
  );
}
