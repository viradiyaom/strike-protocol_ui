import type { MatchLike } from '../progress';

/** Small presentational SVG charts for the career screen. */

export function Ring({ pct, label, sub, size = 84 }: { pct: number | null; label: string; sub: string; size?: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const v = pct === null ? 0 : Math.max(0, Math.min(1, pct));
  return (
    <div className="ring" role="img" aria-label={`${sub}: ${pct === null ? 'no data' : label}`}>
      <svg width={size} height={size} viewBox="0 0 84 84">
        <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="7" />
        <circle
          className="ring-arc" cx="42" cy="42" r={r} fill="none" stroke="#e8a33d" strokeWidth="7"
          strokeDasharray={`${c * v} ${c}`} transform="rotate(-90 42 42)"
        />
        <text x="42" y="47" textAnchor="middle" fill="#f1ece1" fontSize="17" fontWeight="700" fontFamily="monospace">{pct === null ? '—' : label}</text>
      </svg>
      <span>{sub}</span>
    </div>
  );
}

/** Kills (amber) and deaths (red) for each recent match, oldest on the left, with a win/loss chip underneath. */
export function MatchBars({ matches }: { matches: MatchLike[] }) {
  const max = Math.max(5, ...matches.flatMap((m) => [m.kills, m.deaths]));
  const slot = 100 / 10;
  return (
    <div className="matchbars">
      <svg viewBox="0 0 100 46" preserveAspectRatio="none" role="img" aria-label="Kills and deaths per recent match">
        <line x1="0" x2="100" y1="42" y2="42" stroke="rgba(255,255,255,0.12)" strokeWidth="0.4" vectorEffect="non-scaling-stroke" />
        {matches.map((m, i) => {
          const x = i * slot + slot * 0.14;
          const w = slot * 0.34;
          const kh = (m.kills / max) * 38;
          const dh = (m.deaths / max) * 38;
          return (
            <g key={i}>
              <title>{`${m.won ? 'Win' : 'Loss'} · ${m.kills} kills · ${m.deaths} deaths`}</title>
              <rect x={x} y={42 - kh} width={w} height={kh} fill="#e8a33d" />
              <rect x={x + w + 0.6} y={42 - dh} width={w} height={dh} fill="#d4494f" opacity="0.75" />
            </g>
          );
        })}
      </svg>
      <div className="form-chips" aria-hidden="true">
        {matches.map((m, i) => <span key={i} className={m.won ? 'w' : 'l'}>{m.won ? 'W' : 'L'}</span>)}
      </div>
    </div>
  );
}
