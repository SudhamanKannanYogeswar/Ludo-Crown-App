import React from 'react';

export interface MoveFxRenderProps {
  style: 'flame' | 'portal' | 'bolt' | 'energy' | 'warp';
  pointsPx: [number, number][];
  progress: number;
  primary: string;
  secondary: string;
  glow: string;
  core: string;
  afterburnerScale?: number;
  smokePuffs?: boolean;
  smokeColor?: string;
  particleCount?: number;
}

export interface CaptureFxRenderProps {
  fromPx: [number, number];
  toPx: [number, number];
  progress: number;
  delivery: 'projectile' | 'beam' | 'shield_ricochet' | 'fallback_burst';
  arcHeight: number;
  showReticle: boolean;
  primary: string;
  secondary: string;
  glow: string;
  core: string;
  rayCount?: number;
  shockwaveRadius?: number;
  smokePlume?: boolean;
  shrapnelCount?: number;
}

function makeStarPoints(cx: number, cy: number, spikes: number, outerR: number, innerR: number, rotOffset = 0): string {
  const pts: string[] = [];
  const step = Math.PI / spikes;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step - Math.PI / 2 + rotOffset;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

/**
 * Shared high-impact SVG Move FX choreography renderer used by BOTH
 * LudoBoard (live gameplay) and FxLivePreviewStage (before-you-buy shop demo).
 */
export function MoveFxTrailLayer({
  style,
  pointsPx,
  progress,
  primary,
  secondary,
  glow,
  core,
  afterburnerScale = 1.35,
  smokePuffs = true,
  smokeColor = '#E2E8F0',
  particleCount = 8,
}: MoveFxRenderProps) {
  if (pointsPx.length < 2) return null;

  const head = pointsPx[pointsPx.length - 1];
  const prev = pointsPx[pointsPx.length - 2];
  const origin = pointsPx[0];
  const dx = head[0] - prev[0];
  const dy = head[1] - prev[1];
  const len = Math.hypot(dx, dy);
  const angleDeg = len > 0.5 ? (Math.atan2(dy, dx) * 180) / Math.PI : 0;
  const angleRad = (angleDeg * Math.PI) / 180;

  // 1) THRUSTER DASH — billowing smoke + blazing multi-layer jet afterburner cone + glowing embers
  if (style === 'flame') {
    const flicker = 0.9 + Math.sin(progress * Math.PI * 10) * 0.16;
    const flameLen = 28 * afterburnerScale * flicker;
    const flameHalfW = 10.5 * afterburnerScale;

    return (
      <g className="pointer-events-none">
        {/* Soft scorched heat bloom along path */}
        <polyline
          points={pointsPx.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
          fill="none"
          stroke={glow}
          strokeWidth={15}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.32}
        />
        {/* Intense plasma-fire core ribbon */}
        <polyline
          points={pointsPx.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
          fill="none"
          stroke={primary}
          strokeWidth={7.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.78}
        />
        <polyline
          points={pointsPx.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
          fill="none"
          stroke={secondary}
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.92}
        />

        {/* Billowing smoke clouds along recent tiles */}
        {smokePuffs &&
          pointsPx.slice(0, -1).map(([px, py], idx) => {
            const age = 1 - idx / Math.max(1, pointsPx.length - 1);
            const r = 5.5 + age * 6.5;
            const driftX = (idx % 2 === 0 ? -1 : 1) * (2.5 + age * 3);
            const driftY = -2 - age * 5;
            return (
              <g key={`smoke-${idx}`} opacity={0.58 * (1 - age * 0.45)}>
                <circle cx={px + driftX} cy={py + driftY} r={r} fill={smokeColor} />
                <circle cx={px - driftX * 0.6} cy={py + driftY + 2} r={r * 0.72} fill="#CBD5E1" />
              </g>
            );
          })}

        {/* Scorching ground glow beneath rocket nozzle */}
        <ellipse cx={head[0]} cy={head[1] + 2} rx={15 * afterburnerScale} ry={7 * afterburnerScale} fill={glow} opacity={0.36} />

        {/* Multi-layered directional rocket exhaust plume oriented opposite travel angle */}
        <g transform={`translate(${head[0]}, ${head[1] - 6}) rotate(${angleDeg + 180})`}>
          {/* Outer roaring red-orange flame tongues */}
          <path
            d={`M 0 ${-flameHalfW} Q ${flameLen * 0.48} ${-flameHalfW * 0.7} ${flameLen} 0 Q ${flameLen * 0.48} ${flameHalfW * 0.7} 0 ${flameHalfW} Z`}
            fill={glow}
            opacity={0.85}
          />
          {/* Jagged side flame spikes */}
          <polygon
            points={`2,${-flameHalfW * 0.9} ${flameLen * 0.62},${-flameHalfW * 0.55} ${flameLen * 0.45},0`}
            fill={primary}
            opacity={0.92}
          />
          <polygon
            points={`2,${flameHalfW * 0.9} ${flameLen * 0.62},${flameHalfW * 0.55} ${flameLen * 0.45},0`}
            fill={primary}
            opacity={0.92}
          />
          {/* Mid golden-amber flame */}
          <path
            d={`M 0 ${-flameHalfW * 0.62} Q ${flameLen * 0.36} ${-flameHalfW * 0.42} ${flameLen * 0.74} 0 Q ${flameLen * 0.36} ${flameHalfW * 0.42} 0 ${flameHalfW * 0.62} Z`}
            fill={secondary}
          />
          {/* Incandescent white-hot nozzle core */}
          <path
            d={`M -1 ${-flameHalfW * 0.32} Q ${flameLen * 0.2} ${-flameHalfW * 0.18} ${flameLen * 0.42} 0 Q ${flameLen * 0.2} ${flameHalfW * 0.18} -1 ${flameHalfW * 0.32} Z`}
            fill={core}
          />
        </g>

        {/* Radial flying ember sparks drifting backward from nozzle */}
        {Array.from({ length: Math.min(8, particleCount) }).map((_, i) => {
          const seed = (i * 0.618 + progress * 1.4) % 1;
          const backDist = 12 + seed * 26 * afterburnerScale;
          const spreadAngle = angleRad + Math.PI + ((i % 2 === 0 ? 1 : -1) * (0.22 + (i % 3) * 0.24));
          const sx = head[0] + Math.cos(spreadAngle) * backDist;
          const sy = head[1] - 6 + Math.sin(spreadAngle) * backDist;
          const sr = Math.max(1.3, (1 - seed) * 3.4);
          return (
            <circle
              key={`ember-${i}`}
              cx={sx}
              cy={sy}
              r={sr}
              fill={i % 2 === 0 ? core : secondary}
              opacity={1 - seed * 0.75}
            />
          );
        })}
      </g>
    );
  }

  // 2) CHRONO WARP RINGS — Rotating double-square mandala portals + glowing astral tether + arcane shards
  if (style === 'portal') {
    const spin = progress * 110;
    const midX = (origin[0] + head[0]) / 2;
    const midY = (origin[1] + head[1]) / 2 - 14;
    const pathD = `M ${origin[0]} ${origin[1]} Q ${midX} ${midY} ${head[0]} ${head[1]}`;

    return (
      <g className="pointer-events-none">
        {/* Astral emerald energy bridge connecting origin & head */}
        <path d={pathD} fill="none" stroke={glow} strokeWidth={8} strokeLinecap="round" opacity={0.34} />
        <path
          d={pathD}
          fill="none"
          stroke={primary}
          strokeWidth={3}
          strokeDasharray="6 4"
          strokeLinecap="round"
          opacity={0.9}
        />

        {[origin, head].map(([rx, ry], idx) => {
          const isHead = idx === 1;
          const scale = isHead ? 0.9 + Math.sin(progress * Math.PI) * 0.25 : 0.85;
          return (
            <g key={`mandala-${idx}`} transform={`translate(${rx}, ${ry}) scale(${scale})`}>
              {/* Soft emerald portal vortex */}
              <circle cx={0} cy={0} r={14} fill={glow} opacity={0.28} />
              {/* Outer antique bronze halo */}
              <circle
                cx={0}
                cy={0}
                r={17}
                fill="none"
                stroke={secondary}
                strokeWidth={2}
                strokeDasharray="5 3"
                opacity={0.85}
              />
              {/* Nested rotating mystic rune squares */}
              <rect
                x={-11}
                y={-11}
                width={22}
                height={22}
                fill="none"
                stroke={primary}
                strokeWidth={2}
                transform={`rotate(${spin})`}
              />
              <rect
                x={-11}
                y={-11}
                width={22}
                height={22}
                fill="none"
                stroke={core}
                strokeWidth={1.6}
                transform={`rotate(${45 - spin})`}
              />
              <circle cx={0} cy={0} r={4.5} fill={core} opacity={0.9} />
              {/* Orbiting arcane emerald shards */}
              {[0, 120, 240].map((deg) => {
                const rad = ((deg + spin * 2) * Math.PI) / 180;
                return (
                  <circle
                    key={deg}
                    cx={Math.cos(rad) * 18}
                    cy={Math.sin(rad) * 18}
                    r={2.2}
                    fill={core}
                  />
                );
              })}
            </g>
          );
        })}
      </g>
    );
  }

  // 3) ARC BOLT ZIP — Multi-segment crackling jagged lightning + forked branches + electric sparks
  if (style === 'bolt') {
    const startPt = pointsPx[0];
    const endPt = head;
    const totalDx = endPt[0] - startPt[0];
    const totalDy = endPt[1] - startPt[1];
    const totalLen = Math.max(1, Math.hypot(totalDx, totalDy));
    const nx = -totalDy / totalLen;
    const ny = totalDx / totalLen;

    const segments = 7;
    const boltPts: [number, number][] = [];
    for (let i = 0; i <= segments; i++) {
      const frac = i / segments;
      const bx = startPt[0] + totalDx * frac;
      const by = startPt[1] + totalDy * frac - 4 * Math.sin(frac * Math.PI);
      if (i === 0 || i === segments) {
        boltPts.push([bx, by]);
      } else {
        const jitter =
          Math.sin(i * 4.3 + progress * 24) * 9.5 +
          Math.cos(i * 7.1 - progress * 18) * 4.5;
        boltPts.push([bx + nx * jitter, by + ny * jitter]);
      }
    }
    const boltStr = boltPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

    // Two crackling side fork branches
    const forkAnchorA = boltPts[Math.min(2, boltPts.length - 1)];
    const forkEndA: [number, number] = [
      forkAnchorA[0] + nx * 14 - totalDx * 0.08,
      forkAnchorA[1] + ny * 14 - 8,
    ];
    const forkAnchorB = boltPts[Math.min(5, boltPts.length - 1)];
    const forkEndB: [number, number] = [
      forkAnchorB[0] - nx * 13 + totalDx * 0.05,
      forkAnchorB[1] - ny * 13 + 7,
    ];

    return (
      <g className="pointer-events-none">
        {/* Outer cyan glow */}
        <polyline points={boltStr} fill="none" stroke={glow} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" opacity={0.45} />
        {/* Forked electric arcs */}
        <polyline
          points={`${forkAnchorA[0]},${forkAnchorA[1]} ${(forkAnchorA[0] + forkEndA[0]) / 2 + 3},${(forkAnchorA[1] + forkEndA[1]) / 2 - 4} ${forkEndA[0]},${forkEndA[1]}`}
          fill="none"
          stroke={secondary}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <polyline
          points={`${forkAnchorB[0]},${forkAnchorB[1]} ${(forkAnchorB[0] + forkEndB[0]) / 2 - 3},${(forkAnchorB[1] + forkEndB[1]) / 2 + 4} ${forkEndB[0]},${forkEndB[1]}`}
          fill="none"
          stroke={secondary}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        {/* Crisp main electric bolt */}
        <polyline points={boltStr} fill="none" stroke={primary} strokeWidth={4.8} strokeLinecap="round" strokeLinejoin="round" />
        {/* White-hot plasma core */}
        <polyline points={boltStr} fill="none" stroke={core} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        {/* Snapping spark nodes */}
        {boltPts.slice(1, -1).map(([sx, sy], idx) => (
          <circle key={`bolt-spark-${idx}`} cx={sx} cy={sy} r={idx % 2 === 0 ? 3.2 : 2.1} fill={core} />
        ))}
        {/* Impact electric halo around moving head */}
        <circle cx={endPt[0]} cy={endPt[1] - 4} r={11 + Math.sin(progress * Math.PI * 8) * 3} fill="none" stroke={secondary} strokeWidth={2} opacity={0.85} />
      </g>
    );
  }

  // Tier 2 Lightweight Built-in Fallbacks ('energy' | 'warp')
  if (style === 'warp') {
    return (
      <g className="pointer-events-none">
        {[origin, head].map(([wx, wy], idx) => (
          <g key={`t2-warp-${idx}`} transform={`translate(${wx}, ${wy})`}>
            <circle cx={0} cy={0} r={idx === 0 ? 12 : 15} fill="none" stroke={primary} strokeWidth={2.4} strokeDasharray="5 3" />
            <circle cx={0} cy={0} r={idx === 0 ? 6 : 9} fill={glow} opacity={0.3} />
          </g>
        ))}
      </g>
    );
  }

  return (
    <g className="pointer-events-none">
      <polyline
        points={pointsPx.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
        fill="none"
        stroke={glow}
        strokeWidth={9}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.42}
      />
      <polyline
        points={pointsPx.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
        fill="none"
        stroke={primary}
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.9}
      />
    </g>
  );
}

/**
 * Shared high-impact SVG Capture Finisher FX renderer used by BOTH
 * LudoBoard (live gameplay) and FxLivePreviewStage (before-you-buy shop demo).
 */
export function CaptureFinisherLayer({
  fromPx,
  toPx,
  progress,
  delivery,
  arcHeight,
  showReticle,
  primary,
  secondary,
  glow,
  core,
  rayCount = 12,
  shockwaveRadius = 42,
  smokePlume = true,
  shrapnelCount = 10,
}: CaptureFxRenderProps) {
  const [x1, y1] = fromPx;
  const [x2, y2] = toPx;
  const p = Math.max(0, Math.min(1, progress));

  // 1) PULSE GRENADE TOSS — Spinning tactical canister + blinking reticle + comic starburst + smoke & shrapnel
  if (delivery === 'projectile') {
    const split = 0.56;
    const flightT = Math.min(1, p / split);
    const px = x1 + (x2 - x1) * flightT;
    const py = y1 - 8 + (y2 - y1) * flightT - Math.sin(flightT * Math.PI) * arcHeight;
    const blastT = p > split ? (p - split) / (1 - split) : 0;

    // Canister smoke trail dots during lob
    const trailDots = [0.22, 0.45, 0.72].map((offset) => {
      const ft = Math.max(0, flightT - offset * 0.25);
      return [
        x1 + (x2 - x1) * ft,
        y1 - 8 + (y2 - y1) * ft - Math.sin(ft * Math.PI) * arcHeight,
      ] as [number, number];
    });

    return (
      <g className="pointer-events-none">
        {/* Blinking targeting lock reticle on victim tile before blast */}
        {showReticle && p < 0.78 && (
          <g transform={`translate(${x2}, ${y2})`}>
            <circle
              cx={0}
              cy={0}
              r={21 - flightT * 7}
              fill="rgba(239,68,68,0.16)"
              stroke={primary}
              strokeWidth={2.4}
              strokeDasharray="4 3"
              opacity={0.9}
            />
            <circle cx={0} cy={0} r={3.5} fill={flightT > 0.65 ? core : primary} />
          </g>
        )}

        {/* Arcing grenade canister + smoke trail */}
        {p <= split + 0.04 && (
          <>
            {trailDots.map(([tx, ty], i) => (
              <circle
                key={`gtrail-${i}`}
                cx={tx}
                cy={ty}
                r={3.2 - i * 0.6}
                fill="#CBD5E1"
                opacity={0.55 - i * 0.14}
              />
            ))}
            <g transform={`translate(${px}, ${py}) rotate(${flightT * 540})`}>
              {/* Glowing hazard aura */}
              <circle cx={0} cy={0} r={11.5} fill={glow} opacity={0.48} />
              {/* Tactical ribbed grenade casing */}
              <rect
                x={-6}
                y={-7.5}
                width={12}
                height={15}
                rx={4.5}
                fill="#1E293B"
                stroke="#111827"
                strokeWidth={1.6}
              />
              {/* Glowing plasma core band */}
              <rect x={-5.2} y={-2.2} width={10.4} height={4.4} rx={1.5} fill={primary} />
              <circle cx={0} cy={0} r={2.2} fill={core} />
              {/* Top fuse pin ring */}
              <rect x={-2.5} y={-10} width={5} height={3} rx={1} fill="#94A3B8" stroke="#111827" strokeWidth={1} />
            </g>
          </>
        )}

        {/* 3-Stage Comic Detonation */}
        {blastT > 0 && (
          <g transform={`translate(${x2}, ${y2 - 6})`}>
            {/* Expanding shockwave ring */}
            <circle
              cx={0}
              cy={0}
              r={10 + blastT * shockwaveRadius}
              fill={glow}
              fillOpacity={0.35 * (1 - blastT)}
              stroke={secondary}
              strokeWidth={4.5 * (1 - blastT * 0.5)}
              opacity={1 - blastT * 0.75}
            />

            {/* Billowing dark + warm smoke plume puffs */}
            {smokePlume &&
              [0, 60, 120, 180, 240, 300].map((deg, idx) => {
                const rad = (deg * Math.PI) / 180;
                const dist = 8 + blastT * 24;
                const puffR = (7 + (idx % 2) * 3) * (1 - blastT * 0.45);
                return (
                  <circle
                    key={`plume-${idx}`}
                    cx={Math.cos(rad) * dist}
                    cy={Math.sin(rad) * dist - blastT * 6}
                    r={puffR}
                    fill={idx % 2 === 0 ? '#475569' : '#94A3B8'}
                    opacity={(1 - blastT) * 0.65}
                  />
                );
              })}

            {/* Spiky comic fire star blast */}
            <polygon
              points={makeStarPoints(
                0,
                0,
                Math.max(6, Math.floor(rayCount / 2)),
                14 + blastT * 26,
                7 + blastT * 11,
                blastT * 0.5
              )}
              fill={primary}
              stroke={secondary}
              strokeWidth={2}
              opacity={Math.max(0, 1 - blastT * 0.85)}
            />
            <polygon
              points={makeStarPoints(0, 0, 6, 9 + blastT * 16, 4 + blastT * 7, -blastT * 0.6)}
              fill={core}
              opacity={Math.max(0, 1 - blastT * 0.9)}
            />

            {/* Radial hot shrapnel sparks */}
            {Array.from({ length: Math.min(12, shrapnelCount) }).map((_, idx) => {
              const rad = ((idx * 360) / shrapnelCount) * (Math.PI / 180);
              const dist = 12 + blastT * 36;
              return (
                <circle
                  key={`shrapnel-${idx}`}
                  cx={Math.cos(rad) * dist}
                  cy={Math.sin(rad) * dist}
                  r={Math.max(1.2, 3.2 * (1 - blastT))}
                  fill={idx % 2 === 0 ? core : secondary}
                  opacity={1 - blastT}
                />
              );
            })}
          </g>
        )}
      </g>
    );
  }

  // 2) ARC LASER ZAP — Charge orb + target reticle + 3-layer hyper-beam + sinusoidal helix + EMP ring
  if (delivery === 'beam') {
    const chargeEnd = 0.25;
    const beamEnd = 0.82;
    const chargeT = Math.min(1, p / chargeEnd);
    const isFiring = p >= chargeEnd && p <= beamEnd;
    const fadeT = p > beamEnd ? (p - beamEnd) / (1 - beamEnd) : 0;

    const sx1 = x1;
    const sy1 = y1 - 12;
    const sx2 = x2;
    const sy2 = y2 - 12;
    const dx = sx2 - sx1;
    const dy = sy2 - sy1;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / dist;
    const ny = dx / dist;

    // Sinusoidal helix wrapping the main hyper-beam
    const helixPts: string[] = [];
    if (isFiring || fadeT < 1) {
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const amp = Math.sin(u * Math.PI) * 6.5;
        const wave = Math.sin(u * Math.PI * 5 - p * 26) * amp;
        const hx = sx1 + dx * u + nx * wave;
        const hy = sy1 + dy * u + ny * wave;
        helixPts.push(`${hx.toFixed(1)},${hy.toFixed(1)}`);
      }
    }

    const beamOpacity = isFiring ? 1 : p < chargeEnd ? 0 : Math.max(0, 1 - fadeT);

    return (
      <g className="pointer-events-none">
        {/* Rotating tactical lock-on reticle */}
        {showReticle && (
          <g transform={`translate(${sx2}, ${sy2}) rotate(${p * 180})`} opacity={1 - fadeT * 0.9}>
            <circle
              cx={0}
              cy={0}
              r={21 - chargeT * 4}
              fill="rgba(6,182,212,0.14)"
              stroke={primary}
              strokeWidth={2.2}
              strokeDasharray="6 4"
            />
            <line x1={-25} y1={0} x2={-12} y2={0} stroke={core} strokeWidth={2.2} />
            <line x1={12} y1={0} x2={25} y2={0} stroke={core} strokeWidth={2.2} />
            <line x1={0} y1={-25} x2={0} y2={-12} stroke={core} strokeWidth={2.2} />
            <line x1={0} y1={12} x2={0} y2={25} stroke={core} strokeWidth={2.2} />
          </g>
        )}

        {/* Charging plasma orb at attacker */}
        <g transform={`translate(${sx1}, ${sy1})`} opacity={1 - fadeT}>
          <circle cx={0} cy={0} r={5 + chargeT * 7} fill={glow} opacity={0.55} />
          <circle cx={0} cy={0} r={3 + chargeT * 3.5} fill={core} />
        </g>

        {/* Blistering 3-layer hyper-beam + helix */}
        {p >= chargeEnd && (
          <g opacity={beamOpacity}>
            <line x1={sx1} y1={sy1} x2={sx2} y2={sy2} stroke={secondary} strokeWidth={15} strokeLinecap="round" opacity={0.42} />
            <line x1={sx1} y1={sy1} x2={sx2} y2={sy2} stroke={primary} strokeWidth={7} strokeLinecap="round" />
            <line x1={sx1} y1={sy1} x2={sx2} y2={sy2} stroke={core} strokeWidth={3} strokeLinecap="round" />
            {helixPts.length > 1 && (
              <polyline
                points={helixPts.join(' ')}
                fill="none"
                stroke={glow}
                strokeWidth={2.2}
                strokeLinecap="round"
                opacity={0.9}
              />
            )}

            {/* Victim EMP flare + radial sparks */}
            <circle cx={sx2} cy={sy2} r={10 + (p - chargeEnd) * 28} fill="none" stroke={primary} strokeWidth={3} opacity={Math.max(0, 1 - fadeT)} />
            <circle cx={sx2} cy={sy2} r={10} fill={core} opacity={0.85 * (1 - fadeT)} />
            {Array.from({ length: Math.min(8, rayCount) }).map((_, i) => {
              const rad = ((i * 360) / Math.min(8, rayCount) + p * 90) * (Math.PI / 180);
              const r1 = 9;
              const r2 = 18 + (p - chargeEnd) * 14;
              return (
                <line
                  key={`zap-ray-${i}`}
                  x1={sx2 + Math.cos(rad) * r1}
                  y1={sy2 + Math.sin(rad) * r1}
                  x2={sx2 + Math.cos(rad) * r2}
                  y2={sy2 + Math.sin(rad) * r2}
                  stroke={i % 2 === 0 ? core : secondary}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                />
              );
            })}
          </g>
        )}
      </g>
    );
  }

  // 3) AEGIS SHIELD RICOCHET — Motion ribbon + spinning 5-star shield + comic impact burst + bounce return
  if (delivery === 'shield_ricochet') {
    const out = p <= 0.52;
    const u = out ? p / 0.52 : (p - 0.52) / 0.48;
    const sx = out ? x1 + (x2 - x1) * u : x2 + (x1 - x2) * u;
    const sy = (out ? y1 + (y2 - y1) * u : y2 + (y1 - y2) * u) - Math.sin(u * Math.PI) * arcHeight;
    const prevU = Math.max(0, u - 0.22);
    const tx = out ? x1 + (x2 - x1) * prevU : x2 + (x1 - x2) * prevU;
    const ty = (out ? y1 + (y2 - y1) * prevU : y2 + (y1 - y2) * prevU) - Math.sin(prevU * Math.PI) * arcHeight;
    const hitT = p > 0.46 ? Math.min(1, (p - 0.46) / 0.44) : 0;

    return (
      <g className="pointer-events-none">
        {/* Sweeping cobalt motion speed ribbon */}
        <line
          x1={tx}
          y1={ty - 12}
          x2={sx}
          y2={sy - 12}
          stroke={glow}
          strokeWidth={11}
          strokeLinecap="round"
          opacity={0.45}
        />
        <line
          x1={tx}
          y1={ty - 12}
          x2={sx}
          y2={sy - 12}
          stroke={core}
          strokeWidth={3.5}
          strokeLinecap="round"
          opacity={0.85}
        />

        {/* Comic Kinetic Impact Shockwave at victim tile */}
        {hitT > 0 && (
          <g transform={`translate(${x2}, ${y2 - 10})`}>
            <circle
              cx={0}
              cy={0}
              r={10 + hitT * shockwaveRadius * 0.78}
              fill="none"
              stroke={primary}
              strokeWidth={3.5}
              opacity={Math.max(0, 1 - hitT)}
            />
            <circle
              cx={0}
              cy={0}
              r={6 + hitT * shockwaveRadius * 0.5}
              fill="none"
              stroke={core}
              strokeWidth={2.2}
              opacity={Math.max(0, 1 - hitT)}
            />
            <polygon
              points={makeStarPoints(0, 0, 6, 12 + hitT * 16, 6 + hitT * 7, hitT * 0.6)}
              fill={glow}
              opacity={Math.max(0, 0.78 * (1 - hitT))}
            />
          </g>
        )}

        {/* Spinning 5-Star Vanguard Alloy Shield */}
        <g transform={`translate(${sx}, ${sy - 12}) rotate(${p * 900})`}>
          <circle cx={0} cy={0} r={12.5} fill={secondary} stroke="#111827" strokeWidth={1.8} />
          <circle cx={0} cy={0} r={9.2} fill={core} />
          <circle cx={0} cy={0} r={6.3} fill={secondary} />
          <circle cx={0} cy={0} r={4.2} fill={primary} />
          <polygon points={makeStarPoints(0, 0, 5, 3.6, 1.5)} fill="#FFFFFF" />
        </g>
      </g>
    );
  }

  // Tier 2 Lightweight Built-in Fallback
  return (
    <g transform={`translate(${x2}, ${y2 - 10})`} className="pointer-events-none">
      <circle
        cx={0}
        cy={0}
        r={10 + p * 26}
        fill="none"
        stroke={primary}
        strokeWidth={3.5}
        opacity={Math.max(0, 1 - p)}
      />
      <circle
        cx={0}
        cy={0}
        r={6 + p * 18}
        fill={glow}
        opacity={Math.max(0, 0.65 - p * 0.65)}
      />
    </g>
  );
}
