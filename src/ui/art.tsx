import { useMemo } from 'react';
import { GRID, GRID_H, GRID_UP, GRID_W } from '../game/mapgrid';
import type { ModeId, WeaponId } from '../game/types';

/** All imagery is authored SVG: the game ships no image files. */

// ── hero poster ─────────────────────────────────────────────────

function Operator() {
  const dark = '#0c0a07';
  const parts = (
    <>
      {/* legs + boots */}
      <path d="M70 214 L113 214 L108 326 L87 326 Z" />
      <path d="M113 214 L152 214 L140 328 L116 328 Z" />
      <path d="M82 324 L110 324 L112 342 L76 342 Z" />
      <path d="M112 326 L142 326 L148 344 L110 344 Z" />
      {/* torso + vest */}
      <path d="M58 72 L140 66 L154 150 L151 216 L64 220 L55 150 Z" />
      {/* head + helmet */}
      <path d="M78 42 Q78 12 106 12 Q134 12 134 44 L134 54 L78 54 Z" />
      <rect x="95" y="54" width="18" height="14" />
      {/* rifle */}
      <path d="M-70 104 L12 104 L12 100 L92 98 L152 94 L158 120 L96 122 L84 122 L-70 112 Z" />
      <path d="M66 120 L84 120 L88 152 L70 152 Z" />
      <rect x="22" y="92" width="28" height="6" />
      {/* arms */}
      <path d="M70 82 L26 104 L8 108 L10 124 L44 122 L84 112 Z" />
      <path d="M126 82 L148 98 L112 128 L90 124 Z" />
    </>
  );
  return (
    <g>
      <g fill="#e8a33d" opacity="0.55" transform="translate(3 -1)">{parts}</g>
      <g fill={dark}>{parts}</g>
      {/* visor + vest plate detail */}
      <rect x="82" y="40" width="46" height="11" fill="#e8a33d" opacity="0.22" />
      <path d="M72 96 L136 92 L142 150 L70 152 Z" fill="none" stroke="#e8a33d" strokeOpacity="0.18" strokeWidth="1.5" />
      <path d="M74 160 L140 158 M74 172 L142 170" stroke="#e8a33d" strokeOpacity="0.14" strokeWidth="1.5" />
    </g>
  );
}

export function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 900 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0d0b09" />
          <stop offset="0.55" stopColor="#2a1a0e" />
          <stop offset="1" stopColor="#5a3412" />
        </linearGradient>
        <radialGradient id="sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd58a" />
          <stop offset="0.55" stopColor="#e8a33d" />
          <stop offset="1" stopColor="#e8a33d" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a130c" />
          <stop offset="1" stopColor="#0b0907" />
        </linearGradient>
        <filter id="grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" />
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 0.85  0 0 0 0 0.6  0 0 0 0.5 0" />
        </filter>
      </defs>
      <rect width="900" height="620" fill="url(#sky)" />

      <g transform="translate(0 -130)">
      <g className="hero-l1">
        <circle cx="560" cy="360" r="210" fill="url(#sun)" opacity="0.9" />
        <circle cx="560" cy="360" r="150" fill="none" stroke="#e8a33d" strokeOpacity="0.28" />
        <circle cx="560" cy="360" r="230" fill="none" stroke="#e8a33d" strokeOpacity="0.14" strokeDasharray="3 9" />
        <circle cx="560" cy="360" r="300" fill="none" stroke="#e8a33d" strokeOpacity="0.08" />
        <path d="M0 330 H900 M0 400 H900" stroke="#e8a33d" strokeOpacity="0.06" />
      </g>

      <g className="hero-l2">
        {/* distant skyline */}
        <path
          d="M0 420 L0 372 L40 372 L40 352 L86 352 L86 380 L130 380 L130 340 L150 330 L170 340 L170 388 L240 388 L240 362 L300 362 L300 392
             L360 392 L360 366 L392 366 L392 318 L398 306 L404 318 L404 366 L460 366 L460 384 L520 384 L520 356 L580 356 L580 396 L640 396
             L640 370 L704 370 L704 346 L736 346 L736 392 L800 392 L800 364 L860 364 L860 388 L900 388 L900 420 Z"
          fill="#22170d"
        />
      </g>

      <g className="hero-l3">
        {/* mid buildings */}
        <path
          d="M0 470 L0 410 L70 410 L70 392 L150 392 L150 430 L210 430 L210 400 L300 400 L300 444 L360 444 L360 420 L420 420 L420 470 Z"
          fill="#17110a"
        />
        <path
          d="M610 470 L610 424 L668 424 L668 396 L760 396 L760 418 L820 418 L820 380 L900 380 L900 470 Z"
          fill="#17110a"
        />
        <g fill="#e8a33d" opacity="0.25">
          <rect x="84" y="404" width="10" height="6" />
          <rect x="112" y="404" width="10" height="6" />
          <rect x="228" y="414" width="12" height="6" />
          <rect x="682" y="408" width="10" height="6" />
          <rect x="716" y="408" width="10" height="6" />
          <rect x="842" y="394" width="10" height="6" />
        </g>
      </g>

      <rect y="452" width="900" height="320" fill="url(#ground)" />
      <g stroke="#e8a33d" strokeOpacity="0.12" fill="none">
        <path d="M450 452 L-120 620 M450 452 L100 620 M450 452 L450 620 M450 452 L800 620 M450 452 L1020 620" />
        <path d="M0 500 H900 M0 548 H900 M0 598 H900" />
      </g>

      <g className="hero-l4" transform="translate(500 178) scale(1.18)">
        <Operator />
      </g>

      {/* target reticle on the left */}
      <g className="hero-reticle" transform="translate(170 300)" fill="none" stroke="#e8a33d">
        <circle r="46" strokeOpacity="0.55" strokeWidth="1.5" />
        <circle r="3" fill="#e8a33d" stroke="none" />
        <path d="M0 -70 V-30 M0 30 V70 M-70 0 H-30 M30 0 H70" strokeOpacity="0.7" strokeWidth="1.5" />
      </g>
      </g>

      <rect width="900" height="620" filter="url(#grain)" opacity="0.1" />
    </svg>
  );
}

// ── map thumbnail (drawn from the real level grid) ─────────────

type Highlight = 'none' | 'sites' | 'spawns';

export function MapThumb({ highlight = 'none' }: { highlight?: Highlight }) {
  const cells = useMemo(() => {
    const out: { x: number; y: number; w: number; fill: string; opacity?: number }[] = [];
    const fillFor = (ch: string): [string, number?] | null => {
      switch (ch) {
        case '#': return ['#34291b'];
        case 'h': return ['#5a4730'];
        case 'r': case '<': case '>': case '^': case 'v': return ['#2b2217'];
        case 'c': return ['#7a532c'];
        case 'A': case 'B': return ['#e8a33d', highlight === 'sites' ? 0.9 : 0.35];
        case 'C': return ['#6ea8dc', highlight === 'spawns' ? 0.85 : 0.4];
        case 'T': return ['#d9954e', highlight === 'spawns' ? 0.85 : 0.4];
        default: return null;
      }
    };
    for (let r = 0; r < GRID_H; r++) {
      let start = -1;
      let key = '';
      const flush = (end: number) => {
        if (start < 0) return;
        const f = fillFor(key)!;
        out.push({ x: start, y: r, w: end - start, fill: f[0], opacity: f[1] });
        start = -1;
      };
      for (let c = 0; c <= GRID_W; c++) {
        const ch = c < GRID_W ? GRID[r][c] : '';
        const f = ch ? fillFor(ch) : null;
        if (f && ch === key && start >= 0) continue;
        flush(c);
        if (f) { start = c; key = ch; }
      }
    }
    const upper: { x: number; y: number }[] = [];
    for (let r = 0; r < GRID_H; r++) for (let c = 0; c < GRID_W; c++) if (GRID_UP[r][c] === 'u') upper.push({ x: c, y: r });
    return { out, upper };
  }, [highlight]);

  return (
    <svg className="map-thumb" viewBox={`0 0 ${GRID_W} ${GRID_H}`} preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges" aria-hidden="true">
      <rect width={GRID_W} height={GRID_H} fill="#15110c" />
      {cells.out.map((c, i) => (
        <rect key={i} x={c.x} y={c.y} width={c.w} height={1} fill={c.fill} opacity={c.opacity} />
      ))}
      {cells.upper.map((c, i) => (
        <rect key={`u${i}`} x={c.x + 0.28} y={c.y + 0.28} width={0.44} height={0.44} fill="#e8a33d" opacity={0.22} />
      ))}
    </svg>
  );
}

// ── mode art ────────────────────────────────────────────────────

export function ModeArt({ id }: { id: ModeId }) {
  return (
    <div className="mode-art">
      <MapThumb highlight={id === 'bombDefuse' ? 'sites' : 'spawns'} />
      <svg className="mode-glyph" viewBox="0 0 160 100" aria-hidden="true">
        {id === 'elim5v5' && (
          <g>
            {[0, 1, 2, 3, 4].map((i) => <circle key={`c${i}`} cx={20 + (i % 3) * 14} cy={30 + Math.floor(i / 3) * 22 + (i % 3) * 3} r="5" fill="#6ea8dc" />)}
            {[0, 1, 2, 3, 4].map((i) => <circle key={`t${i}`} cx={140 - (i % 3) * 14} cy={30 + Math.floor(i / 3) * 22 + (i % 3) * 3} r="5" fill="#d9954e" />)}
            <g fill="none" stroke="#e8a33d" strokeWidth="2">
              <circle cx="80" cy="50" r="16" />
              <path d="M80 26 V38 M80 62 V74 M56 50 H68 M92 50 H104" />
            </g>
            <text x="80" y="92" textAnchor="middle" fill="#e8e6e1" fontSize="11" letterSpacing="4" fontWeight="700">5 v 5</text>
          </g>
        )}
        {id === 'bombDefuse' && (
          <g>
            <rect x="46" y="22" width="68" height="44" fill="#14100b" stroke="#e8a33d" strokeWidth="2" />
            <rect x="54" y="30" width="34" height="16" fill="#0a0806" stroke="#d4494f" strokeWidth="1.5" />
            <text x="71" y="43" textAnchor="middle" fill="#d4494f" fontSize="12" fontWeight="700" fontFamily="monospace">0:40</text>
            <circle cx="102" cy="38" r="5" fill="#d4494f" />
            <path d="M54 66 Q40 84 22 78 M80 66 Q80 86 96 90 M106 66 Q120 82 140 74" fill="none" stroke="#e8a33d" strokeWidth="2" />
            <text x="26" y="20" fill="#e8e6e1" fontSize="13" fontWeight="700">A</text>
            <text x="134" y="20" fill="#e8e6e1" fontSize="13" fontWeight="700">B</text>
          </g>
        )}
        {id === 'solo1v5' && (
          <g>
            {[0, 1, 2, 3, 4].map((i) => {
              const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
              return <circle key={i} cx={80 + Math.cos(a) * 44} cy={46 + Math.sin(a) * 30} r="5.5" fill="#d4494f" />;
            })}
            <circle cx="80" cy="46" r="8" fill="#e8a33d" />
            <circle cx="80" cy="46" r="17" fill="none" stroke="#e8a33d" strokeWidth="1.5" strokeDasharray="3 4" />
            <text x="80" y="94" textAnchor="middle" fill="#e8e6e1" fontSize="11" letterSpacing="4" fontWeight="700">1 v 5</text>
          </g>
        )}
      </svg>
    </div>
  );
}

// ── weapons ─────────────────────────────────────────────────────

export function WeaponArt({ id }: { id: WeaponId }) {
  const wood = '#8a5a2b';
  return (
    <svg className="weapon-art" viewBox="0 0 200 64" role="img" aria-label={id} fill="currentColor">
      {id === 'knife' && (
        <g>
          <path d="M70 30 L150 20 L176 30 L150 36 L70 38 Z" />
          <rect x="22" y="26" width="46" height="13" rx="2" fill={wood} />
          <rect x="66" y="21" width="5" height="23" />
        </g>
      )}
      {id === 'pistol' && (
        <g>
          <rect x="62" y="16" width="84" height="14" />
          <rect x="146" y="19" width="14" height="8" />
          <path d="M70 30 L96 30 L90 58 L64 58 Z" />
          <path d="M96 30 Q112 30 112 40 L100 40 Z" />
          <rect x="140" y="12" width="4" height="4" />
        </g>
      )}
      {id === 'smg' && (
        <g>
          <rect x="38" y="20" width="102" height="17" />
          <rect x="140" y="25" width="44" height="6" />
          <path d="M38 22 L8 26 L8 44 L14 44 L14 32 L38 32 Z" />
          <path d="M84 37 L98 37 L96 62 L82 62 Z" />
          <path d="M58 37 L72 37 L68 56 L56 56 Z" />
          <rect x="52" y="15" width="70" height="5" />
        </g>
      )}
      {id === 'ak' && (
        <g>
          <path d="M4 24 L46 24 L52 40 L8 46 Z" fill={wood} />
          <rect x="46" y="22" width="62" height="15" />
          <rect x="108" y="25" width="46" height="9" fill={wood} />
          <rect x="154" y="28" width="40" height="4" />
          <rect x="188" y="22" width="4" height="10" />
          <path d="M82 37 Q90 62 112 60 L116 52 Q100 52 98 37 Z" />
          <path d="M56 37 L70 37 L66 54 L54 54 Z" fill={wood} />
          <rect x="60" y="17" width="40" height="5" />
        </g>
      )}
      {id === 'm4' && (
        <g>
          <path d="M6 28 L40 24 L44 40 L6 42 Z" />
          <rect x="40" y="22" width="56" height="16" />
          <rect x="52" y="12" width="30" height="10" />
          <rect x="96" y="25" width="62" height="9" />
          <rect x="158" y="28" width="34" height="4" />
          <rect x="186" y="25" width="8" height="10" />
          <path d="M80 38 L96 38 L94 62 L80 62 Z" />
          <path d="M52 38 L66 38 L62 56 L50 56 Z" />
          <rect x="100" y="20" width="52" height="4" />
        </g>
      )}
      {id === 'sniper' && (
        <g>
          <path d="M2 30 L42 24 L50 42 L12 50 L4 44 Z" fill={wood} />
          <rect x="42" y="24" width="52" height="14" />
          <rect x="94" y="27" width="92" height="6" />
          <rect x="186" y="25" width="8" height="10" />
          <rect x="56" y="8" width="56" height="9" rx="2" />
          <rect x="64" y="16" width="6" height="8" />
          <rect x="98" y="16" width="6" height="8" />
          <rect x="108" y="22" width="8" height="5" />
          <path d="M70 38 L84 38 L82 56 L68 56 Z" />
        </g>
      )}
    </svg>
  );
}

// ── rank insignia ──────────────────────────────────────────────

export function Insignia({ index, size = 64 }: { index: number; size?: number }) {
  const chevrons = Math.min(index, 4);
  const stars = Math.max(0, index - 4);
  const starPath = (cx: number, cy: number, r: number) => {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.45;
      pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
    }
    return pts.join(' ');
  };
  return (
    <svg className="insignia" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`Rank ${index + 1}`}>
      <polygon points="32,2 58,16 58,44 32,62 6,44 6,16" fill="#14100b" stroke="#e8a33d" strokeWidth="2.5" />
      <polygon points="32,8 52,19 52,41 32,56 12,41 12,19" fill="none" stroke="#e8a33d" strokeOpacity="0.3" />
      {index === 0 && <circle cx="32" cy="32" r="5" fill="#e8a33d" />}
      {Array.from({ length: chevrons }).map((_, i) => (
        <path key={i} d={`M18 ${40 - i * 7} L32 ${30 - i * 7} L46 ${40 - i * 7}`} fill="none" stroke="#e8a33d" strokeWidth="3.5" strokeLinecap="square" />
      ))}
      {Array.from({ length: stars }).map((_, i) => (
        <polygon key={i} points={starPath(32 + (i - (stars - 1) / 2) * 11, 20 + (stars > 3 ? (i % 2) * 7 : 0), 5.5)} fill="#f4b654" />
      ))}
    </svg>
  );
}

// ── icons ───────────────────────────────────────────────────────

export type IconName = 'crosshair' | 'head' | 'trophy' | 'flag' | 'check' | 'lock' | 'bolt' | 'star' | 'arrow';

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'square' as const, 'aria-hidden': true };
  switch (name) {
    case 'crosshair': return <svg {...common}><circle cx="12" cy="12" r="7" /><path d="M12 2v6M12 16v6M2 12h6M16 12h6" /></svg>;
    case 'head': return <svg {...common}><path d="M6 20V10a6 6 0 0 1 12 0v10M9 14h6" /></svg>;
    case 'trophy': return <svg {...common}><path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H3v2a4 4 0 0 0 4 4M17 6h4v2a4 4 0 0 1-4 4M12 15v4M8 21h8" /></svg>;
    case 'flag': return <svg {...common}><path d="M5 21V4M5 4h13l-3 4 3 4H5" /></svg>;
    case 'check': return <svg {...common}><path d="M4 12l5 5L20 6" /></svg>;
    case 'lock': return <svg {...common}><rect x="5" y="11" width="14" height="10" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
    case 'bolt': return <svg {...common}><path d="M13 2L5 14h6l-1 8 8-12h-6z" /></svg>;
    case 'star': return <svg {...common}><path d="M12 3l2.6 5.6 6 .7-4.4 4.1 1.2 6L12 16.5 6.6 19.4l1.2-6L3.4 9.3l6-.7z" /></svg>;
    case 'arrow': return <svg {...common}><path d="M4 12h15M13 6l6 6-6 6" /></svg>;
  }
}
