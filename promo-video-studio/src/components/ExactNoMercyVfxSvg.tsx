import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { PinColor } from './AnimatedLudoBoard';

/**
 * Exact vector recreation of Ludo Crown's real in-game Canvas 2D VFX from src/components/NoMercyBoardFx.tsx:
 * - Player House Initiation Glow (corner brackets + pulsing border + radiant fill)
 * - Orbital Strike: Rocket launches from Caster's House on glowing curved energy ribbon -> Locking Target Reticle -> Comic Starburst Explosion
 * - Cluster Grenade: Parabolic tumbling Lit Cartoon Bomb + ground shadow + multi-tile starburst explosion
 * - Sky Lightning: Electric tether from Caster's House -> Cartoon Storm Clouds -> Forked Golden/Cyan Lightning Bolts
 * - Cryo Freeze: 3 Frost Comets shooting from Caster's House -> Frosted Ice + Cracks + Spinning Snowflakes on Opponent Houses
 * - Iron Shield & Shadow Dodge: Hexagonal Shield Dome + cel-shaded Shield Crest / Teal Ghost Crest + Ricochet deflection
 * - Quantum Swap: Twin Tractor Beams -> Spinning Vortex Portals -> Cross-flying Colored Swap Orbs
 * - Cosmic Wormhole Portals & 6-Prong Metallic Plasma Landmine
 */

const HOUSE_PAL: Record<PinColor, { primary: string; bright: string; deep: string; rgb: string }> = {
  red: { primary: '#F43F5E', bright: '#FDA4AF', deep: '#9F1239', rgb: '244, 63, 94' },
  green: { primary: '#10B981', bright: '#6EE7B7', deep: '#065F46', rgb: '16, 185, 129' },
  yellow: { primary: '#F59E0B', bright: '#FEF08A', deep: '#92400E', rgb: '245, 158, 11' },
  blue: { primary: '#2563EB', bright: '#7DD3FC', deep: '#1E3A8A', rgb: '37, 99, 235' },
};

const YARD_ORIGIN: Record<PinColor, { r: number; c: number; cr: number; cc: number }> = {
  red: { r: 0, c: 0, cr: 3, cc: 3 },
  green: { r: 0, c: 9, cr: 3, cc: 12 },
  yellow: { r: 9, c: 9, cr: 12, cc: 12 },
  blue: { r: 9, c: 0, cr: 12, cc: 3 },
};

const ALL_COLORS: PinColor[] = ['red', 'green', 'yellow', 'blue'];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutCubic = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const easeOutBack = (t: number) => {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

function getArcControl(
  from: [number, number],
  to: [number, number],
  boardCenter: number,
  arcLift: number
): [number, number] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dist = Math.hypot(dx, dy) || 1;
  const midX = (from[0] + to[0]) / 2;
  const midY = (from[1] + to[1]) / 2;
  const nx = -dy / dist;
  const ny = dx / dist;
  const lift = Math.min(arcLift, dist * 0.34);
  const ax = midX + nx * lift;
  const ay = midY + ny * lift;
  const bx = midX - nx * lift;
  const by = midY - ny * lift;
  return Math.hypot(ax - boardCenter, ay - boardCenter) <= Math.hypot(bx - boardCenter, by - boardCenter)
    ? [ax, ay]
    : [bx, by];
}

function evalQuad(p0: [number, number], p1: [number, number], p2: [number, number], t: number): [number, number] {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
  ];
}

function evalQuadAngleDeg(p0: [number, number], p1: [number, number], p2: [number, number], t: number): number {
  const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
  const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

function buildQuadSegmentPath(
  p0: [number, number],
  ctrl: [number, number],
  p2: [number, number],
  tStart: number,
  tEnd: number,
  steps = 18
): string {
  const a0 = clamp01(tStart);
  const a1 = clamp01(tEnd);
  if (a1 - a0 <= 0.005) return '';
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = a0 + ((a1 - a0) * i) / steps;
    const [x, y] = evalQuad(p0, ctrl, p2, u);
    pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

function starPoints(outerR: number, innerR: number, spikes: number, rotRad = 0): string {
  const pts: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotRad + (Math.PI * i) / spikes - Math.PI / 2;
    pts.push(`${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

function hexPoints(r: number, rotRad = 0): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = rotRad + (Math.PI / 3) * i - Math.PI / 2;
    pts.push(`${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

function jaggedPoints(x1: number, y1: number, x2: number, y2: number, seed: number, jitter = 15): string {
  const segments = 7;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts: string[] = [`${x1.toFixed(1)},${y1.toFixed(1)}`];
  let s = (seed * 16807 + 12345) & 0x7fffffff;
  for (let i = 1; i < segments; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const rand = ((s % 1000) / 1000 - 0.5) * 2;
    const frac = i / segments;
    const taper = Math.sin(frac * Math.PI);
    const px = x1 + dx * frac + nx * rand * jitter * taper;
    const py = y1 + dy * frac + ny * rand * jitter * taper;
    pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }
  pts.push(`${x2.toFixed(1)},${y2.toFixed(1)}`);
  return pts.join(' ');
}

const HouseInitiationGlow: React.FC<{
  color: PinColor;
  t: number;
  cell: number;
  mode?: 'launch' | 'buff';
}> = ({ color, t, cell, mode = 'launch' }) => {
  const yd = YARD_ORIGIN[color];
  const pal = HOUSE_PAL[color];
  const x = yd.c * cell;
  const y = yd.r * cell;
  const s = cell * 6;
  const cx = yd.cc * cell;
  const cy = yd.cr * cell;
  const fadeIn = clamp01(t / 0.14);
  const fadeOut = mode === 'buff' ? clamp01((1 - t) / 0.25) : clamp01((0.78 - t) / 0.26);
  const intensity = fadeIn * fadeOut;
  if (intensity <= 0.01) return null;

  const inset = 8 + (1 - easeOutCubic(clamp01(t / 0.22))) * 12;
  const clen = cell * 0.85;
  const ringR = cell * (0.55 + easeOutCubic(clamp01(t / 0.45)) * 2.4);

  return (
    <g opacity={intensity}>
      <rect x={x + 2} y={y + 2} width={s - 4} height={s - 4} rx={12} fill={`rgba(${pal.rgb}, 0.28)`} stroke={pal.bright} strokeWidth={8} />
      <rect x={x + 5} y={y + 5} width={s - 10} height={s - 10} rx={9} fill="none" stroke={pal.primary} strokeWidth={4} />
      {/* Animated white launch corner brackets */}
      <g stroke="#FFFFFF" strokeWidth={4.5} strokeLinecap="round" fill="none">
        <path d={`M ${x + inset} ${y + inset + clen} L ${x + inset} ${y + inset} L ${x + inset + clen} ${y + inset}`} />
        <path d={`M ${x + s - inset - clen} ${y + inset} L ${x + s - inset} ${y + inset} L ${x + s - inset} ${y + inset + clen}`} />
        <path d={`M ${x + inset} ${y + s - inset - clen} L ${x + inset} ${y + s - inset} L ${x + inset + clen} ${y + s - inset}`} />
        <path d={`M ${x + s - inset - clen} ${y + s - inset} L ${x + s - inset} ${y + s - inset} L ${x + s - inset} ${y + s - inset - clen}`} />
      </g>
      {t < 0.5 && (
        <circle cx={cx} cy={cy} r={ringR} fill="none" stroke="#FFFFFF" strokeWidth={(1 - t * 2) * 6 + 1.5} opacity={1 - t * 2} />
      )}
    </g>
  );
};

const EnergyRibbonSvg: React.FC<{
  d: string;
  pal: { primary: string; bright: string };
  alpha: number;
  coreColor?: string;
  widthScale?: number;
}> = ({ d, pal, alpha, coreColor = '#FFFFFF', widthScale = 1 }) => {
  if (!d || alpha <= 0.01) return null;
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d={d} stroke={pal.bright} strokeWidth={18 * widthScale} opacity={alpha * 0.42} />
      <path d={d} stroke={pal.primary} strokeWidth={9.5 * widthScale} opacity={alpha * 0.92} />
      <path d={d} stroke={coreColor} strokeWidth={3.5 * widthScale} opacity={alpha} />
    </g>
  );
};

const CartoonRocketSvg: React.FC<{ pal: { primary: string }; flameScale?: number }> = ({ pal, flameScale = 1 }) => (
  <g>
    {/* Roaring orange/yellow flame jet */}
    <path
      d={`M -14 -7 Q ${-26 - flameScale * 14} 0 -14 7 Z`}
      fill="#F97316"
      stroke="#111827"
      strokeWidth={2}
    />
    <path d={`M -14 -4 Q ${-21 - flameScale * 8} 0 -14 4 Z`} fill="#FEF08A" />
    {/* Fins */}
    <path d="M -6 -8 L -17 -17 L -14 -5 Z" fill={pal.primary} stroke="#111827" strokeWidth={2.5} strokeLinejoin="round" />
    <path d="M -6 8 L -17 17 L -14 5 Z" fill={pal.primary} stroke="#111827" strokeWidth={2.5} strokeLinejoin="round" />
    {/* White Fuselage */}
    <path d="M 22 0 Q 12 -11 -13 -9 L -13 9 Q 12 11 22 0 Z" fill="#FFFFFF" stroke="#111827" strokeWidth={2.6} strokeLinejoin="round" />
    {/* Colored Nose Cone */}
    <path d="M 22 0 Q 15 -7 8 -8 L 8 8 Q 15 7 22 0 Z" fill={pal.primary} stroke="#111827" strokeWidth={2.4} strokeLinejoin="round" />
    {/* Cyan Cockpit Porthole */}
    <circle cx={-1} cy={0} r={5} fill="#38BDF8" stroke="#111827" strokeWidth={2.2} />
  </g>
);

const CartoonLitBombSvg: React.FC<{ pal: { primary: string }; sparkPhase: number }> = ({ pal, sparkPhase }) => (
  <g>
    <path d="M 2 -13 Q 10 -24 18 -19" fill="none" stroke="#F59E0B" strokeWidth={3.5} strokeLinecap="round" />
    <polygon
      points={starPoints(8 + Math.sin(sparkPhase * 28) * 2.2, 3.5, 6, sparkPhase * 10)}
      transform="translate(19, -19)"
      fill="#FEF08A"
      stroke="#F43F5E"
      strokeWidth={1.6}
    />
    <rect x={-5} y={-16} width={10} height={6} rx={2} fill="#64748B" stroke="#111827" strokeWidth={2.2} />
    <circle cx={0} cy={2} r={15} fill="#1E293B" stroke={pal.primary} strokeWidth={3.6} />
    <circle cx={0} cy={2} r={12.5} fill="none" stroke="#111827" strokeWidth={1.4} />
    <ellipse cx={-5} cy={-3} rx={3.5} ry={5.5} transform="rotate(-25 -5 -3)" fill="rgba(255,255,255,0.82)" />
  </g>
);

const CartoonThunderCloudSvg: React.FC<{ pal: { primary: string; bright: string } }> = ({ pal }) => (
  <g>
    <path
      d="M -26 9 C -33 9 -37 2 -33 -5 C -30 -11 -23 -13 -18 -10 C -14 -20 -2 -23 6 -18 C 14 -22 25 -17 27 -8 C 34 -7 37 1 33 7 C 30 10 26 11 20 11 L -22 11 Z"
      fill="#334155"
      stroke={pal.primary}
      strokeWidth={3.8}
      strokeLinejoin="round"
    />
    <path
      d="M -17 -2 Q -6 -13 7 -10 Q 14 -12 19 -4"
      fill="none"
      stroke={pal.bright}
      strokeWidth={3}
      strokeLinecap="round"
    />
  </g>
);

const ShieldCrestSvg: React.FC<{ innerColor?: string }> = ({ innerColor = '#BAE6FD' }) => (
  <g>
    <path
      d="M 0 -28 L 24 -18 L 21 5 Q 18 20 0 30 Q -18 20 -21 5 L -24 -18 Z"
      fill="#38BDF8"
      stroke="#111827"
      strokeWidth={3.4}
      strokeLinejoin="round"
    />
    <path d="M 0 -22 L 17 -14 L 15 4 Q 12 14 0 22 Z" fill="#0284C7" />
    <path d="M 0 -11 L 8 -2 L 0 10 L -8 -2 Z" fill={innerColor} stroke="#111827" strokeWidth={2.2} />
  </g>
);

const GhostCrestSvg: React.FC = () => (
  <g>
    <path
      d="M -20 20 L -20 -4 C -20 -18 -11 -26 0 -26 C 11 -26 20 -18 20 -4 L 20 20 L 13 13 L 6 20 L 0 13 L -6 20 L -13 13 Z"
      fill="#2DD4BF"
      stroke="#111827"
      strokeWidth={3.2}
      strokeLinejoin="round"
    />
    <ellipse cx={-7} cy={-6} rx={4.5} ry={6} fill="#FFFFFF" stroke="#111827" strokeWidth={2} />
    <ellipse cx={7} cy={-6} rx={4.5} ry={6} fill="#FFFFFF" stroke="#111827" strokeWidth={2} />
    <circle cx={-5.5} cy={-5.5} r={2.3} fill="#111827" />
    <circle cx={8.5} cy={-5.5} r={2.3} fill="#111827" />
  </g>
);

const SnowflakeSvg: React.FC<{ r: number }> = ({ r }) => (
  <g>
    <polygon points={hexPoints(r)} fill="#BAE6FD" stroke="#111827" strokeWidth={2.8} strokeLinejoin="round" />
    <polygon points={hexPoints(r * 0.68)} fill="#E0F2FE" />
    {[0, 1, 2].map((i) => {
      const a = (Math.PI / 3) * i;
      const dx = Math.cos(a) * r * 0.62;
      const dy = Math.sin(a) * r * 0.62;
      return <line key={i} x1={-dx} y1={-dy} x2={dx} y2={dy} stroke="#0284C7" strokeWidth={2.8} strokeLinecap="round" />;
    })}
    <circle cx={0} cy={0} r={r * 0.16} fill="#FFFFFF" stroke="#0284C7" strokeWidth={2} />
  </g>
);

const TargetReticleSvg: React.FC<{ x: number; y: number; r: number; rotDeg: number; color: string; alpha: number }> = ({
  x,
  y,
  r,
  rotDeg,
  color,
  alpha,
}) => {
  if (alpha <= 0.01) return null;
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotDeg})`} opacity={alpha}>
      <circle cx={0} cy={0} r={r} fill={`rgba(244,63,94,0.14)`} stroke={color} strokeWidth={3.5} />
      <circle cx={0} cy={0} r={r * 0.65} fill="none" stroke="#FFFFFF" strokeWidth={2} strokeDasharray="6 5" />
      {[0, 90, 180, 270].map((deg) => (
        <g key={deg} transform={`rotate(${deg})`}>
          <line x1={r * 0.52} y1={0} x2={r * 1.25} y2={0} stroke="#111827" strokeWidth={5} strokeLinecap="round" />
          <line x1={r * 0.52} y1={0} x2={r * 1.25} y2={0} stroke={color} strokeWidth={2.8} strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
};

export interface ExactBoardVfxProps {
  size: number;
  orbitalStrikeFx?: {
    actorColor: PinColor;
    target: [number, number];
    progress: number; // 0..1 (0..0.52 rocket flight, 0.50..1.0 impact)
    blocked?: boolean;
    dodged?: boolean;
  };
  clusterGrenadeFx?: {
    actorColor: PinColor;
    target: [number, number];
    blastTiles: [number, number][];
    progress: number; // 0..1
  };
  skyLightningFx?: {
    actorColor: PinColor;
    targets: [number, number][];
    progress: number; // 0..1
  };
  cryoFreezeFx?: {
    actorColor: PinColor;
    progress: number; // 0..1
  };
  ironShieldCastFx?: {
    actorColor: PinColor;
    progress: number; // 0..1
  };
  quantumSwapFx?: {
    actorColor: PinColor;
    targetColor: PinColor;
    from: [number, number];
    to: [number, number];
    progress: number; // 0..1
  };
  landmineDetonateFx?: {
    coord: [number, number];
    progress: number; // 0..1
  };
}

export const ExactNoMercyVfxLayer: React.FC<ExactBoardVfxProps> = ({
  size,
  orbitalStrikeFx,
  clusterGrenadeFx,
  skyLightningFx,
  cryoFreezeFx,
  ironShieldCastFx,
  quantumSwapFx,
  landmineDetonateFx,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;
  const cell = size / 15;
  const center = size / 2;
  const unitScale = cell / 40; // NoMercyBoardFx uses CELL = 40

  const cellCenter = (rc: [number, number]): [number, number] => [
    (rc[1] + 0.5) * cell,
    (rc[0] + 0.5) * cell,
  ];
  const yardCenter = (c: PinColor): [number, number] => [
    YARD_ORIGIN[c].cc * cell,
    YARD_ORIGIN[c].cr * cell,
  ];

  return (
    <g>
      {/* 1. ORBITAL STRIKE — House Glow -> Reticle Lock -> Curved Rocket Flight -> Starburst / Shield Ricochet / Ghost Dodge */}
      {orbitalStrikeFx && orbitalStrikeFx.progress > 0 && orbitalStrikeFx.progress < 1 && (() => {
        const t = orbitalStrikeFx.progress;
        const pal = HOUSE_PAL[orbitalStrikeFx.actorColor];
        const from = yardCenter(orbitalStrikeFx.actorColor);
        const to = cellCenter(orbitalStrikeFx.target);
        const ctrl = getArcControl(from, to, center, 92 * unitScale);
        const flightT = clamp01((t - 0.12) / 0.38);
        const easedFlight = easeInOutCubic(flightT);
        const impactT = clamp01((t - 0.48) / 0.52);

        const head = evalQuad(from, ctrl, to, easedFlight);
        const angleDeg = evalQuadAngleDeg(from, ctrl, to, easedFlight);
        const ribbonD = buildQuadSegmentPath(from, ctrl, to, Math.max(0, easedFlight - 0.44), easedFlight);

        // Ricochet vector for blocked/dodged strikes
        const bounceRad = Math.atan2(from[1] - to[1], from[0] - to[0]) + 0.85;
        const bounceDist = easeOutCubic(impactT) * 105 * unitScale;
        const bx = to[0] + Math.cos(bounceRad) * bounceDist;
        const by = to[1] + Math.sin(bounceRad) * bounceDist;

        return (
          <g>
            <HouseInitiationGlow color={orbitalStrikeFx.actorColor} t={t} cell={cell} mode="launch" />

            {/* Target Lock Reticle + Thin Orbital Laser BEFORE Rocket Arrives */}
            {t < 0.56 && (
              <g>
                <line
                  x1={to[0]}
                  y1={0}
                  x2={to[0]}
                  y2={to[1]}
                  stroke={pal.primary}
                  strokeWidth={3.5}
                  strokeDasharray="8 6"
                  opacity={clamp01(t / 0.14) * clamp01((0.56 - t) / 0.12) * 0.65}
                />
                <TargetReticleSvg
                  x={to[0]}
                  y={to[1]}
                  r={(32 - easeOutCubic(clamp01(t / 0.42)) * 10) * unitScale}
                  rotDeg={t * 280}
                  color={pal.primary}
                  alpha={clamp01(t / 0.12) * clamp01((0.56 - t) / 0.1)}
                />
              </g>
            )}

            {/* Rocket + Glowing Curved Energy Ribbon in Flight */}
            {flightT > 0 && t < 0.52 && (
              <g>
                <EnergyRibbonSvg d={ribbonD} pal={pal} alpha={0.95} coreColor="#FEF08A" widthScale={unitScale} />
                <g
                  transform={`translate(${head[0]}, ${head[1]}) rotate(${angleDeg}) scale(${(1 + Math.sin(flightT * Math.PI) * 0.28) * unitScale})`}
                >
                  <CartoonRocketSvg pal={pal} flameScale={0.75 + Math.sin(timeSec * 36) * 0.35} />
                </g>
              </g>
            )}

            {/* Impact Phase */}
            {impactT > 0 && (
              orbitalStrikeFx.blocked || orbitalStrikeFx.dodged ? (
                <g opacity={clamp01((1 - impactT) / 0.38)}>
                  {/* Ricochet bounce path + deflected projectile */}
                  <line x1={to[0]} y1={to[1]} x2={bx} y2={by} stroke={pal.bright} strokeWidth={4} strokeDasharray="6 5" />
                  <circle cx={bx} cy={by} r={8 * unitScale} fill={pal.primary} stroke="#111827" strokeWidth={2} />
                  {/* Shield or Ghost Deflection Crest right on target pin */}
                  <circle
                    cx={to[0]}
                    cy={to[1]}
                    r={(16 + easeOutCubic(impactT) * 44) * unitScale}
                    fill="none"
                    stroke={orbitalStrikeFx.dodged ? '#2DD4BF' : '#38BDF8'}
                    strokeWidth={(1 - impactT) * 7 + 2}
                  />
                  <g transform={`translate(${to[0]}, ${to[1]}) scale(${easeOutBack(clamp01(impactT / 0.28)) * 0.95 * unitScale})`}>
                    {orbitalStrikeFx.dodged ? <GhostCrestSvg /> : <ShieldCrestSvg />}
                  </g>
                </g>
              ) : (
                <g>
                  {/* Blinding White Flash */}
                  {impactT < 0.25 && (
                    <circle
                      cx={to[0]}
                      cy={to[1]}
                      r={(16 + impactT * 120) * unitScale}
                      fill="#FFFFFF"
                      opacity={(1 - impactT / 0.25) * 0.85}
                    />
                  )}
                  {/* Dual Concentric Shockwaves */}
                  <circle
                    cx={to[0]}
                    cy={to[1]}
                    r={(14 + easeOutCubic(impactT) * 68) * unitScale}
                    fill="none"
                    stroke={pal.primary}
                    strokeWidth={(1 - impactT) * 9 + 2}
                    opacity={(1 - impactT) * 0.92}
                  />
                  <circle
                    cx={to[0]}
                    cy={to[1]}
                    r={(10 + easeOutCubic(impactT) * 48) * unitScale}
                    fill="none"
                    stroke="#FEF08A"
                    strokeWidth={(1 - impactT) * 5 + 1.5}
                    opacity={(1 - impactT) * 0.72}
                  />
                  {/* Comic 10-Point Explosion Starburst */}
                  <g
                    transform={`translate(${to[0]}, ${to[1]}) scale(${easeOutBack(clamp01(impactT / 0.26)) * (1 - impactT * 0.22) * unitScale})`}
                    opacity={clamp01((1 - impactT) / 0.42)}
                  >
                    <polygon points={starPoints(42, 19, 10, impactT * 1.4)} fill={pal.primary} stroke="#111827" strokeWidth={3.4} strokeLinejoin="round" />
                    <polygon points={starPoints(25, 11, 10, -impactT * 1.1)} fill="#FEF08A" />
                  </g>
                </g>
              )
            )}
          </g>
        );
      })()}

      {/* 2. CLUSTER GRENADE — Parabolic Tumbling Lit Bomb + Ground Shadow -> Multi-Tile Starburst Explosion */}
      {clusterGrenadeFx && clusterGrenadeFx.progress > 0 && clusterGrenadeFx.progress < 1 && (() => {
        const t = clusterGrenadeFx.progress;
        const pal = HOUSE_PAL[clusterGrenadeFx.actorColor];
        const from = yardCenter(clusterGrenadeFx.actorColor);
        const to = cellCenter(clusterGrenadeFx.target);
        const ctrl = getArcControl(from, to, center, 120 * unitScale);
        const flightT = clamp01((t - 0.12) / 0.38);
        const easedFlight = easeInOutCubic(flightT);
        const impactT = clamp01((t - 0.48) / 0.52);

        const head = evalQuad(from, ctrl, to, easedFlight);
        const groundX = from[0] + (to[0] - from[0]) * easedFlight;
        const groundY = from[1] + (to[1] - from[1]) * easedFlight;
        const hFactor = Math.sin(flightT * Math.PI);
        const ribbonD = buildQuadSegmentPath(from, ctrl, to, Math.max(0, easedFlight - 0.38), easedFlight);

        return (
          <g>
            <HouseInitiationGlow color={clusterGrenadeFx.actorColor} t={t} cell={cell} mode="launch" />

            {/* Pulsing Danger Blast Radius Circle BEFORE Detonation */}
            {t < 0.54 && (
              <circle
                cx={to[0]}
                cy={to[1]}
                r={56 * unitScale}
                fill={`rgba(${pal.rgb}, 0.18)`}
                stroke={pal.primary}
                strokeWidth={3.2}
                strokeDasharray="8 6"
                opacity={clamp01(t / 0.14) * clamp01((0.54 - t) / 0.1) * (0.65 + 0.35 * Math.sin(t * 28))}
              />
            )}

            {/* Tumbling Lit Bomb + Tracking Ground Shadow */}
            {flightT > 0 && t < 0.52 && (
              <g>
                <EnergyRibbonSvg d={ribbonD} pal={pal} alpha={0.72} coreColor="#FEF08A" widthScale={0.72 * unitScale} />
                <ellipse
                  cx={groundX}
                  cy={groundY + 8 * unitScale}
                  rx={(15 - hFactor * 5) * unitScale}
                  ry={(6 - hFactor * 2) * unitScale}
                  fill={`rgba(15,23,42,${(0.3 - hFactor * 0.12).toFixed(2)})`}
                />
                <g transform={`translate(${head[0]}, ${head[1]}) rotate(${flightT * 610}) scale(${(0.95 + hFactor * 0.5) * unitScale})`}>
                  <CartoonLitBombSvg pal={pal} sparkPhase={t} />
                </g>
              </g>
            )}

            {/* Multi-Tile Explosive Starbursts */}
            {impactT > 0 && (
              <g>
                <circle
                  cx={to[0]}
                  cy={to[1]}
                  r={(18 + easeOutCubic(impactT) * 74) * unitScale}
                  fill="none"
                  stroke={pal.primary}
                  strokeWidth={(1 - impactT) * 10 + 2}
                  opacity={(1 - impactT) * 0.88}
                />
                <circle
                  cx={to[0]}
                  cy={to[1]}
                  r={(10 + easeOutCubic(impactT) * 52) * unitScale}
                  fill="none"
                  stroke="#FEF08A"
                  strokeWidth={(1 - impactT) * 5 + 1.5}
                  opacity={(1 - impactT) * 0.72}
                />
                {clusterGrenadeFx.blastTiles.map((bt, idx) => {
                  const [px, py] = cellCenter(bt);
                  return (
                    <g
                      key={idx}
                      transform={`translate(${px}, ${py}) scale(${easeOutBack(clamp01(impactT / 0.3)) * unitScale})`}
                      opacity={clamp01((1 - impactT) / 0.42)}
                    >
                      <polygon points={starPoints(22, 10, 7, impactT * 1.5 + idx)} fill={pal.primary} stroke="#111827" strokeWidth={2.5} />
                      <circle cx={0} cy={0} r={6.5} fill="#FEF08A" />
                    </g>
                  );
                })}
                <g
                  transform={`translate(${to[0]}, ${to[1]}) scale(${easeOutBack(clamp01(impactT / 0.25)) * unitScale})`}
                  opacity={clamp01((1 - impactT) / 0.42)}
                >
                  <polygon points={starPoints(44, 20, 9, impactT)} fill="#F97316" stroke="#111827" strokeWidth={3.5} strokeLinejoin="round" />
                  <polygon points={starPoints(27, 12, 9, -impactT * 1.4)} fill="#FACC15" />
                </g>
              </g>
            )}
          </g>
        );
      })()}

      {/* 3. SKY LIGHTNING — Electric Tether from House -> Storm Clouds -> Forked Golden Bolts */}
      {skyLightningFx && skyLightningFx.progress > 0 && skyLightningFx.progress < 1 && (() => {
        const t = skyLightningFx.progress;
        const pal = HOUSE_PAL[skyLightningFx.actorColor];
        const from = yardCenter(skyLightningFx.actorColor);
        const flickerSeed = Math.floor(frame / 3);

        return (
          <g>
            <HouseInitiationGlow color={skyLightningFx.actorColor} t={t} cell={cell} mode="launch" />
            {skyLightningFx.targets.map((rc, idx) => {
              const [tx, ty] = cellCenter(rc);
              const cloudY = Math.max(36 * unitScale, ty - 88 * unitScale);
              const arcProg = easeOutCubic(clamp01((t - 0.08) / 0.28));
              const ex = from[0] + (tx - from[0]) * arcProg;
              const ey = from[1] + (cloudY - from[1]) * arcProg;
              const cloudT = clamp01((t - 0.2) / 0.2);
              const cloudFade = clamp01((1 - t) / 0.22);
              const strikeT = clamp01((t - 0.38) / 0.62);
              const boltAlpha = strikeT < 0.55 ? (frame % 4 < 2 ? 1 : 0.7) : clamp01((1 - strikeT) / 0.45);

              return (
                <g key={idx}>
                  {/* Electric Tether House -> Cloud */}
                  {t > 0.08 && t < 0.7 && (
                    <g opacity={clamp01((0.7 - t) / 0.18)}>
                      <polyline points={jaggedPoints(from[0], from[1], ex, ey, flickerSeed + idx * 17, 16)} fill="none" stroke={pal.primary} strokeWidth={7} strokeLinejoin="round" />
                      <polyline points={jaggedPoints(from[0], from[1], ex, ey, flickerSeed + idx * 17, 16)} fill="none" stroke="#FEF08A" strokeWidth={3} strokeLinejoin="round" />
                    </g>
                  )}
                  {/* Storm Cloud above target */}
                  {cloudT > 0 && cloudFade > 0.01 && (
                    <g transform={`translate(${tx}, ${cloudY}) scale(${easeOutBack(cloudT) * unitScale})`} opacity={cloudFade}>
                      <CartoonThunderCloudSvg pal={pal} />
                    </g>
                  )}
                  {/* Forked Golden Lightning Bolt slamming down */}
                  {strikeT > 0 && (
                    <g>
                      <g opacity={boltAlpha}>
                        <polyline points={jaggedPoints(tx, cloudY + 10, tx, ty, flickerSeed + 99 + idx * 31, 15)} fill="none" stroke="#111827" strokeWidth={12} strokeLinejoin="round" />
                        <polyline points={jaggedPoints(tx, cloudY + 10, tx, ty, flickerSeed + 99 + idx * 31, 15)} fill="none" stroke="#FACC15" strokeWidth={8} strokeLinejoin="round" />
                        <polyline points={jaggedPoints(tx, cloudY + 10, tx, ty, flickerSeed + 99 + idx * 31, 15)} fill="none" stroke="#FFFFFF" strokeWidth={3.2} strokeLinejoin="round" />
                        {/* Side fork */}
                        <polyline points={jaggedPoints(tx, cloudY + (ty - cloudY) * 0.48, tx + (idx % 2 === 0 ? 28 : -28), ty - 8, flickerSeed + 173 + idx * 19, 10)} fill="none" stroke="#38BDF8" strokeWidth={4} strokeLinejoin="round" />
                      </g>
                      <circle cx={tx} cy={ty} r={(12 + easeOutCubic(strikeT) * 48) * unitScale} fill="none" stroke={pal.primary} strokeWidth={(1 - strikeT) * 8 + 2} opacity={(1 - strikeT) * 0.9} />
                      <g transform={`translate(${tx}, ${ty}) scale(${easeOutBack(clamp01(strikeT / 0.22)) * unitScale})`} opacity={clamp01((1 - strikeT) / 0.4)}>
                        <polygon points={starPoints(28, 12, 8, strikeT * 1.8)} fill={pal.primary} stroke="#111827" strokeWidth={2.8} />
                        <polygon points={starPoints(14, 6, 8, -strikeT)} fill="#FEF08A" />
                      </g>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        );
      })()}

      {/* 4. CRYO FREEZE — 3 Frost Comets Shoot from Caster's House -> Frosted Ice + Cracks on Opponent Houses */}
      {cryoFreezeFx && cryoFreezeFx.progress > 0 && cryoFreezeFx.progress < 1 && (() => {
        const t = cryoFreezeFx.progress;
        const pal = HOUSE_PAL[cryoFreezeFx.actorColor];
        const from = yardCenter(cryoFreezeFx.actorColor);
        const rivals = ALL_COLORS.filter((c) => c !== cryoFreezeFx.actorColor);
        return (
          <g>
            <HouseInitiationGlow color={cryoFreezeFx.actorColor} t={t} cell={cell} mode="launch" />
            {rivals.map((rc, idx) => {
              const target = yardCenter(rc);
              const yd = YARD_ORIGIN[rc];
              const ctrl = getArcControl(from, target, center, 52 * unitScale);
              const localFlight = clamp01((t - 0.1 - idx * 0.04) / 0.34);
              const eased = easeInOutCubic(localFlight);
              const localImpact = clamp01((t - 0.42 - idx * 0.04) / 0.58);
              const head = evalQuad(from, ctrl, target, eased);
              const ribbonD = buildQuadSegmentPath(from, ctrl, target, Math.max(0, eased - 0.45), eased);
              const iceAppear = easeOutCubic(clamp01(localImpact / 0.22));
              const iceFade = clamp01((1 - localImpact) / 0.35);

              return (
                <g key={rc}>
                  {localFlight > 0 && localImpact < 0.18 && (
                    <g>
                      <EnergyRibbonSvg d={ribbonD} pal={pal} alpha={0.9} coreColor="#E0F2FE" widthScale={0.9 * unitScale} />
                      <g transform={`translate(${head[0]}, ${head[1]}) rotate(${localFlight * 340}) scale(${unitScale})`}>
                        <SnowflakeSvg r={16} />
                      </g>
                    </g>
                  )}
                  {localImpact > 0 && (
                    <g opacity={iceFade * iceAppear}>
                      <rect
                        x={yd.c * cell + 4}
                        y={yd.r * cell + 4}
                        width={cell * 6 - 8}
                        height={cell * 6 - 8}
                        rx={12}
                        fill="rgba(56, 189, 248, 0.32)"
                        stroke="#38BDF8"
                        strokeWidth={6}
                      />
                      {/* Radiating Ice Crack Lines */}
                      {[0, 1, 2, 3, 4, 5].map((k) => {
                        const a = (Math.PI / 3) * k + 0.3;
                        const reach = 92 * unitScale * iceAppear;
                        return (
                          <line
                            key={k}
                            x1={target[0]}
                            y1={target[1]}
                            x2={target[0] + Math.cos(a) * reach}
                            y2={target[1] + Math.sin(a) * reach}
                            stroke="rgba(224,242,254,0.88)"
                            strokeWidth={2.5}
                          />
                        );
                      })}
                      <g transform={`translate(${target[0]}, ${target[1]}) rotate(${localImpact * 70}) scale(${easeOutBack(clamp01(localImpact / 0.26)) * unitScale})`}>
                        <SnowflakeSvg r={30} />
                      </g>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        );
      })()}

      {/* 5. IRON SHIELD SELF-BUFF — Hexagonal Cyan Dome + 4 Orbiting Hex Plates + Shield Crest inside Caster House */}
      {ironShieldCastFx && ironShieldCastFx.progress > 0 && ironShieldCastFx.progress < 1 && (() => {
        const t = ironShieldCastFx.progress;
        const [cx, cy] = yardCenter(ironShieldCastFx.actorColor);
        const fade = clamp01((1 - t) / 0.28);
        const domeR = (44 + easeOutCubic(clamp01(t / 0.45)) * 56) * unitScale;
        const orbitR = (76 * (1 - easeOutCubic(clamp01(t / 0.55))) + 38) * unitScale;

        return (
          <g>
            <HouseInitiationGlow color={ironShieldCastFx.actorColor} t={t} cell={cell} mode="buff" />
            <g transform={`translate(${cx}, ${cy})`} opacity={fade}>
              <polygon points={hexPoints(domeR, t * 0.5)} fill="rgba(56, 189, 248, 0.22)" stroke="#38BDF8" strokeWidth={5} />
              {[0, 1, 2, 3].map((i) => {
                const a = t * 4.6 + (Math.PI / 2) * i;
                return (
                  <g key={i} transform={`translate(${Math.cos(a) * orbitR}, ${Math.sin(a) * orbitR})`}>
                    <polygon points={hexPoints(12 * unitScale, a)} fill="#BAE6FD" stroke="#0284C7" strokeWidth={2.4} />
                  </g>
                );
              })}
              <g transform={`scale(${easeOutBack(clamp01(t / 0.28)) * 1.25 * unitScale})`}>
                <ShieldCrestSvg />
              </g>
            </g>
          </g>
        );
      })()}

      {/* 6. QUANTUM SWAP — Twin Tractor Beams -> Spinning Vortex Portals -> Opposing Cross-Flying Orbs */}
      {quantumSwapFx && quantumSwapFx.progress > 0 && quantumSwapFx.progress < 1 && (() => {
        const t = quantumSwapFx.progress;
        const aPal = HOUSE_PAL[quantumSwapFx.actorColor];
        const tPal = HOUSE_PAL[quantumSwapFx.targetColor];
        const house = yardCenter(quantumSwapFx.actorColor);
        const p1 = cellCenter(quantumSwapFx.from);
        const p2 = cellCenter(quantumSwapFx.to);
        const c1 = getArcControl(house, p1, center, 56 * unitScale);
        const c2 = getArcControl(house, p2, center, 56 * unitScale);
        const flightT = clamp01((t - 0.08) / 0.34);
        const easedFlight = easeInOutCubic(flightT);
        const impactT = clamp01((t - 0.4) / 0.6);

        const dx = p2[0] - p1[0];
        const dy = p2[1] - p1[1];
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const lift = Math.min(72 * unitScale, dist * 0.36);
        const midX = (p1[0] + p2[0]) / 2;
        const midY = (p1[1] + p2[1]) / 2;
        const arcA: [number, number] = [midX + nx * lift, midY + ny * lift];
        const arcB: [number, number] = [midX - nx * lift, midY - ny * lift];

        const swapProg = easeInOutCubic(clamp01(impactT / 0.65));
        const swapFade = clamp01((1 - impactT) / 0.35);
        const orbA = evalQuad(p1, arcA, p2, swapProg);
        const orbB = evalQuad(p2, arcB, p1, swapProg);

        return (
          <g>
            <HouseInitiationGlow color={quantumSwapFx.actorColor} t={t} cell={cell} mode="launch" />
            {flightT > 0 && t < 0.56 && (
              <g>
                <EnergyRibbonSvg d={buildQuadSegmentPath(house, c1, p1, Math.max(0, easedFlight - 0.55), easedFlight)} pal={aPal} alpha={clamp01((0.56 - t) / 0.14)} coreColor="#F5D0FE" widthScale={0.85 * unitScale} />
                <EnergyRibbonSvg d={buildQuadSegmentPath(house, c2, p2, Math.max(0, easedFlight - 0.55), easedFlight)} pal={aPal} alpha={clamp01((0.56 - t) / 0.14)} coreColor="#F5D0FE" widthScale={0.85 * unitScale} />
              </g>
            )}
            {impactT > 0 && (
              <g opacity={swapFade}>
                <EnergyRibbonSvg d={buildQuadSegmentPath(p1, arcA, p2, Math.max(0, swapProg - 0.48), swapProg)} pal={aPal} alpha={1} coreColor="#FFFFFF" widthScale={0.9 * unitScale} />
                <EnergyRibbonSvg d={buildQuadSegmentPath(p2, arcB, p1, Math.max(0, swapProg - 0.48), swapProg)} pal={tPal} alpha={1} coreColor="#FFFFFF" widthScale={0.9 * unitScale} />
                {[p1, p2].map(([px, py], i) => (
                  <g key={i} transform={`translate(${px}, ${py}) rotate(${impactT * 360})`}>
                    <circle cx={0} cy={0} r={25 * unitScale} fill="rgba(217,70,239,0.16)" stroke="#D946EF" strokeWidth={4.5} strokeDasharray="10 6" />
                  </g>
                ))}
                <circle cx={orbA[0]} cy={orbA[1]} r={13 * unitScale} fill={aPal.primary} stroke="#FFFFFF" strokeWidth={3.2} />
                <circle cx={orbB[0]} cy={orbB[1]} r={13 * unitScale} fill={tPal.primary} stroke="#FFFFFF" strokeWidth={3.2} />
              </g>
            )}
          </g>
        );
      })()}

      {/* 7. PLASMA LANDMINE DETONATION — Comic Starburst + Dual Expanding Blast Rings */}
      {landmineDetonateFx && landmineDetonateFx.progress > 0 && landmineDetonateFx.progress < 1 && (() => {
        const t = landmineDetonateFx.progress;
        const [tx, ty] = cellCenter(landmineDetonateFx.coord);
        const fade = clamp01((1 - t) / 0.42);
        return (
          <g>
            {t < 0.24 && (
              <circle cx={tx} cy={ty} r={(16 + t * 120) * unitScale} fill="#FFFFFF" opacity={(1 - t / 0.24) * 0.85} />
            )}
            <circle cx={tx} cy={ty} r={(16 + easeOutCubic(t) * 70) * unitScale} fill="none" stroke="#EF4444" strokeWidth={(1 - t) * 9 + 2} opacity={1 - t} />
            <circle cx={tx} cy={ty} r={(10 + easeOutCubic(t) * 48) * unitScale} fill="none" stroke="#FACC15" strokeWidth={(1 - t) * 5 + 1.5} opacity={(1 - t) * 0.78} />
            <g transform={`translate(${tx}, ${ty}) scale(${easeOutBack(clamp01(t / 0.25)) * unitScale})`} opacity={fade}>
              <polygon points={starPoints(42, 19, 9, t * 1.4)} fill="#EF4444" stroke="#111827" strokeWidth={3.4} strokeLinejoin="round" />
              <polygon points={starPoints(24, 11, 9, -t * 1.2)} fill="#FEF08A" />
            </g>
          </g>
        );
      })()}
    </g>
  );
};

/**
 * Authentic 6-prong metallic proximity landmine disc (matches drawLandmineDisc in NoMercyBoardFx.tsx)
 */
export const ExactLandminePieceSvg: React.FC<{ cx: number; cy: number; cell: number; timeSec: number }> = ({
  cx,
  cy,
  cell,
  timeSec,
}) => {
  const sc = (cell / 40) * 0.92;
  const blink = 0.65 + 0.35 * Math.sin(timeSec * 14);
  return (
    <g transform={`translate(${cx}, ${cy}) scale(${sc})`}>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (Math.PI / 3) * i;
        return (
          <g key={i}>
            <line x1={Math.cos(a) * 10} y1={Math.sin(a) * 10} x2={Math.cos(a) * 19} y2={Math.sin(a) * 19} stroke="#111827" strokeWidth={4.6} strokeLinecap="round" />
            <line x1={Math.cos(a) * 11} y1={Math.sin(a) * 11} x2={Math.cos(a) * 18.5} y2={Math.sin(a) * 18.5} stroke="#94A3B8" strokeWidth={2.4} strokeLinecap="round" />
          </g>
        );
      })}
      <circle cx={0} cy={0} r={15} fill="#1E293B" stroke="#F43F5E" strokeWidth={3.2} />
      <circle cx={0} cy={0} r={10.5} fill="#334155" stroke="#0F172A" strokeWidth={1.6} />
      <circle cx={0} cy={0} r={5.5} fill={blink > 0.72 ? '#FF2A55' : '#EF4444'} stroke="#FEF08A" strokeWidth={1.5} />
      <circle cx={-1.6} cy={-1.6} r={1.8} fill="#FFFFFF" />
    </g>
  );
};

/**
 * Authentic Cosmic Wormhole Portal Pair (matches drawCosmicWormhole in NoMercyBoardFx.tsx)
 */
export const ExactCosmicWormholesSvg: React.FC<{
  portals: [[number, number], [number, number]];
  cell: number;
  timeSec: number;
}> = ({ portals, cell, timeSec }) => {
  const p0: [number, number] = [(portals[0][1] + 0.5) * cell, (portals[0][0] + 0.5) * cell];
  const p1: [number, number] = [(portals[1][1] + 0.5) * cell, (portals[1][0] + 0.5) * cell];
  const r = cell * 0.48;
  return (
    <g>
      <path
        d={`M ${p0[0]} ${p0[1]} Q ${7.5 * cell} ${7.5 * cell} ${p1[0]} ${p1[1]}`}
        fill="none"
        stroke="#8B5CF6"
        strokeWidth={7}
        opacity={0.35}
      />
      <path
        d={`M ${p0[0]} ${p0[1]} Q ${7.5 * cell} ${7.5 * cell} ${p1[0]} ${p1[1]}`}
        fill="none"
        stroke="#22D3EE"
        strokeWidth={3.5}
        strokeDasharray="10 7"
        strokeDashoffset={-timeSec * 80}
      />
      {[p0, p1].map(([wx, wy], idx) => (
        <g key={idx} transform={`translate(${wx}, ${wy})`}>
          <circle cx={0} cy={0} r={r * 1.25} fill="rgba(139, 92, 246, 0.3)" />
          <g transform={`rotate(${timeSec * 160})`}>
            <circle cx={0} cy={0} r={r * 0.96} fill="none" stroke="#22D3EE" strokeWidth={3.2} strokeDasharray="12 8" />
          </g>
          <g transform={`rotate(${-timeSec * 240})`}>
            <circle cx={0} cy={0} r={r * 0.66} fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeDasharray="6 5" />
          </g>
          <circle cx={0} cy={0} r={r * 0.44} fill="#090D1F" stroke="#E9D5FF" strokeWidth={2.2} />
        </g>
      ))}
    </g>
  );
};
