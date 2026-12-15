import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_DISPLAY } from './StudioTheme';

export type PinColor = 'red' | 'green' | 'yellow' | 'blue';

export interface AnimatedPin {
  color: PinColor;
  row: number;
  col: number;
  lift?: number;
  scale?: number;
  shielded?: boolean;
  frozen?: boolean;
  opacity?: number;
}

export interface BoardCalloutBubble {
  row: number;
  col: number;
  text: string;
  bg?: string;
  textColor?: string;
  scale?: number;
}

export interface AnimatedLudoBoardProps {
  size?: number;
  pins: AnimatedPin[];
  crates?: [number, number][];
  wormholes?: [[number, number], [number, number]];
  wall?: [number, number];
  landmine?: [number, number];
  fireTrail?: [number, number][];
  blastTiles?: [number, number][];
  strikeTarget?: { row: number; col: number; progress: number; blocked?: boolean };
  lightningTargets?: Array<{ row: number; col: number; progress: number }>;
  swapArc?: { from: [number, number]; to: [number, number]; progress: number };
  shockwave?: { row: number; col: number; progress: number; color: string };
  reverseRing?: { progress: number };
  callout?: BoardCalloutBubble;
  teamLinkOpacity?: number;
  highlightExposedRing?: [number, number];
}

const PIN_PALETTE: Record<PinColor, { light: string; main: string; dark: string }> = {
  red: { light: '#FB7185', main: '#E11D48', dark: '#9F1239' },
  green: { light: '#4ADE80', main: '#16A34A', dark: '#166534' },
  yellow: { light: '#FEF08A', main: '#F59E0B', dark: '#B45309' },
  blue: { light: '#60A5FA', main: '#2563EB', dark: '#1E40AF' },
};

export const MiniDie3D: React.FC<{ value: number; size?: number; goldenSix?: boolean; spinning?: boolean }> = ({
  value,
  size = 64,
  goldenSix = false,
  spinning = false,
}) => {
  const frame = useCurrentFrame();
  const rot = spinning ? Math.sin(frame * 0.7) * 18 : 0;
  const pipMap: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]],
  };
  const pips = pipMap[Math.max(1, Math.min(6, Math.round(value)))] || pipMap[6];

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.24,
        background:
          goldenSix && value === 6
            ? 'linear-gradient(180deg, #FEF08A 0%, #FACC15 55%, #F59E0B 100%)'
            : 'linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 70%, #E2E8F0 100%)',
        border: '4px solid #111827',
        boxShadow: '0 6px 0 #111827, inset 0 4px 0 rgba(255,255,255,0.75)',
        position: 'relative',
        transform: `rotate(${rot}deg)`,
        flexShrink: 0,
      }}
    >
      {pips.map(([px, py], i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: `${px}%`,
            top: `${py}%`,
            width: size * 0.18,
            height: size * 0.18,
            borderRadius: 999,
            background: value === 6 ? '#E11D48' : '#111827',
            transform: 'translate(-50%, -50%)',
          }}
        />
      ))}
    </div>
  );
};

export const AnimatedLudoBoard: React.FC<AnimatedLudoBoardProps> = ({
  size = 520,
  pins,
  crates = [],
  wormholes,
  wall,
  landmine,
  fireTrail = [],
  blastTiles = [],
  strikeTarget,
  lightningTargets = [],
  swapArc,
  shockwave,
  reverseRing,
  callout,
  teamLinkOpacity = 0,
  highlightExposedRing,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;
  const cell = size / 15;

  const homeRuns: Array<{ r: number; c: number; fill: string }> = [];
  for (let i = 1; i <= 5; i++) {
    homeRuns.push({ r: 7, c: i, fill: '#E11D48' });
    homeRuns.push({ r: i, c: 7, fill: '#16A34A' });
    homeRuns.push({ r: 7, c: 14 - i, fill: '#EAB308' });
    homeRuns.push({ r: 14 - i, c: 7, fill: '#2563EB' });
  }
  homeRuns.push(
    { r: 6, c: 1, fill: '#E11D48' },
    { r: 1, c: 8, fill: '#16A34A' },
    { r: 8, c: 13, fill: '#EAB308' },
    { r: 13, c: 6, fill: '#2563EB' }
  );

  const yards: Array<{ r: number; c: number; color: PinColor; label: string }> = [
    { r: 0, c: 0, color: 'red', label: 'YOU' },
    { r: 0, c: 9, color: 'green', label: 'ELENA' },
    { r: 9, c: 9, color: 'yellow', label: 'ALLY' },
    { r: 9, c: 0, color: 'blue', label: 'VIKRAM' },
  ];

  // Safe Stars + Start square shield indicators
  const stars: [number, number][] = [
    [2, 6],
    [6, 12],
    [12, 8],
    [8, 2],
  ];

  const startStars: [number, number][] = [
    [6, 1],
    [1, 8],
    [8, 13],
    [13, 6],
  ];

  const calloutBounce = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 200 },
  });

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 28,
        padding: 10,
        background: '#0F172A',
        border: '5px solid #111827',
        boxShadow: '0 14px 0 #111827, 0 24px 48px rgba(15,23,42,0.45)',
        position: 'relative',
      }}
    >
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${size} ${size}`}
        style={{ display: 'block', borderRadius: 20, overflow: 'visible' }}
      >
        <defs>
          <clipPath id="boardInteriorClip">
            <rect x={0} y={0} width={size} height={size} rx={18} />
          </clipPath>
          {(Object.keys(PIN_PALETTE) as PinColor[]).map((c) => (
            <linearGradient key={c} id={`pinGrad-${c}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={PIN_PALETTE[c].light} />
              <stop offset="55%" stopColor={PIN_PALETTE[c].main} />
              <stop offset="100%" stopColor={PIN_PALETTE[c].dark} />
            </linearGradient>
          ))}
        </defs>

        <g clipPath="url(#boardInteriorClip)">
          {/* Slate outer track */}
          <rect x={0} y={0} width={size} height={size} fill="#1E293B" />

          {/* Grid lines */}
          {Array.from({ length: 14 }, (_, i) => (
            <g key={i} stroke="rgba(148,163,184,0.22)" strokeWidth={1.3}>
              <line x1={(i + 1) * cell} y1={0} x2={(i + 1) * cell} y2={size} />
              <line x1={0} y1={(i + 1) * cell} x2={size} y2={(i + 1) * cell} />
            </g>
          ))}

          {/* Colored Home Columns & Start Squares */}
          {homeRuns.map((sq, idx) => (
            <rect
              key={idx}
              x={sq.c * cell + 1}
              y={sq.r * cell + 1}
              width={cell - 2}
              height={cell - 2}
              fill={sq.fill}
            />
          ))}

          {/* Home entry arrows (so viewers instantly see where safe Home Stretch begins!) */}
          <text x={0.5 * cell} y={7.55 * cell} textAnchor="middle" dominantBaseline="middle" fill="#FB7185" fontSize={cell * 0.56} fontWeight={900}>
            →
          </text>
          <text x={7.5 * cell} y={0.55 * cell} textAnchor="middle" dominantBaseline="middle" fill="#4ADE80" fontSize={cell * 0.56} fontWeight={900}>
            ↓
          </text>
          <text x={14.5 * cell} y={7.55 * cell} textAnchor="middle" dominantBaseline="middle" fill="#FEF08A" fontSize={cell * 0.56} fontWeight={900}>
            ←
          </text>
          <text x={7.5 * cell} y={14.55 * cell} textAnchor="middle" dominantBaseline="middle" fill="#60A5FA" fontSize={cell * 0.56} fontWeight={900}>
            ↑
          </text>

          {/* 4 Corner Yards */}
          {yards.map((yd) => {
            const x0 = yd.c * cell;
            const y0 = yd.r * cell;
            const s = cell * 6;
            const pal = PIN_PALETTE[yd.color];
            return (
              <g key={yd.color}>
                <rect x={x0} y={y0} width={s} height={s} fill={pal.main} stroke="#111827" strokeWidth={3} />
                <rect
                  x={x0 + cell * 0.7}
                  y={y0 + cell * 0.85}
                  width={s - cell * 1.4}
                  height={s - cell * 1.55}
                  rx={14}
                  fill="#F0F9FF"
                  stroke="#111827"
                  strokeWidth={2.5}
                />
                <text
                  x={x0 + s / 2}
                  y={y0 + cell * 0.48}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={yd.color === 'yellow' ? '#111827' : '#FFFFFF'}
                  fontFamily={FONT_DISPLAY}
                  fontWeight={900}
                  fontSize={cell * 0.42}
                >
                  {yd.label}
                </text>
                {[
                  [1.9, 1.9],
                  [1.9, 4.1],
                  [4.1, 1.9],
                  [4.1, 4.1],
                ].map(([sr, sc], idx) => (
                  <circle
                    key={idx}
                    cx={x0 + sc * cell}
                    cy={y0 + sr * cell}
                    r={cell * 0.56}
                    fill={pal.light}
                    stroke={pal.dark}
                    strokeWidth={2.5}
                  />
                ))}
              </g>
            );
          })}

          {/* Center Home Triangles */}
          <polygon points={`${6 * cell},${6 * cell} ${9 * cell},${6 * cell} ${7.5 * cell},${7.5 * cell}`} fill="#16A34A" stroke="#111827" strokeWidth={2.5} />
          <polygon points={`${9 * cell},${6 * cell} ${9 * cell},${9 * cell} ${7.5 * cell},${7.5 * cell}`} fill="#EAB308" stroke="#111827" strokeWidth={2.5} />
          <polygon points={`${9 * cell},${9 * cell} ${6 * cell},${9 * cell} ${7.5 * cell},${7.5 * cell}`} fill="#2563EB" stroke="#111827" strokeWidth={2.5} />
          <polygon points={`${6 * cell},${9 * cell} ${6 * cell},${6 * cell} ${7.5 * cell},${7.5 * cell}`} fill="#E11D48" stroke="#111827" strokeWidth={2.5} />
          <circle cx={7.5 * cell} cy={7.5 * cell} r={cell * 0.72} fill="#1E3A8A" stroke="#FACC15" strokeWidth={3.2} />
          <text
            x={7.5 * cell}
            y={7.58 * cell}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={cell * 0.78}
            fill="#FACC15"
          >
            👑
          </text>

          {/* Safe Stars & Start Stars */}
          {stars.map(([r, c], i) => (
            <text
              key={`star-${i}`}
              x={(c + 0.5) * cell}
              y={(r + 0.55) * cell}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#60A5FA"
              fontSize={cell * 0.66}
              fontWeight={900}
            >
              ★
            </text>
          ))}
          {startStars.map(([r, c], i) => (
            <text
              key={`sstar-${i}`}
              x={(c + 0.5) * cell}
              y={(r + 0.55) * cell}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="rgba(255,255,255,0.9)"
              fontSize={cell * 0.56}
              fontWeight={900}
            >
              ★
            </text>
          ))}

          {/* Cluster Grenade AOE Blast Tiles */}
          {blastTiles.map(([r, c], idx) => (
            <rect
              key={`blast-${idx}`}
              x={c * cell + 2}
              y={r * cell + 2}
              width={cell - 4}
              height={cell - 4}
              rx={6}
              fill="rgba(225, 29, 72, 0.52)"
              stroke="#FEF08A"
              strokeWidth={2.4}
            />
          ))}

          {/* Exposed Danger Target Crosshair Ring */}
          {highlightExposedRing && (
            <g>
              <circle
                cx={(highlightExposedRing[1] + 0.5) * cell}
                cy={(highlightExposedRing[0] + 0.5) * cell}
                r={cell * (0.58 + Math.sin(timeSec * 10) * 0.08)}
                fill="rgba(225, 29, 72, 0.25)"
                stroke="#FB7185"
                strokeWidth={3.5}
                strokeDasharray="6 4"
              />
            </g>
          )}

          {/* Fire Trail ("Don't Follow") */}
          {fireTrail.map(([r, c], idx) => (
            <g key={`fire-${idx}`}>
              <rect
                x={c * cell + 3}
                y={r * cell + 3}
                width={cell - 6}
                height={cell - 6}
                rx={7}
                fill="rgba(249, 115, 22, 0.88)"
                stroke="#FEF08A"
                strokeWidth={2.5}
              />
              <text
                x={(c + 0.5) * cell}
                y={(r + 0.56) * cell}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={cell * 0.5}
              >
                🔥
              </text>
            </g>
          ))}

          {/* Mystery ? Crates */}
          {crates.map(([r, c], idx) => {
            const bob = Math.sin(timeSec * 5 + idx) * 2.4;
            const cs = cell * 0.78;
            const cx = (c + 0.5) * cell;
            const cy = (r + 0.5) * cell + bob;
            return (
              <g key={`crate-${idx}`}>
                <rect
                  x={cx - cs / 2}
                  y={cy - cs / 2}
                  width={cs}
                  height={cs}
                  rx={7}
                  fill="#1E1B4B"
                  stroke="#FACC15"
                  strokeWidth={2.8}
                />
                <rect
                  x={cx - cs * 0.34}
                  y={cy - cs * 0.34}
                  width={cs * 0.68}
                  height={cs * 0.68}
                  rx={4}
                  fill="#F59E0B"
                />
                <text
                  x={cx}
                  y={cy + 1}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#111827"
                  fontFamily={FONT_DISPLAY}
                  fontWeight={900}
                  fontSize={cell * 0.48}
                >
                  ?
                </text>
              </g>
            );
          })}

          {/* Barricade Wall */}
          {wall && (
            <g>
              <rect
                x={wall[1] * cell + 2}
                y={wall[0] * cell + 2}
                width={cell - 4}
                height={cell - 4}
                rx={7}
                fill="#2563EB"
                stroke="#93C5FD"
                strokeWidth={3.2}
              />
              <text
                x={(wall[1] + 0.5) * cell}
                y={(wall[0] + 0.55) * cell}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={cell * 0.5}
              >
                🧱
              </text>
            </g>
          )}

          {/* Plasma Landmine */}
          {landmine && (
            <g>
              <circle
                cx={(landmine[1] + 0.5) * cell}
                cy={(landmine[0] + 0.5) * cell}
                r={cell * (0.38 + Math.sin(timeSec * 12) * 0.06)}
                fill="#E11D48"
                stroke="#FEF08A"
                strokeWidth={3}
              />
              <circle
                cx={(landmine[1] + 0.5) * cell}
                cy={(landmine[0] + 0.5) * cell}
                r={cell * 0.14}
                fill="#FEF08A"
              />
            </g>
          )}

          {/* Wormhole Rift Portals */}
          {wormholes && (
            <g>
              <path
                d={`M ${(wormholes[0][1] + 0.5) * cell} ${(wormholes[0][0] + 0.5) * cell} Q ${7.5 * cell} ${7.5 * cell} ${(wormholes[1][1] + 0.5) * cell} ${(wormholes[1][0] + 0.5) * cell}`}
                fill="none"
                stroke="#818CF8"
                strokeWidth={5.5}
                strokeDasharray="10 8"
                strokeDashoffset={-timeSec * 65}
              />
              {wormholes.map(([wr, wc], idx) => (
                <g key={`wh-${idx}`}>
                  <circle
                    cx={(wc + 0.5) * cell}
                    cy={(wr + 0.5) * cell}
                    r={cell * 0.5}
                    fill="#312E81"
                    stroke="#A5B4FC"
                    strokeWidth={3.5}
                  />
                  <circle
                    cx={(wc + 0.5) * cell}
                    cy={(wr + 0.5) * cell}
                    r={cell * 0.24}
                    fill="#38BDF8"
                  />
                </g>
              ))}
            </g>
          )}

          {/* Quantum Swap Energy Arc */}
          {swapArc && swapArc.progress > 0 && swapArc.progress < 1 && (
            <g opacity={1 - interpolate(swapArc.progress, [0.75, 1], [0, 1], { extrapolateLeft: 'clamp' })}>
              <path
                d={`M ${(swapArc.from[1] + 0.5) * cell} ${(swapArc.from[0] + 0.5) * cell} Q ${7.5 * cell} ${7.5 * cell} ${(swapArc.to[1] + 0.5) * cell} ${(swapArc.to[0] + 0.5) * cell}`}
                fill="none"
                stroke="#A78BFA"
                strokeWidth={9}
                strokeLinecap="round"
              />
              <path
                d={`M ${(swapArc.from[1] + 0.5) * cell} ${(swapArc.from[0] + 0.5) * cell} Q ${7.5 * cell} ${7.5 * cell} ${(swapArc.to[1] + 0.5) * cell} ${(swapArc.to[0] + 0.5) * cell}`}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={3.5}
                strokeDasharray="14 10"
                strokeDashoffset={-timeSec * 120}
              />
            </g>
          )}

          {/* Uno Reverse Spin Ring */}
          {reverseRing && reverseRing.progress > 0 && (
            <g
              transform={`translate(${7.5 * cell}, ${7.5 * cell}) rotate(${interpolate(
                reverseRing.progress,
                [0, 0.35, 1],
                [0, 60, -280]
              )})`}
            >
              <circle
                cx={0}
                cy={0}
                r={cell * 4.4}
                fill="none"
                stroke="#818CF8"
                strokeWidth={8}
                strokeDasharray="24 14"
              />
            </g>
          )}

          {/* 2v2 Diagonal Team Beams */}
          {teamLinkOpacity > 0.01 && (
            <g opacity={teamLinkOpacity}>
              <line
                x1={3 * cell}
                y1={3 * cell}
                x2={12 * cell}
                y2={12 * cell}
                stroke="#FACC15"
                strokeWidth={7}
                strokeDasharray="16 12"
                strokeDashoffset={-timeSec * 65}
              />
              <line
                x1={12 * cell}
                y1={3 * cell}
                x2={3 * cell}
                y2={12 * cell}
                stroke="#38BDF8"
                strokeWidth={7}
                strokeDasharray="16 12"
                strokeDashoffset={-timeSec * 65}
              />
            </g>
          )}
        </g>

        {/* Teardrop Glossy Ludo Pins (unclipped so hops rise cleanly) */}
        {pins.map((pin, idx) => {
          const x = (pin.col + 0.5) * cell;
          const y = (pin.row + 0.5) * cell;
          const lift = pin.lift ?? 0;
          const sc = pin.scale ?? 1;
          const r = cell * 0.45 * sc;
          const py = y - lift * cell * 0.95;

          return (
            <g key={`pin-${pin.color}-${idx}`} opacity={pin.opacity ?? 1}>
              <ellipse
                cx={x}
                cy={y + cell * 0.16}
                rx={r * (0.9 - lift * 0.15)}
                ry={r * 0.4}
                fill="rgba(15,23,42,0.42)"
              />
              <path
                d={`M ${x} ${py + r * 0.55} C ${x - r * 1.12} ${py - r * 0.1}, ${x - r * 0.95} ${py - r * 1.45}, ${x} ${py - r * 1.45} C ${x + r * 0.95} ${py - r * 1.45}, ${x + r * 1.12} ${py - r * 0.1}, ${x} ${py + r * 0.55} Z`}
                fill={`url(#pinGrad-${pin.color})`}
                stroke="#111827"
                strokeWidth={3}
              />
              <circle cx={x} cy={py - r * 0.55} r={r * 0.42} fill="#FFFFFF" stroke="#111827" strokeWidth={2} />
              <circle cx={x - r * 0.15} cy={py - r * 0.72} r={r * 0.14} fill="#FFFFFF" />
              {pin.shielded && (
                <circle
                  cx={x}
                  cy={py - r * 0.45}
                  r={r * 1.42}
                  fill="rgba(56,189,248,0.28)"
                  stroke="#38BDF8"
                  strokeWidth={4}
                />
              )}
              {pin.frozen && (
                <g>
                  <rect
                    x={x - r * 1.15}
                    y={py - r * 1.6}
                    width={r * 2.3}
                    height={r * 2.3}
                    rx={8}
                    fill="rgba(165,243,252,0.45)"
                    stroke="#06B6D4"
                    strokeWidth={3.5}
                  />
                </g>
              )}
            </g>
          );
        })}

        {/* Orbital Strike Sky Beam (stops at Shield Dome if blocked!) */}
        {strikeTarget && strikeTarget.progress > 0 && strikeTarget.progress < 1 && (
          <g opacity={1 - interpolate(strikeTarget.progress, [0.7, 1], [0, 1], { extrapolateLeft: 'clamp' })}>
            <rect
              x={(strikeTarget.col + 0.5) * cell - cell * 0.75 * strikeTarget.progress}
              y={-180}
              width={cell * 1.5 * strikeTarget.progress}
              height={(strikeTarget.row + 0.5) * cell + (strikeTarget.blocked ? 150 : 180)}
              fill="rgba(251, 113, 133, 0.76)"
            />
            <rect
              x={(strikeTarget.col + 0.5) * cell - cell * 0.28 * strikeTarget.progress}
              y={-180}
              width={cell * 0.56 * strikeTarget.progress}
              height={(strikeTarget.row + 0.5) * cell + (strikeTarget.blocked ? 150 : 180)}
              fill="#FFFFFF"
            />
            {strikeTarget.blocked && (
              <circle
                cx={(strikeTarget.col + 0.5) * cell}
                cy={(strikeTarget.row + 0.5) * cell}
                r={cell * 1.35 * strikeTarget.progress}
                fill="rgba(56,189,248,0.25)"
                stroke="#38BDF8"
                strokeWidth={7}
              />
            )}
          </g>
        )}

        {/* Twin Sky Lightning Jagged Bolts */}
        {lightningTargets.map((lt, idx) => {
          if (lt.progress <= 0 || lt.progress >= 1) return null;
          const tx = (lt.col + 0.5) * cell;
          const ty = (lt.row + 0.5) * cell;
          const op = 1 - interpolate(lt.progress, [0.55, 1], [0, 1], { extrapolateLeft: 'clamp' });
          return (
            <polyline
              key={`bolt-${idx}`}
              points={`${tx - 16},-140 ${tx + 22},${ty * 0.35} ${tx - 18},${ty * 0.65} ${tx + 12},${ty * 0.85} ${tx},${ty}`}
              fill="none"
              stroke="#FEF08A"
              strokeWidth={10}
              strokeLinejoin="round"
              opacity={op}
            />
          );
        })}

        {/* Shockwave Ring & Spark Burst */}
        {shockwave && shockwave.progress > 0 && shockwave.progress < 1 && (
          <g opacity={1 - shockwave.progress}>
            <circle
              cx={(shockwave.col + 0.5) * cell}
              cy={(shockwave.row + 0.5) * cell}
              r={interpolate(shockwave.progress, [0, 1], [12, cell * 4.4])}
              fill="none"
              stroke={shockwave.color}
              strokeWidth={interpolate(shockwave.progress, [0, 1], [16, 2])}
            />
            {Array.from({ length: 10 }, (_, i) => {
              const ang = (i / 10) * Math.PI * 2;
              const dist = interpolate(shockwave.progress, [0, 1], [18, cell * 4.6]);
              return (
                <circle
                  key={i}
                  cx={(shockwave.col + 0.5) * cell + Math.cos(ang) * dist}
                  cy={(shockwave.row + 0.5) * cell + Math.sin(ang) * dist}
                  r={interpolate(shockwave.progress, [0, 1], [9, 2])}
                  fill={i % 2 === 0 ? '#FEF08A' : shockwave.color}
                />
              );
            })}
          </g>
        )}
      </svg>

      {/* Floating Comic/Arcade Reaction Callout Bubble right on the Board */}
      {callout && (
        <div
          style={{
            position: 'absolute',
            left: Math.max(24, Math.min(size - 240, (callout.col + 0.5) * cell - 80)),
            top: Math.max(18, (callout.row - 1.2) * cell),
            padding: '8px 18px',
            borderRadius: 18,
            background: callout.bg || '#FEF08A',
            color: callout.textColor || '#111827',
            border: '4px solid #111827',
            boxShadow: '0 6px 0 #111827',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 22,
            whiteSpace: 'nowrap',
            transform: `scale(${(callout.scale ?? 1) * calloutBounce})`,
            zIndex: 50,
            pointerEvents: 'none',
          }}
        >
          {callout.text}
        </div>
      )}
    </div>
  );
};
