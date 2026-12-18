import React from 'react';
import {
  ArrowLeft,
  Crown,
  Heart,
  HelpCircle,
  MessageSquare,
  RefreshCw,
  Shield,
  Skull,
  Sparkles,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import { Img, interpolate, useCurrentFrame, useVideoConfig, staticFile } from 'remotion';
import { AnimatedPin, BoardCalloutBubble, MiniDie3D, PinColor } from './AnimatedLudoBoard';
import {
  ExactBoardVfxProps,
  ExactCosmicWormholesSvg,
  ExactLandminePieceSvg,
  ExactNoMercyVfxLayer,
} from './ExactNoMercyVfxSvg';
import { RealPowerLucideIcon } from './RealGameAssets';
import { FONT_BODY, FONT_DISPLAY } from './StudioTheme';
import { getPowerByDay, LUDO_CROWN_POWERS, SUIT_THEME } from '../data/powers';

export interface ExactSeatHudState {
  color: PinColor;
  name: string;
  avatar: string;
  statusTag?: string; // e.g., 'YOUR TURN', 'WAIT TURN', 'ROLLED 5', 'ROLLED 3', 'FROZEN'
  lives?: number;
  score?: number;
  shielded?: boolean;
  frozen?: boolean;
  eliminated?: boolean;
  teamLabel?: string;
}

export interface ExactMatchArenaProps {
  modeLabel: string;
  turnDirection?: 1 | -1;
  chaseTimerText?: string;
  royaleAliveText?: string;
  activeTurnColor: PinColor;
  turnTimerProgress?: number; // 0..1 remaining
  seats: Record<PinColor, ExactSeatHudState>;

  // Board state
  pins: Array<AnimatedPin & { movable?: boolean }>;
  crates?: [number, number][];
  wormholes?: [[number, number], [number, number]];
  wall?: [number, number];
  landmine?: [number, number];
  fireTrail?: [number, number][];
  blastTiles?: [number, number][];
  strikeTarget?: { row: number; col: number; progress: number; blocked?: boolean };
  lightningTargets?: Array<{ row: number; col: number; progress: number }>;
  swapArc?: { from: [number, number]; to: [number, number]; progress: number };
  orbitalStrikeFx?: ExactBoardVfxProps['orbitalStrikeFx'];
  clusterGrenadeFx?: ExactBoardVfxProps['clusterGrenadeFx'];
  skyLightningFx?: ExactBoardVfxProps['skyLightningFx'];
  cryoFreezeFx?: ExactBoardVfxProps['cryoFreezeFx'];
  ironShieldCastFx?: ExactBoardVfxProps['ironShieldCastFx'];
  quantumSwapFx?: ExactBoardVfxProps['quantumSwapFx'];
  landmineDetonateFx?: ExactBoardVfxProps['landmineDetonateFx'];
  shockwave?: { row: number; col: number; progress: number; color: string };
  highlightExposedRing?: [number, number];
  callout?: BoardCalloutBubble;
  teamLinkOpacity?: number;

  // Power Dock state
  heldPowerIds: string[];
  highlightedPowerId?: string;
  canCastPower?: boolean;
  targetingPrompt?: { powerName: string; text: string } | null;
  equippedFlourishPowerId?: string | null;

  // Dice & Bottom Controls
  diceValue: number;
  diceRolling?: boolean;
  canRoll?: boolean;
  rollPressed?: boolean;
  luckySixPrimed?: boolean;
  dicePrimaryLabel: string; // 'ROLL DICE' | 'ROLLED 6' | 'WAIT TURN' | 'MOVE PAWN'
  diceSubtext: string; // 'Your Turn · Tap to Roll!' | 'Elena rolled 3'
  unreadChat?: number;
  tauntPopup?: { emoji: string; label: string; from: string } | null;
  flashBanner?: { title: string; subtitle?: string; accentBg: string; textColor?: string } | null;
}

const SEAT_HEX: Record<PinColor, { main: string; light: string; dark: string; soft: string }> = {
  red: { main: '#E11D48', light: '#FB7185', dark: '#9F1239', soft: '#FFF1F2' },
  green: { main: '#16A34A', light: '#4ADE80', dark: '#166534', soft: '#F0FDF4' },
  yellow: { main: '#EAB308', light: '#FEF08A', dark: '#B45309', soft: '#FEFCE8' },
  blue: { main: '#2563EB', light: '#60A5FA', dark: '#1E40AF', soft: '#EFF6FF' },
};

const LIGHT_PIN_PALETTE: Record<PinColor, { light: string; main: string; dark: string }> = {
  red: { light: '#FB7185', main: '#E11D48', dark: '#9F1239' },
  green: { light: '#4ADE80', main: '#16A34A', dark: '#166534' },
  yellow: { light: '#FEF08A', main: '#F59E0B', dark: '#B45309' },
  blue: { light: '#60A5FA', main: '#2563EB', dark: '#1E40AF' },
};

/**
 * Exact Classic-Tabletop Light Ludo Board matching src/components/LudoBoard.tsx
 * with crisp white track cells, bold ink borders, pulsing movable tokens, and real No Mercy VFX.
 */
const ExactTabletopBoardSvg: React.FC<{
  size: number;
  pins: Array<AnimatedPin & { movable?: boolean }>;
  crates?: [number, number][];
  wormholes?: [[number, number], [number, number]];
  wall?: [number, number];
  landmine?: [number, number];
  fireTrail?: [number, number][];
  blastTiles?: [number, number][];
  strikeTarget?: { row: number; col: number; progress: number; blocked?: boolean };
  lightningTargets?: Array<{ row: number; col: number; progress: number }>;
  swapArc?: { from: [number, number]; to: [number, number]; progress: number };
  orbitalStrikeFx?: ExactBoardVfxProps['orbitalStrikeFx'];
  clusterGrenadeFx?: ExactBoardVfxProps['clusterGrenadeFx'];
  skyLightningFx?: ExactBoardVfxProps['skyLightningFx'];
  cryoFreezeFx?: ExactBoardVfxProps['cryoFreezeFx'];
  ironShieldCastFx?: ExactBoardVfxProps['ironShieldCastFx'];
  quantumSwapFx?: ExactBoardVfxProps['quantumSwapFx'];
  landmineDetonateFx?: ExactBoardVfxProps['landmineDetonateFx'];
  shockwave?: { row: number; col: number; progress: number; color: string };
  highlightExposedRing?: [number, number];
  callout?: BoardCalloutBubble;
  teamLinkOpacity?: number;
  activeTurnColor: PinColor;
}> = ({
  size,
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
  orbitalStrikeFx,
  clusterGrenadeFx,
  skyLightningFx,
  cryoFreezeFx,
  ironShieldCastFx,
  quantumSwapFx,
  landmineDetonateFx,
  shockwave,
  highlightExposedRing,
  callout,
  teamLinkOpacity = 0,
  activeTurnColor,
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

  const yards: Array<{ r: number; c: number; color: PinColor }> = [
    { r: 0, c: 0, color: 'red' },
    { r: 0, c: 9, color: 'green' },
    { r: 9, c: 9, color: 'yellow' },
    { r: 9, c: 0, color: 'blue' },
  ];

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

  const pulseScale = 1 + Math.sin(timeSec * 8) * 0.14;

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 22,
        padding: 6,
        background: '#111827',
        boxShadow: `0 8px 0 #111827, 0 0 28px ${SEAT_HEX[activeTurnColor].main}55`,
        position: 'relative',
      }}
    >
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${size} ${size}`}
        style={{ display: 'block', borderRadius: 16, overflow: 'visible' }}
      >
        <defs>
          <clipPath id="exactBoardClip">
            <rect x={0} y={0} width={size} height={size} rx={14} />
          </clipPath>
          <linearGradient id="exactPinShell" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#F1F5F9" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          {(Object.keys(LIGHT_PIN_PALETTE) as PinColor[]).map((c) => (
            <radialGradient key={c} id={`exactPin-${c}`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor={LIGHT_PIN_PALETTE[c].light} />
              <stop offset="55%" stopColor={LIGHT_PIN_PALETTE[c].main} />
              <stop offset="100%" stopColor={LIGHT_PIN_PALETTE[c].dark} />
            </radialGradient>
          ))}
        </defs>

        <g clipPath="url(#exactBoardClip)">
          {/* Crisp Light Tabletop Track Background */}
          <rect x={0} y={0} width={size} height={size} fill="#FFFFFF" />

          {/* Grid Lines */}
          {Array.from({ length: 14 }, (_, i) => (
            <g key={i} stroke="#CBD5E1" strokeWidth={1.5}>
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

          {/* Directional Home Entry Arrows */}
          <text x={0.5 * cell} y={7.56 * cell} textAnchor="middle" dominantBaseline="middle" fill="#E11D48" fontSize={cell * 0.58} fontWeight={900}>
            →
          </text>
          <text x={7.5 * cell} y={0.56 * cell} textAnchor="middle" dominantBaseline="middle" fill="#16A34A" fontSize={cell * 0.58} fontWeight={900}>
            ↓
          </text>
          <text x={14.5 * cell} y={7.56 * cell} textAnchor="middle" dominantBaseline="middle" fill="#CA8A04" fontSize={cell * 0.58} fontWeight={900}>
            ←
          </text>
          <text x={7.5 * cell} y={14.56 * cell} textAnchor="middle" dominantBaseline="middle" fill="#2563EB" fontSize={cell * 0.58} fontWeight={900}>
            ↑
          </text>

          {/* 4 Corner Yards with Active-Turn Highlight Pulse */}
          {yards.map((yd) => {
            const x0 = yd.c * cell;
            const y0 = yd.r * cell;
            const s = cell * 6;
            const pal = LIGHT_PIN_PALETTE[yd.color];
            const isTurnYard = activeTurnColor === yd.color;
            return (
              <g key={yd.color}>
                <rect x={x0} y={y0} width={s} height={s} fill={pal.main} stroke="#111827" strokeWidth={2.5} />
                {isTurnYard && (
                  <rect
                    x={x0 + 4}
                    y={y0 + 4}
                    width={s - 8}
                    height={s - 8}
                    fill="none"
                    stroke="#FEF08A"
                    strokeWidth={4}
                    opacity={0.55 + Math.sin(timeSec * 8) * 0.35}
                  />
                )}
                <rect
                  x={x0 + cell * 0.72}
                  y={y0 + cell * 0.72}
                  width={s - cell * 1.44}
                  height={s - cell * 1.44}
                  rx={12}
                  fill="#FFFFFF"
                  stroke="#111827"
                  strokeWidth={2.2}
                />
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
                    r={cell * 0.54}
                    fill={SEAT_HEX[yd.color].soft}
                    stroke={pal.main}
                    strokeWidth={2.5}
                  />
                ))}
              </g>
            );
          })}

          {/* Center 4-Color Finishing Triangles + Crown */}
          <polygon points={`${6 * cell},${6 * cell} ${9 * cell},${6 * cell} ${7.5 * cell},${7.5 * cell}`} fill="#16A34A" stroke="#111827" strokeWidth={2} />
          <polygon points={`${9 * cell},${6 * cell} ${9 * cell},${9 * cell} ${7.5 * cell},${7.5 * cell}`} fill="#EAB308" stroke="#111827" strokeWidth={2} />
          <polygon points={`${9 * cell},${9 * cell} ${6 * cell},${9 * cell} ${7.5 * cell},${7.5 * cell}`} fill="#2563EB" stroke="#111827" strokeWidth={2} />
          <polygon points={`${6 * cell},${9 * cell} ${6 * cell},${6 * cell} ${7.5 * cell},${7.5 * cell}`} fill="#E11D48" stroke="#111827" strokeWidth={2} />
          <circle cx={7.5 * cell} cy={7.5 * cell} r={cell * 0.68} fill="#1E3A8A" stroke="#FACC15" strokeWidth={3} />
          <text x={7.5 * cell} y={7.58 * cell} textAnchor="middle" dominantBaseline="middle" fontSize={cell * 0.75} fill="#FACC15">
            👑
          </text>

          {/* Safe Stars & Start Stars */}
          {stars.map(([r, c], i) => (
            <g key={`star-${i}`}>
              <rect x={c * cell + 2} y={r * cell + 2} width={cell - 4} height={cell - 4} fill="#EFF6FF" />
              <text x={(c + 0.5) * cell} y={(r + 0.56) * cell} textAnchor="middle" dominantBaseline="middle" fill="#2563EB" fontSize={cell * 0.64} fontWeight={900}>
                ★
              </text>
            </g>
          ))}
          {startStars.map(([r, c], i) => (
            <text key={`sstar-${i}`} x={(c + 0.5) * cell} y={(r + 0.56) * cell} textAnchor="middle" dominantBaseline="middle" fill="rgba(255,255,255,0.92)" fontSize={cell * 0.54} fontWeight={900}>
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
              rx={5}
              fill="rgba(225, 29, 72, 0.45)"
              stroke="#E11D48"
              strokeWidth={2.5}
            />
          ))}

          {/* Exposed Target Crosshair Ring */}
          {highlightExposedRing && (
            <circle
              cx={(highlightExposedRing[1] + 0.5) * cell}
              cy={(highlightExposedRing[0] + 0.5) * cell}
              r={cell * (0.58 + Math.sin(timeSec * 10) * 0.08)}
              fill="rgba(225, 29, 72, 0.22)"
              stroke="#E11D48"
              strokeWidth={3.5}
              strokeDasharray="6 4"
            />
          )}

          {/* Fire Trail */}
          {fireTrail.map(([r, c], idx) => (
            <g key={`fire-${idx}`}>
              <rect x={c * cell + 3} y={r * cell + 3} width={cell - 6} height={cell - 6} rx={6} fill="rgba(249, 115, 22, 0.85)" stroke="#FACC15" strokeWidth={2.2} />
              <text x={(c + 0.5) * cell} y={(r + 0.56) * cell} textAnchor="middle" dominantBaseline="middle" fontSize={cell * 0.48}>
                🔥
              </text>
            </g>
          ))}

          {/* Glowing [?] Mystery Crates */}
          {crates.map(([r, c], idx) => {
            const bob = Math.sin(timeSec * 5.2 + idx) * 2.2;
            const cs = cell * 0.78;
            const cx = (c + 0.5) * cell;
            const cy = (r + 0.5) * cell + bob;
            return (
              <g key={`crate-${idx}`}>
                <rect x={cx - cs / 2} y={cy - cs / 2} width={cs} height={cs} rx={6} fill="#F59E0B" stroke="#111827" strokeWidth={2.4} />
                <rect x={cx - cs * 0.34} y={cy - cs * 0.34} width={cs * 0.68} height={cs * 0.68} rx={4} fill="#FEF08A" />
                <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="middle" fill="#111827" fontFamily={FONT_DISPLAY} fontWeight={900} fontSize={cell * 0.48}>
                  ?
                </text>
              </g>
            );
          })}

          {/* Barricade Wall */}
          {wall && (
            <g>
              <rect x={wall[1] * cell + 2} y={wall[0] * cell + 2} width={cell - 4} height={cell - 4} rx={6} fill="#2563EB" stroke="#111827" strokeWidth={2.5} />
              <text x={(wall[1] + 0.5) * cell} y={(wall[0] + 0.55) * cell} textAnchor="middle" dominantBaseline="middle" fontSize={cell * 0.48}>
                🧱
              </text>
            </g>
          )}

          {/* Authentic 6-Prong Metallic Plasma Landmine */}
          {landmine && (
            <ExactLandminePieceSvg
              cx={(landmine[1] + 0.5) * cell}
              cy={(landmine[0] + 0.5) * cell}
              cell={cell}
              timeSec={timeSec}
            />
          )}

          {/* Authentic Cosmic Wormhole A <-> B Portals */}
          {wormholes && (
            <ExactCosmicWormholesSvg portals={wormholes} cell={cell} timeSec={timeSec} />
          )}

          {/* Quantum Swap Energy Arc */}
          {swapArc && swapArc.progress > 0 && swapArc.progress < 1 && (
            <g opacity={1 - interpolate(swapArc.progress, [0.75, 1], [0, 1], { extrapolateLeft: 'clamp' })}>
              <path
                d={`M ${(swapArc.from[1] + 0.5) * cell} ${(swapArc.from[0] + 0.5) * cell} Q ${7.5 * cell} ${7.5 * cell} ${(swapArc.to[1] + 0.5) * cell} ${(swapArc.to[0] + 0.5) * cell}`}
                fill="none"
                stroke="#7C3AED"
                strokeWidth={8.5}
                strokeLinecap="round"
              />
              <path
                d={`M ${(swapArc.from[1] + 0.5) * cell} ${(swapArc.from[0] + 0.5) * cell} Q ${7.5 * cell} ${7.5 * cell} ${(swapArc.to[1] + 0.5) * cell} ${(swapArc.to[0] + 0.5) * cell}`}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={3.2}
                strokeDasharray="12 8"
                strokeDashoffset={-timeSec * 120}
              />
            </g>
          )}

          {/* 2v2 Team Diagonal Link */}
          {teamLinkOpacity > 0.01 && (
            <g opacity={teamLinkOpacity}>
              <line x1={3 * cell} y1={3 * cell} x2={12 * cell} y2={12 * cell} stroke="#F59E0B" strokeWidth={6} strokeDasharray="14 10" strokeDashoffset={-timeSec * 60} />
            </g>
          )}
        </g>

        {/* Exact Ludo Crown 3D Metallic-Shell + Jewel Tokens (centered identically to LudoBoard.tsx) */}
        {pins.map((pin, idx) => {
          const x = (pin.col + 0.5) * cell;
          const y = (pin.row + 0.5) * cell;
          const readyBob = pin.movable ? Math.abs(Math.sin(timeSec * 8)) * 0.22 : 0;
          const liftUnits = ((pin.lift ?? 0) + readyBob) * 44;
          const sc = (cell / 50) * (pin.scale ?? 1);
          const pal = LIGHT_PIN_PALETTE[pin.color];
          const arrowBob = Math.sin(timeSec * 9) * 3.5;

          return (
            <g
              key={`pin-${pin.color}-${idx}`}
              transform={`translate(${x}, ${y}) scale(${sc})`}
              opacity={pin.opacity ?? 1}
            >
              {/* Movable Ground Pulse Ring */}
              {pin.movable && (
                <ellipse
                  cx={0}
                  cy={8}
                  rx={20 * pulseScale}
                  ry={13 * pulseScale}
                  fill="rgba(255, 212, 38, 0.36)"
                  stroke="#FF9900"
                  strokeWidth={3.4}
                />
              )}

              {/* Grounded Contact Shadow & Colored Base Ring */}
              <ellipse cx={0} cy={10.5} rx={14.5} ry={6.2} fill="rgba(12, 20, 45, 0.38)" />
              <ellipse
                cx={0}
                cy={8.5}
                rx={12.2}
                ry={5.4}
                fill="none"
                stroke={pal.dark}
                strokeWidth={2.4}
                opacity={0.78}
              />

              {/* Upright Lifted Token Body (0 tilt, dead-center on cell/yard) */}
              <g transform={`translate(0, ${-liftUnits})`}>
                {pin.movable && (
                  <g transform={`translate(0, ${-40 + arrowBob})`}>
                    <path
                      d="M -7 -7 L 7 -7 L 0 2.5 Z"
                      fill="#FFE033"
                      stroke="#8A4B00"
                      strokeWidth={1.8}
                      strokeLinejoin="round"
                    />
                  </g>
                )}

                {/* Metallic Pin Shell */}
                <path
                  d="M 0 9.5 C -4.8 2.2 -15.6 -6.8 -15.6 -16.4 C -15.6 -25.4 -8.6 -32.2 0 -32.2 C 8.6 -32.2 15.6 -25.4 15.6 -16.4 C 15.6 -6.8 4.8 2.2 0 9.5 Z"
                  fill="url(#exactPinShell)"
                  stroke="#111827"
                  strokeWidth={2.4}
                  strokeLinejoin="round"
                />
                <path
                  d="M 0 5.5 C -3.6 -0.8 -12.6 -8.4 -12.6 -16.4 C -12.6 -23.6 -6.9 -29.2 0 -29.2 C 6.9 -29.2 12.6 -23.6 12.6 -16.4 C 12.6 -8.4 3.6 -0.8 0 5.5 Z"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth={1.6}
                />

                {/* Glossy Colored Jewel Orb + Specular Shine */}
                <circle
                  cx={0}
                  cy={-16.6}
                  r={9.8}
                  fill={`url(#exactPin-${pin.color})`}
                  stroke={pal.dark}
                  strokeWidth={1.9}
                />
                <ellipse
                  cx={-3.3}
                  cy={-20.1}
                  rx={3.4}
                  ry={2}
                  transform="rotate(-30 -3.3 -20.1)"
                  fill="#FFFFFF"
                  opacity={0.94}
                />

                {pin.shielded && (
                  <circle
                    cx={0}
                    cy={-16.6}
                    r={18.5}
                    fill="rgba(56,189,248,0.24)"
                    stroke="#0284C7"
                    strokeWidth={3.2}
                  />
                )}
                {pin.frozen && (
                  <rect
                    x={-18}
                    y={-35}
                    width={36}
                    height={46}
                    rx={8}
                    fill="rgba(165,243,252,0.48)"
                    stroke="#06B6D4"
                    strokeWidth={3}
                  />
                )}
              </g>
            </g>
          );
        })}

        {/* Orbital Strike Sky Beam */}
        {strikeTarget && strikeTarget.progress > 0 && strikeTarget.progress < 1 && (
          <g opacity={1 - interpolate(strikeTarget.progress, [0.7, 1], [0, 1], { extrapolateLeft: 'clamp' })}>
            <rect
              x={(strikeTarget.col + 0.5) * cell - cell * 0.72 * strikeTarget.progress}
              y={-140}
              width={cell * 1.44 * strikeTarget.progress}
              height={(strikeTarget.row + 0.5) * cell + (strikeTarget.blocked ? 115 : 140)}
              fill="rgba(225, 29, 72, 0.72)"
            />
            <rect
              x={(strikeTarget.col + 0.5) * cell - cell * 0.25 * strikeTarget.progress}
              y={-140}
              width={cell * 0.5 * strikeTarget.progress}
              height={(strikeTarget.row + 0.5) * cell + (strikeTarget.blocked ? 115 : 140)}
              fill="#FFFFFF"
            />
            {strikeTarget.blocked && (
              <circle
                cx={(strikeTarget.col + 0.5) * cell}
                cy={(strikeTarget.row + 0.5) * cell}
                r={cell * 1.32 * strikeTarget.progress}
                fill="rgba(56,189,248,0.28)"
                stroke="#0284C7"
                strokeWidth={6}
              />
            )}
          </g>
        )}

        {/* Twin Sky Lightning Bolts */}
        {lightningTargets.map((lt, idx) => {
          if (lt.progress <= 0 || lt.progress >= 1) return null;
          const tx = (lt.col + 0.5) * cell;
          const ty = (lt.row + 0.5) * cell;
          const op = 1 - interpolate(lt.progress, [0.55, 1], [0, 1], { extrapolateLeft: 'clamp' });
          return (
            <polyline
              key={`bolt-${idx}`}
              points={`${tx - 14},-120 ${tx + 20},${ty * 0.35} ${tx - 16},${ty * 0.65} ${tx + 10},${ty * 0.85} ${tx},${ty}`}
              fill="none"
              stroke="#FACC15"
              strokeWidth={9}
              strokeLinejoin="round"
              opacity={op}
            />
          );
        })}

        {/* Shockwave Ring & Sparks */}
        {shockwave && shockwave.progress > 0 && shockwave.progress < 1 && (
          <g opacity={1 - shockwave.progress}>
            <circle
              cx={(shockwave.col + 0.5) * cell}
              cy={(shockwave.row + 0.5) * cell}
              r={interpolate(shockwave.progress, [0, 1], [12, cell * 4.2])}
              fill="none"
              stroke={shockwave.color}
              strokeWidth={interpolate(shockwave.progress, [0, 1], [14, 2])}
            />
            {Array.from({ length: 10 }, (_, i) => {
              const ang = (i / 10) * Math.PI * 2;
              const dist = interpolate(shockwave.progress, [0, 1], [16, cell * 4.3]);
              return (
                <circle
                  key={i}
                  cx={(shockwave.col + 0.5) * cell + Math.cos(ang) * dist}
                  cy={(shockwave.row + 0.5) * cell + Math.sin(ang) * dist}
                  r={interpolate(shockwave.progress, [0, 1], [8, 2])}
                  fill={i % 2 === 0 ? '#FACC15' : shockwave.color}
                />
              );
            })}
          </g>
        )}
        {/* Authentic Ludo Crown In-Game No Mercy Power VFX Layer (matches src/components/NoMercyBoardFx.tsx) */}
        <ExactNoMercyVfxLayer
          size={size}
          orbitalStrikeFx={orbitalStrikeFx}
          clusterGrenadeFx={clusterGrenadeFx}
          skyLightningFx={skyLightningFx}
          cryoFreezeFx={cryoFreezeFx}
          ironShieldCastFx={ironShieldCastFx}
          quantumSwapFx={quantumSwapFx}
          landmineDetonateFx={landmineDetonateFx}
        />
      </svg>

      {/* On-Board Floating Reaction Callout */}
      {callout && (
        <div
          style={{
            position: 'absolute',
            left: Math.max(16, Math.min(size - 210, (callout.col + 0.5) * cell - 75)),
            top: Math.max(14, (callout.row - 1.15) * cell),
            padding: '7px 14px',
            borderRadius: 14,
            background: callout.bg || '#FEF08A',
            color: callout.textColor || '#111827',
            border: '3px solid #111827',
            boxShadow: '0 4px 0 #111827',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 18,
            whiteSpace: 'nowrap',
            zIndex: 45,
          }}
        >
          {callout.text}
        </div>
      )}
    </div>
  );
};

const SeatNameplate: React.FC<{
  seat: ExactSeatHudState;
  isActive: boolean;
  timerProgress: number;
}> = ({ seat, isActive, timerProgress }) => {
  const pal = SEAT_HEX[seat.color];
  return (
    <div
      style={{
        position: 'relative',
        borderRadius: 18,
        padding: '8px 11px',
        background: seat.eliminated
          ? '#F1F5F9'
          : isActive
            ? 'linear-gradient(180deg, #FFFDF5 0%, #FEF9C3 100%)'
            : '#FFFFFF',
        border: isActive ? '3px solid #111827' : '2.5px solid #CBD5E1',
        boxShadow: isActive ? '0 4px 0 #111827, 0 0 18px rgba(250,204,21,0.55)' : '0 3px 0 #CBD5E1',
        display: 'flex',
        alignItems: 'center',
        gap: 9,
        opacity: seat.eliminated ? 0.55 : 1,
        overflow: 'hidden',
      }}
    >
      {/* Active Turn Glowing Countdown Bar along bottom edge */}
      {isActive && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            height: 5,
            width: `${Math.max(8, Math.min(100, timerProgress * 100))}%`,
            background: timerProgress < 0.25 ? '#E11D48' : '#16A34A',
          }}
        />
      )}

      <div style={{ position: 'relative', flexShrink: 0 }}>
        <Img
          src={staticFile(seat.avatar)}
          style={{
            width: 44,
            height: 44,
            borderRadius: 13,
            objectFit: 'cover',
            border: `3px solid ${pal.main}`,
          }}
        />
        <span
          style={{
            position: 'absolute',
            bottom: -3,
            right: -3,
            width: 14,
            height: 14,
            borderRadius: 999,
            background: pal.main,
            border: '2px solid #FFFFFF',
          }}
        />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 16,
              color: '#111827',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {seat.name}
          </span>
          {seat.lives !== undefined && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 13, fontWeight: 900, color: '#E11D48' }}>
              <Heart size={13} fill="#E11D48" color="#E11D48" />
              {seat.lives}
            </span>
          )}
          {seat.score !== undefined && (
            <span style={{ fontSize: 13, fontWeight: 900, color: '#B45309' }}>
              {seat.score} pts
            </span>
          )}
          {seat.teamLabel && (
            <span
              style={{
                padding: '1px 6px',
                borderRadius: 6,
                background: seat.teamLabel === 'GOLD' ? '#FACC15' : '#2563EB',
                color: seat.teamLabel === 'GOLD' ? '#111827' : '#FFFFFF',
                fontSize: 10,
                fontWeight: 900,
              }}
            >
              {seat.teamLabel}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
          <span
            style={{
              padding: '2px 7px',
              borderRadius: 7,
              background: seat.eliminated
                ? '#E2E8F0'
                : seat.frozen
                  ? '#CFFAFE'
                  : isActive
                    ? '#111827'
                    : '#F1F5F9',
              color: seat.eliminated
                ? '#64748B'
                : seat.frozen
                  ? '#0E7490'
                  : isActive
                    ? '#FACC15'
                    : '#475569',
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 11,
              letterSpacing: 0.3,
            }}
          >
            {seat.eliminated
              ? 'ELIMINATED'
              : seat.frozen
                ? 'FROZEN ❄️'
                : seat.statusTag || (isActive ? 'YOUR TURN' : 'WAIT TURN')}
          </span>
          {seat.shielded && <Shield size={14} color="#0284C7" fill="#BAE6FD" />}
        </div>
      </div>
    </div>
  );
};

/**
 * Full 1:1 Mobile Match Arena HUD (designed for inside the 640×1140 high-res phone screen)
 */
export const ExactMatchArena: React.FC<ExactMatchArenaProps> = ({
  modeLabel,
  turnDirection = 1,
  chaseTimerText,
  royaleAliveText,
  activeTurnColor,
  turnTimerProgress = 0.72,
  seats,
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
  orbitalStrikeFx,
  clusterGrenadeFx,
  skyLightningFx,
  cryoFreezeFx,
  ironShieldCastFx,
  quantumSwapFx,
  landmineDetonateFx,
  shockwave,
  highlightExposedRing,
  callout,
  teamLinkOpacity = 0,
  heldPowerIds,
  highlightedPowerId,
  canCastPower = true,
  targetingPrompt = null,
  equippedFlourishPowerId = null,
  diceValue,
  diceRolling = false,
  canRoll = true,
  rollPressed = false,
  luckySixPrimed = false,
  dicePrimaryLabel,
  diceSubtext,
  unreadChat = 1,
  tauntPopup = null,
  flashBanner = null,
}) => {
  const equippedPower = equippedFlourishPowerId
    ? LUDO_CROWN_POWERS.find((p) => p.id === equippedFlourishPowerId) || getPowerByDay(1)
    : null;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: 'linear-gradient(180deg, #D9F0FF 0%, #E6F4FF 55%, #F8FAFC 100%)',
        padding: '48px 14px 18px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 9,
        fontFamily: FONT_BODY,
        color: '#111827',
        position: 'relative',
      }}
    >
      {/* Top Navigation & Match Telemetry Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            background: '#FFFFFF',
            border: '2.5px solid #111827',
            boxShadow: '0 3px 0 #111827',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ArrowLeft size={20} color="#111827" />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div
            style={{
              padding: '6px 12px',
              borderRadius: 13,
              background: '#FFFFFF',
              border: '2.5px solid #111827',
              boxShadow: '0 3px 0 #111827',
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 15,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Crown size={16} color="#F59E0B" fill="#FACC15" />
            <span>{modeLabel}</span>
          </div>

          <div
            style={{
              padding: '6px 9px',
              borderRadius: 12,
              background: turnDirection === -1 ? '#F3E8FF' : '#F8FAFC',
              border: '2.5px solid #111827',
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 13,
              color: turnDirection === -1 ? '#6B21A8' : '#334155',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <RefreshCw size={13} />
            <span>{turnDirection === -1 ? 'CCW' : 'CW'}</span>
          </div>

          {chaseTimerText && (
            <div
              style={{
                padding: '6px 9px',
                borderRadius: 12,
                background: '#FEF9C3',
                border: '2.5px solid #111827',
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Timer size={13} />
              <span>{chaseTimerText}</span>
            </div>
          )}

          {royaleAliveText && (
            <div
              style={{
                padding: '6px 9px',
                borderRadius: 12,
                background: '#FFE4E6',
                border: '2.5px solid #111827',
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: 13,
                color: '#BE123C',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Skull size={13} />
              <span>{royaleAliveText}</span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: '#FFFFFF',
              border: '2.5px solid #111827',
              boxShadow: '0 3px 0 #111827',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <HelpCircle size={18} color="#1D4ED8" />
          </div>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: '#FFFFFF',
              border: '2.5px solid #111827',
              boxShadow: '0 3px 0 #111827',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Volume2 size={18} color="#111827" />
          </div>
        </div>
      </div>

      {/* Top Corner Player Nameplates (Red Left / Green Right) */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <SeatNameplate seat={seats.red} isActive={activeTurnColor === 'red'} timerProgress={turnTimerProgress} />
        <SeatNameplate seat={seats.green} isActive={activeTurnColor === 'green'} timerProgress={turnTimerProgress} />
      </div>

      {/* Square Ludo Board Stage + Center Flash Banner + Animated Taunt Overlay */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <ExactTabletopBoardSvg
          size={586}
          pins={pins}
          crates={crates}
          wormholes={wormholes}
          wall={wall}
          landmine={landmine}
          fireTrail={fireTrail}
          blastTiles={blastTiles}
          strikeTarget={strikeTarget}
          lightningTargets={lightningTargets}
          swapArc={swapArc}
          orbitalStrikeFx={orbitalStrikeFx}
          clusterGrenadeFx={clusterGrenadeFx}
          skyLightningFx={skyLightningFx}
          cryoFreezeFx={cryoFreezeFx}
          ironShieldCastFx={ironShieldCastFx}
          quantumSwapFx={quantumSwapFx}
          landmineDetonateFx={landmineDetonateFx}
          shockwave={shockwave}
          highlightExposedRing={highlightExposedRing}
          callout={callout}
          teamLinkOpacity={teamLinkOpacity}
          activeTurnColor={activeTurnColor}
        />

        {flashBanner && (
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              padding: '14px 26px',
              borderRadius: 22,
              background: flashBanner.accentBg,
              border: '4px solid #111827',
              boxShadow: '0 8px 0 #111827, 0 18px 40px rgba(15,23,42,0.45)',
              textAlign: 'center',
              zIndex: 60,
              minWidth: 320,
            }}
          >
            <div
              style={{
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: 28,
                color: flashBanner.textColor || '#FFFFFF',
                lineHeight: 1.05,
              }}
            >
              {flashBanner.title}
            </div>
            {flashBanner.subtitle && (
              <div
                style={{
                  fontFamily: FONT_BODY,
                  fontWeight: 800,
                  fontSize: 16,
                  color: flashBanner.textColor || '#FEF08A',
                  marginTop: 4,
                  opacity: 0.95,
                }}
              >
                {flashBanner.subtitle}
              </div>
            )}
          </div>
        )}

        {tauntPopup && (
          <div
            style={{
              position: 'absolute',
              bottom: 18,
              left: 22,
              padding: '8px 16px',
              borderRadius: 18,
              background: '#FFFFFF',
              border: '3px solid #111827',
              boxShadow: '0 5px 0 #111827',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              zIndex: 55,
            }}
          >
            <span style={{ fontSize: 28 }}>{tauntPopup.emoji}</span>
            <div>
              <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 13, color: '#64748B' }}>
                {tauntPopup.from}
              </div>
              <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 16, color: '#111827' }}>
                {tauntPopup.label}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Corner Player Nameplates (Blue Left / Yellow Right) */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <SeatNameplate seat={seats.blue} isActive={activeTurnColor === 'blue'} timerProgress={turnTimerProgress} />
        <SeatNameplate seat={seats.yellow} isActive={activeTurnColor === 'yellow'} timerProgress={turnTimerProgress} />
      </div>

      {/* Single-Row No Mercy Power Dock + Non-Blocking Golden Equipped Flourish */}
      <div style={{ position: 'relative' }}>
        {equippedPower && (
          <div
            style={{
              position: 'absolute',
              bottom: '100%',
              left: '50%',
              transform: 'translateX(-50%)',
              marginBottom: 8,
              width: 440,
              padding: '10px 14px',
              borderRadius: 18,
              background: 'linear-gradient(90deg, #FFFBEB 0%, #FFFFFF 50%, #FEF9C3 100%)',
              border: '3px solid #111827',
              boxShadow: '0 5px 0 #111827, 0 12px 26px rgba(245,158,11,0.35)',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              zIndex: 65,
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 13,
                background: `linear-gradient(180deg, ${SUIT_THEME[equippedPower.suit].top} 0%, ${SUIT_THEME[equippedPower.suit].bottom} 100%)`,
                border: '2.5px solid #111827',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <RealPowerLucideIcon
                powerId={equippedPower.id}
                size={24}
                color={SUIT_THEME[equippedPower.suit].textColor}
              />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={15} color="#D97706" />
                <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 17 }}>
                  {equippedPower.name}
                </span>
                <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 12, color: '#B45309' }}>
                  Equipped!
                </span>
              </div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {equippedPower.description}
              </div>
            </div>
          </div>
        )}

        <div
          style={{
            height: 64,
            borderRadius: 20,
            padding: '0 10px',
            background:
              canCastPower && heldPowerIds.length > 0 && !targetingPrompt
                ? 'linear-gradient(180deg, #FFFDF5 0%, #FEF9C3 100%)'
                : '#FFFFFF',
            border: canCastPower && heldPowerIds.length > 0 ? '3px solid #111827' : '2.5px solid #CBD5E1',
            boxShadow: canCastPower && heldPowerIds.length > 0 ? '0 4px 0 #111827' : '0 3px 0 #CBD5E1',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {targetingPrompt ? (
            <div
              style={{
                width: '100%',
                height: 46,
                borderRadius: 14,
                background: '#FEF9C3',
                border: '2px solid #111827',
                padding: '0 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 14, color: '#B45309', textTransform: 'uppercase' }}>
                  {targetingPrompt.powerName}:
                </span>
                <span style={{ fontWeight: 800, fontSize: 14, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {targetingPrompt.text}
                </span>
              </div>
              <div
                style={{
                  padding: '4px 10px',
                  borderRadius: 10,
                  background: '#FFFFFF',
                  border: '2px solid #111827',
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 900,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 3,
                }}
              >
                <X size={13} />
                <span>Cancel</span>
              </div>
            </div>
          ) : (
            [0, 1, 2].map((slotIdx) => {
              const pid = heldPowerIds[slotIdx];
              const pDef = pid ? LUDO_CROWN_POWERS.find((x) => x.id === pid) : null;
              if (!pDef) {
                return (
                  <div
                    key={slotIdx}
                    style={{
                      flex: 1,
                      height: 46,
                      borderRadius: 14,
                      background: '#F8FAFC',
                      border: '2px dashed #CBD5E1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: FONT_DISPLAY,
                      fontWeight: 800,
                      fontSize: 13,
                      color: '#94A3B8',
                    }}
                  >
                    [?] Slot {slotIdx + 1}
                  </div>
                );
              }
              const theme = SUIT_THEME[pDef.suit];
              const isSelected = highlightedPowerId === pDef.id;
              return (
                <div
                  key={`${slotIdx}-${pDef.id}`}
                  style={{
                    flex: 1,
                    height: 46,
                    borderRadius: 14,
                    padding: '0 10px',
                    background: `linear-gradient(180deg, ${theme.top} 0%, ${theme.bottom} 100%)`,
                    border: isSelected ? '3px solid #FACC15' : '2.5px solid #111827',
                    boxShadow: isSelected ? '0 0 0 3px #111827' : '0 3px 0 #111827',
                    color: theme.textColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 7,
                    transform: isSelected ? 'scale(1.04)' : 'scale(1)',
                  }}
                >
                  <RealPowerLucideIcon powerId={pDef.id} size={20} color={theme.textColor} />
                  <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 15, whiteSpace: 'nowrap' }}>
                    {pDef.shortName}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Ergonomic Thumb Dock: Taunts + Live Chat + Real ROLL DICE Button */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <div
          style={{
            width: 60,
            height: 68,
            borderRadius: 18,
            background: 'linear-gradient(180deg, #FFFDF0 0%, #FEF3C7 100%)',
            border: '3px solid #111827',
            boxShadow: '0 4px 0 #111827',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 30,
            flexShrink: 0,
          }}
        >
          😂
        </div>

        <div
          style={{
            position: 'relative',
            width: 58,
            height: 68,
            borderRadius: 18,
            background: 'linear-gradient(180deg, #FFFFFF 0%, #EFF6FF 100%)',
            border: '3px solid #111827',
            boxShadow: '0 4px 0 #111827',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <MessageSquare size={24} color="#1D4ED8" />
          {unreadChat > 0 && (
            <span
              style={{
                position: 'absolute',
                top: -6,
                right: -6,
                width: 24,
                height: 24,
                borderRadius: 999,
                background: '#E11D48',
                border: '2px solid #111827',
                color: '#FFFFFF',
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {unreadChat}
            </span>
          )}
        </div>

        {/* Full-Width Tactile ROLL DICE Button (matches DiceControl.tsx) */}
        <div
          style={{
            flex: 1,
            height: 68,
            borderRadius: 20,
            padding: '0 16px',
            background: luckySixPrimed
              ? 'linear-gradient(180deg, #FFF066 0%, #FFD41F 48%, #F59E0B 100%)'
              : canRoll
                ? 'linear-gradient(180deg, #3B82F6 0%, #2563EB 52%, #1D4ED8 100%)'
                : 'linear-gradient(180deg, #FFFFFF 0%, #F1F5F9 100%)',
            border: '3px solid #111827',
            borderBottomWidth: rollPressed ? 3 : 6,
            transform: rollPressed ? 'translateY(3px) scale(0.985)' : 'none',
            boxShadow: canRoll ? 'inset 0 2px 0 rgba(255,255,255,0.45)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
          }}
        >
          <MiniDie3D value={diceValue} size={48} goldenSix={luckySixPrimed || diceValue === 6} spinning={diceRolling} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: 22,
                lineHeight: 1.05,
                color: luckySixPrimed ? '#111827' : canRoll ? '#FFFFFF' : '#111827',
              }}
            >
              {dicePrimaryLabel}
            </div>
            <div
              style={{
                fontSize: 13.5,
                fontWeight: 800,
                color: luckySixPrimed ? '#78350F' : canRoll ? '#DBEAFE' : '#475569',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                marginTop: 2,
              }}
            >
              {diceSubtext}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
