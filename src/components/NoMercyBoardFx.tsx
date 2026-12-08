import React from 'react';
import { MAIN_TRACK } from '../game/ludoEngine';
import { NoMercyFxEvent, PlayerColor } from '../types';

const CELL = 40;

const YARD_CENTERS: Record<PlayerColor, [number, number]> = {
  red: [120, 120],
  green: [480, 120],
  yellow: [480, 480],
  blue: [120, 480],
};

function getTrackCenter(gIdx: number): [number, number] | null {
  const coord = MAIN_TRACK[gIdx];
  if (!coord) return null;
  return [(coord[1] + 0.5) * CELL, (coord[0] + 0.5) * CELL];
}

function buildStarburstPoints(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  spikes = 10
): string {
  const pts: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI * i) / spikes - Math.PI / 2;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

interface NoMercyBoardFxProps {
  fx: NoMercyFxEvent;
}

/**
 * Creative Cel-Shaded Cartoon / Retro Arcade Power VFX Layer
 * Thick ink outlines (#111827), crisp comic starbursts, space/retro motifs, and snappy auto-fade.
 */
export function NoMercyBoardFx({ fx }: NoMercyBoardFxProps) {
  if (!fx) return null;
  const trackIndices = Array.isArray(fx.trackIndices) ? fx.trackIndices : [];
  const anchorTrack = trackIndices[0] !== undefined ? getTrackCenter(trackIndices[0]) : null;
  const actorYard = YARD_CENTERS[fx.actorColor] || [300, 300];
  const targetYard = fx.targetColor ? YARD_CENTERS[fx.targetColor] || actorYard : actorYard;

  const calloutX = anchorTrack
    ? Math.max(76, Math.min(524, anchorTrack[0]))
    : fx.powerId === 'iron_shield' ||
        fx.powerId === 'dodge_evade' ||
        fx.powerId === 'cleanse_purge' ||
        fx.powerId === 'nitro_boost'
      ? Math.max(82, Math.min(518, actorYard[0]))
      : 300;
  const calloutY = anchorTrack
    ? Math.max(48, anchorTrack[1] - 32)
    : fx.powerId === 'iron_shield' ||
        fx.powerId === 'dodge_evade' ||
        fx.powerId === 'cleanse_purge' ||
        fx.powerId === 'nitro_boost'
      ? Math.max(54, actorYard[1] - 28)
      : 292;

  return (
    <g key={`nm-fx-${fx.id}`} className="pointer-events-none">
      {/* 1. SKY LIGHTNING & SUDDEN DEATH STORM — Cartoon Storm Cloud + Chunky Retro Bolt + Electric Starburst */}
      {(fx.powerId === 'lightning_strike' || fx.powerId === 'storm_strike') && (
        <g className="animate-nm-fx-flash">
          <rect
            x={4}
            y={4}
            width={592}
            height={592}
            rx={12}
            fill="rgba(250, 204, 21, 0.14)"
          />
          {trackIndices.map((gIdx, idx) => {
            const pt = getTrackCenter(gIdx);
            if (!pt) return null;
            const [tx, ty] = pt;
            const cloudY = Math.max(24, ty - 96);
            const boltTopY = cloudY + 10;
            const mid1Y = boltTopY + (ty - boltTopY) * 0.42;
            const mid2Y = boltTopY + (ty - boltTopY) * 0.68;
            return (
              <g key={`bolt-${idx}`}>
                {/* Outer Shockwave Ring */}
                <circle
                  cx={tx}
                  cy={ty}
                  r={30}
                  fill="rgba(254, 240, 138, 0.42)"
                  stroke="#F59E0B"
                  strokeWidth={3.5}
                  className="animate-nm-blast"
                />

                {/* Comic Electric Starburst on Impact Tile */}
                <g transform={`translate(${tx}, ${ty})`}>
                  <g className="animate-nm-pop-burst">
                    <polygon
                      points={buildStarburstPoints(0, 0, 28, 13, 9)}
                      fill="#FACC15"
                      stroke="#111827"
                      strokeWidth={3}
                      strokeLinejoin="round"
                    />
                    <polygon
                      points={buildStarburstPoints(0, 0, 16, 7, 8)}
                      fill="#FFFFFF"
                    />
                  </g>
                </g>

                {/* Chunky Cel-Shaded Retro Lightning Bolt Polygon */}
                <polygon
                  points={`${tx - 11},${boltTopY} ${tx + 11},${boltTopY} ${tx + 1},${mid1Y - 4} ${tx + 15},${mid1Y - 4} ${tx - 3},${ty + 2} ${tx + 3},${mid2Y} ${tx - 13},${mid2Y}`}
                  fill="#FACC15"
                  stroke="#111827"
                  strokeWidth={3.2}
                  strokeLinejoin="round"
                  className="animate-nm-bolt-drop"
                />
                <polygon
                  points={`${tx - 4},${boltTopY + 5} ${tx + 4},${boltTopY + 5} ${tx - 2},${mid1Y - 2} ${tx + 6},${mid1Y - 2} ${tx - 2},${ty - 8} ${tx},${mid2Y - 2} ${tx - 7},${mid2Y - 2}`}
                  fill="#FFFBEB"
                  className="animate-nm-bolt-drop"
                />

                {/* Cute Puffy Thunder Cloud at Bolt Origin */}
                <g transform={`translate(${tx}, ${cloudY})`} className="animate-nm-pop-burst">
                  <path
                    d="M-24,8 C-30,8 -34,2 -31,-4 C-29,-9 -22,-11 -17,-9 C-14,-17 -3,-20 5,-16 C12,-19 22,-15 24,-7 C30,-6 33,1 30,6 C28,9 24,10 19,10 L-20,10 C-22,10 -23,9 -24,8 Z"
                    fill="#334155"
                    stroke="#111827"
                    strokeWidth={3}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M-16,-2 C-12,-10 -1,-12 6,-9 C11,-11 17,-8 18,-3"
                    fill="none"
                    stroke="#94A3B8"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                </g>
              </g>
            );
          })}
        </g>
      )}

      {/* 2. ORBITAL STRIKE (SNIPER) — Space Rocket Dive + Crosshair Lock + Comic Starburst */}
      {fx.powerId === 'instant_kill' && anchorTrack && (() => {
        const [tx, ty] = anchorTrack;
        return (
          <g>
            {/* Orbital Targeting Laser Column */}
            <rect
              x={tx - 10}
              y={0}
              width={20}
              height={ty}
              fill="rgba(244, 63, 94, 0.28)"
              className="animate-nm-fx-flash"
            />
            <line
              x1={tx}
              y1={0}
              x2={tx}
              y2={ty}
              stroke="#FFFFFF"
              strokeWidth={4}
              strokeDasharray="10 6"
              className="animate-nm-fx-flash"
            />
            {/* Comic Explosion Starburst */}
            <g transform={`translate(${tx}, ${ty})`}>
              <circle
                cx={0}
                cy={0}
                r={36}
                fill="rgba(244, 63, 94, 0.3)"
                stroke="#FB7185"
                strokeWidth={3.5}
                className="animate-nm-blast"
              />
              <g className="animate-nm-pop-burst">
                <polygon
                  points={buildStarburstPoints(0, 0, 34, 15, 10)}
                  fill="#F43F5E"
                  stroke="#111827"
                  strokeWidth={3.2}
                  strokeLinejoin="round"
                />
                <polygon
                  points={buildStarburstPoints(0, 0, 20, 9, 10)}
                  fill="#FACC15"
                  stroke="#111827"
                  strokeWidth={2}
                />
              </g>
              {/* Space Rocket Icon Diving In */}
              <g transform="translate(0, -34) rotate(180)" className="animate-nm-bolt-drop">
                <path
                  d="M0,-20 C9,-11 11,1 9,12 L-9,12 C-11,1 -9,-11 0,-20 Z"
                  fill="#FFFFFF"
                  stroke="#111827"
                  strokeWidth={2.8}
                  strokeLinejoin="round"
                />
                <path d="M-7,-7 L7,-7 C5,-13 2,-17 0,-20 C-2,-17 -5,-13 -7,-7 Z" fill="#E11D48" />
                <polygon points="-9,5 -17,15 -8,14" fill="#E11D48" stroke="#111827" strokeWidth={2.4} strokeLinejoin="round" />
                <polygon points="9,5 17,15 8,14" fill="#E11D48" stroke="#111827" strokeWidth={2.4} strokeLinejoin="round" />
                <circle cx={0} cy={1} r={4.5} fill="#38BDF8" stroke="#111827" strokeWidth={2.2} />
              </g>
            </g>
          </g>
        );
      })()}

      {/* 3. CLUSTER GRENADE — Cartoon Lit Bomb + Multi-Tile Comic Explosion */}
      {fx.powerId === 'cluster_grenade' && anchorTrack && (() => {
        const [tx, ty] = anchorTrack;
        return (
          <g>
            {/* Secondary Mini-Blasts on Adjacent Affected Tiles */}
            {trackIndices.slice(1).map((gIdx, idx) => {
              const p = getTrackCenter(gIdx);
              if (!p) return null;
              return (
                <g key={`cblast-${idx}`} transform={`translate(${p[0]}, ${p[1]})`}>
                  <polygon
                    points={buildStarburstPoints(0, 0, 19, 9, 7)}
                    fill="#FB923C"
                    stroke="#111827"
                    strokeWidth={2.4}
                    strokeLinejoin="round"
                    className="animate-nm-pop-burst"
                  />
                  <circle cx={0} cy={0} r={6} fill="#FEF08A" />
                </g>
              );
            })}
            {/* Center Comic Bomb + Big Blast */}
            <g transform={`translate(${tx}, ${ty})`}>
              <circle
                cx={0}
                cy={0}
                r={58}
                fill="rgba(249, 115, 22, 0.22)"
                stroke="#F97316"
                strokeWidth={4}
                strokeDasharray="8 6"
                className="animate-nm-blast"
              />
              <g className="animate-nm-pop-burst">
                <polygon
                  points={buildStarburstPoints(0, 0, 38, 17, 9)}
                  fill="#F97316"
                  stroke="#111827"
                  strokeWidth={3.2}
                  strokeLinejoin="round"
                />
                <polygon
                  points={buildStarburstPoints(0, 0, 23, 10, 9)}
                  fill="#FACC15"
                  stroke="#111827"
                  strokeWidth={2}
                />
                {/* Cute Retro Bomb Core */}
                <circle cx={0} cy={4} r={12} fill="#1E293B" stroke="#111827" strokeWidth={2.8} />
                <ellipse cx={-4} cy={0} rx={3} ry={4.5} fill="#FFFFFF" opacity={0.85} transform="rotate(-24 -4 0)" />
                <rect x={-4} y={-10} width={8} height={5} rx={2} fill="#64748B" stroke="#111827" strokeWidth={2} />
                <path d="M2,-10 C5,-16 11,-17 14,-14" fill="none" stroke="#F59E0B" strokeWidth={2.8} strokeLinecap="round" />
                <polygon
                  points={buildStarburstPoints(15, -14, 7, 3, 6)}
                  fill="#FEF08A"
                  stroke="#E11D48"
                  strokeWidth={1.6}
                />
              </g>
            </g>
          </g>
        );
      })()}

      {/* 4. SHOCKWAVE -5 (KNOCKBACK) — Boomerang Arc + Kinetic Push Wave */}
      {fx.powerId === 'knockback_5' && anchorTrack && (() => {
        const [x1, y1] = anchorTrack;
        const p2 = trackIndices[1] !== undefined ? getTrackCenter(trackIndices[1]) : null;
        return (
          <g>
            {p2 && (
              <line
                x1={x1}
                y1={y1}
                x2={p2[0]}
                y2={p2[1]}
                stroke="#F59E0B"
                strokeWidth={7}
                strokeLinecap="round"
                strokeDasharray="10 8"
                className="animate-nm-fx-flash"
              />
            )}
            <g transform={`translate(${x1}, ${y1})`}>
              <circle
                cx={0}
                cy={0}
                r={32}
                fill="rgba(245, 158, 11, 0.25)"
                stroke="#F59E0B"
                strokeWidth={3.5}
                className="animate-nm-blast"
              />
              {/* Cel-shaded Boomerang */}
              <g className="animate-nm-spin-pop">
                <path
                  d="M-16,-12 C-2,-18 14,-10 16,12 C8,14 3,8 2,0 C0,-4 -6,-5 -14,-2 C-18,-4 -19,-9 -16,-12 Z"
                  fill="#F59E0B"
                  stroke="#111827"
                  strokeWidth={2.8}
                  strokeLinejoin="round"
                />
                <path d="M5,-3 L13,2" stroke="#E11D48" strokeWidth={3} strokeLinecap="round" />
              </g>
            </g>
          </g>
        );
      })()}

      {/* 5. IRON SHIELD — Faceted Cartoon Shield Emblem + Halo Ring */}
      {fx.powerId === 'iron_shield' && (() => {
        const [tx, ty] = actorYard;
        return (
          <g transform={`translate(${tx}, ${ty})`}>
            <circle
              cx={0}
              cy={0}
              r={46}
              fill="rgba(56, 189, 248, 0.24)"
              stroke="#0284C7"
              strokeWidth={4}
              className="animate-nm-blast"
            />
            <g className="animate-nm-pop-burst">
              <path
                d="M0,-28 L24,-18 L21,4 C19,17 10,25 0,30 C-10,25 -19,17 -21,4 L-24,-18 Z"
                fill="#38BDF8"
                stroke="#111827"
                strokeWidth={3.4}
                strokeLinejoin="round"
              />
              <path
                d="M0,-21 L16,-14 L14,3 C12,12 6,18 0,22 L0,-21 Z"
                fill="#0284C7"
              />
              <path
                d="M0,-12 L8,-4 L0,10 L-8,-4 Z"
                fill="#FACC15"
                stroke="#111827"
                strokeWidth={2.2}
                strokeLinejoin="round"
              />
            </g>
          </g>
        );
      })()}

      {/* 6. SHADOW DODGE — Retro Arcade Cute Ghost Phase */}
      {fx.powerId === 'dodge_evade' && (() => {
        const [tx, ty] = actorYard;
        return (
          <g transform={`translate(${tx}, ${ty})`}>
            <circle
              cx={0}
              cy={0}
              r={44}
              fill="rgba(45, 212, 191, 0.22)"
              stroke="#0D9488"
              strokeWidth={3.5}
              className="animate-nm-blast"
            />
            <g className="animate-nm-pop-burst">
              <path
                d="M-20,20 L-20,-4 C-20,-18 -11,-26 0,-26 C11,-26 20,-18 20,-4 L20,20 L13,13 L6,20 L0,13 L-6,20 L-13,13 Z"
                fill="#2DD4BF"
                stroke="#111827"
                strokeWidth={3.2}
                strokeLinejoin="round"
              />
              <ellipse cx={-7} cy={-6} rx={4.5} ry={6} fill="#FFFFFF" stroke="#111827" strokeWidth={2} />
              <ellipse cx={7} cy={-6} rx={4.5} ry={6} fill="#FFFFFF" stroke="#111827" strokeWidth={2} />
              <circle cx={-5.5} cy={-5.5} r={2.2} fill="#111827" />
              <circle cx={8.5} cy={-5.5} r={2.2} fill="#111827" />
            </g>
          </g>
        );
      })()}

      {/* 7. CRYO CLEANSE — Golden Sparkle Stars + Healing Aura */}
      {fx.powerId === 'cleanse_purge' && (() => {
        const [tx, ty] = actorYard;
        return (
          <g transform={`translate(${tx}, ${ty})`}>
            <circle
              cx={0}
              cy={0}
              r={48}
              fill="rgba(16, 185, 129, 0.24)"
              stroke="#10B981"
              strokeWidth={4}
              className="animate-nm-blast"
            />
            <g className="animate-nm-pop-burst">
              <polygon
                points={buildStarburstPoints(0, 0, 28, 11, 4)}
                fill="#FEF08A"
                stroke="#111827"
                strokeWidth={3}
                strokeLinejoin="round"
              />
              <polygon
                points={buildStarburstPoints(-24, -18, 12, 5, 4)}
                fill="#34D399"
                stroke="#111827"
                strokeWidth={2.2}
              />
              <polygon
                points={buildStarburstPoints(24, 16, 11, 4, 4)}
                fill="#38BDF8"
                stroke="#111827"
                strokeWidth={2.2}
              />
            </g>
          </g>
        );
      })()}

      {/* 8. BARRICADE WALL — Chunky 3D Retro Arcade Block Slam */}
      {fx.powerId === 'blocker_wall' && anchorTrack && (() => {
        const [tx, ty] = anchorTrack;
        return (
          <g transform={`translate(${tx}, ${ty})`}>
            <circle
              cx={0}
              cy={0}
              r={30}
              fill="rgba(148, 163, 184, 0.35)"
              stroke="#475569"
              strokeWidth={3}
              className="animate-nm-blast"
            />
            <g className="animate-nm-bolt-drop">
              <rect
                x={-17}
                y={-14}
                width={34}
                height={28}
                rx={6}
                fill="#14B8A6"
                stroke="#111827"
                strokeWidth={3}
              />
              <line x1={-17} y1={0} x2={17} y2={0} stroke="#111827" strokeWidth={2.4} />
              <line x1={0} y1={-14} x2={0} y2={0} stroke="#111827" strokeWidth={2.4} />
              <line x1={-8} y1={0} x2={-8} y2={14} stroke="#111827" strokeWidth={2.4} />
              <line x1={8} y1={0} x2={8} y2={14} stroke="#111827" strokeWidth={2.4} />
              <rect x={-13} y={-11} width={10} height={4} rx={2} fill="#CCFBF1" opacity={0.8} />
            </g>
          </g>
        );
      })()}

      {/* 9. CRYO FREEZE — Frosted Border + Faceted Hex Crystal Snowflakes */}
      {fx.powerId === 'freeze_all' && (
        <g className="animate-nm-fx-flash">
          <rect
            x={5}
            y={5}
            width={590}
            height={590}
            rx={14}
            fill="rgba(56, 189, 248, 0.14)"
            stroke="#38BDF8"
            strokeWidth={7}
          />
          {([
            [120, 120],
            [480, 120],
            [120, 480],
            [480, 480],
          ] as Array<[number, number]>).map(([cx, cy], idx) => (
            <g key={`ice-${idx}`} transform={`translate(${cx}, ${cy})`}>
              <g className="animate-nm-spin-pop">
                {/* Hexagon Crystal Badge */}
                <polygon
                  points="0,-24 21,-12 21,12 0,24 -21,12 -21,-12"
                  fill="#BAE6FD"
                  stroke="#111827"
                  strokeWidth={3}
                  strokeLinejoin="round"
                />
                <polygon
                  points="0,-17 15,-8 15,8 0,17 -15,8 -15,-8"
                  fill="#E0F2FE"
                />
                {/* Crisp Snowflake Arms */}
                <line x1={0} y1={-13} x2={0} y2={13} stroke="#0284C7" strokeWidth={3} strokeLinecap="round" />
                <line x1={-11} y1={-6.5} x2={11} y2={6.5} stroke="#0284C7" strokeWidth={3} strokeLinecap="round" />
                <line x1={-11} y1={6.5} x2={11} y2={-6.5} stroke="#0284C7" strokeWidth={3} strokeLinecap="round" />
                <circle cx={0} cy={0} r={3.5} fill="#FFFFFF" stroke="#0284C7" strokeWidth={1.8} />
              </g>
            </g>
          ))}
        </g>
      )}

      {/* 10. UNO REVERSE — Spinning Center Dual-Arrow Vortex */}
      {fx.powerId === 'reverse_turn' && (
        <g transform="translate(300, 300)">
          <circle
            cx={0}
            cy={0}
            r={58}
            fill="rgba(168, 85, 247, 0.22)"
            stroke="#9333EA"
            strokeWidth={4}
            className="animate-nm-blast"
          />
          <g className="animate-nm-spin-pop">
            <circle cx={0} cy={0} r={34} fill="#A855F7" stroke="#111827" strokeWidth={3.5} />
            <circle cx={0} cy={0} r={24} fill="#F3E8FF" stroke="#111827" strokeWidth={2.2} />
            <path
              d="M-12,-4 A13,13 0 0,1 11,-8"
              fill="none"
              stroke="#7E22CE"
              strokeWidth={4.5}
              strokeLinecap="round"
            />
            <polygon points="15,-12 13,-1 4,-7" fill="#7E22CE" />
            <path
              d="M12,4 A13,13 0 0,1 -11,8"
              fill="none"
              stroke="#E11D48"
              strokeWidth={4.5}
              strokeLinecap="round"
            />
            <polygon points="-15,12 -13,1 -4,7" fill="#E11D48" />
          </g>
        </g>
      )}

      {/* 11. QUANTUM SWAP — Cute Space UFO + Tractor Beams Connecting Swapped Pins */}
      {fx.powerId === 'pin_swap' &&
        trackIndices.length >= 2 &&
        (() => {
          const p1 = getTrackCenter(trackIndices[0]);
          const p2 = getTrackCenter(trackIndices[1]);
          if (!p1 || !p2) return null;
          const midX = (p1[0] + p2[0]) / 2;
          const midY = (p1[1] + p2[1]) / 2 - 26;
          return (
            <g>
              <path
                d={`M ${p1[0]},${p1[1]} Q ${midX},${midY - 30} ${p2[0]},${p2[1]}`}
                fill="none"
                stroke="#D946EF"
                strokeWidth={6}
                strokeDasharray="10 7"
                strokeLinecap="round"
                className="animate-nm-fx-flash"
              />
              {[p1, p2].map(([cx, cy], idx) => (
                <g key={`portal-${idx}`} transform={`translate(${cx}, ${cy})`}>
                  <circle
                    cx={0}
                    cy={0}
                    r={24}
                    fill="rgba(217, 70, 239, 0.28)"
                    stroke="#D946EF"
                    strokeWidth={3.5}
                    className="animate-nm-blast"
                  />
                  <polygon
                    points={buildStarburstPoints(0, 0, 14, 6, 4)}
                    fill="#FEF08A"
                    stroke="#111827"
                    strokeWidth={2}
                  />
                </g>
              ))}
              {/* Cute Cartoon UFO at Midpoint */}
              <g transform={`translate(${midX}, ${Math.max(42, midY)})`} className="animate-nm-pop-burst">
                <path
                  d="M-12,-4 C-12,-15 12,-15 12,-4 Z"
                  fill="#67E8F9"
                  stroke="#111827"
                  strokeWidth={2.8}
                />
                <ellipse
                  cx={0}
                  cy={0}
                  rx={24}
                  ry={9}
                  fill="#94A3B8"
                  stroke="#111827"
                  strokeWidth={3}
                />
                <circle cx={-12} cy={0} r={2.5} fill="#FACC15" />
                <circle cx={0} cy={2} r={2.5} fill="#FB7185" />
                <circle cx={12} cy={0} r={2.5} fill="#FACC15" />
              </g>
            </g>
          );
        })()}

      {/* 12. NITRO OVERDRIVE (+4) — Blazing Cartoon Fireball + Golden Speed Flame */}
      {fx.powerId === 'nitro_boost' && (() => {
        const [tx, ty] = actorYard;
        return (
          <g transform={`translate(${tx}, ${ty})`}>
            <circle
              cx={0}
              cy={0}
              r={46}
              fill="rgba(245, 158, 11, 0.25)"
              stroke="#F59E0B"
              strokeWidth={4}
              className="animate-nm-blast"
            />
            <g className="animate-nm-pop-burst">
              <path
                d="M0,-30 C14,-16 22,-4 19,12 C16,24 6,28 0,28 C-10,28 -20,20 -19,6 C-18,-4 -12,-12 -6,-16 C-8,-8 -4,-4 -2,-6 C-3,-16 -1,-24 0,-30 Z"
                fill="#F97316"
                stroke="#111827"
                strokeWidth={3.2}
                strokeLinejoin="round"
              />
              <path
                d="M0,-12 C8,-3 11,6 9,15 C7,21 3,23 0,23 C-6,23 -10,18 -9,10 C-9,3 -4,-4 0,-12 Z"
                fill="#FACC15"
              />
              <circle cx={-4} cy={10} r={2.2} fill="#111827" />
              <circle cx={4} cy={10} r={2.2} fill="#111827" />
            </g>
          </g>
        );
      })()}

      {/* 13. DEFENSE BLOCK (SHIELDED / DODGED) & MYSTERY CRATE PICKUP */}
      {fx.powerId === 'defense_block' && (anchorTrack || targetYard) && (() => {
        const [tx, ty] = anchorTrack || targetYard;
        const isDodge = fx.outcomeTag?.includes('DODGE');
        return (
          <g transform={`translate(${tx}, ${ty})`}>
            <circle
              cx={0}
              cy={0}
              r={32}
              fill={isDodge ? 'rgba(45,212,191,0.32)' : 'rgba(56,189,248,0.34)'}
              stroke={isDodge ? '#0D9488' : '#0284C7'}
              strokeWidth={3.5}
              className="animate-nm-blast"
            />
            <g className="animate-nm-pop-burst">
              <polygon
                points={buildStarburstPoints(0, 0, 22, 10, 8)}
                fill={isDodge ? '#5EEAD4' : '#7DD3FC'}
                stroke="#111827"
                strokeWidth={2.6}
              />
            </g>
          </g>
        );
      })()}

      {fx.powerId === 'mystery_pickup' && anchorTrack && (() => {
        const [tx, ty] = anchorTrack;
        return (
          <g transform={`translate(${tx}, ${ty})`}>
            <circle
              cx={0}
              cy={0}
              r={28}
              fill="rgba(250, 204, 21, 0.34)"
              stroke="#D97706"
              strokeWidth={3}
              className="animate-nm-blast"
            />
            <g className="animate-nm-pop-burst">
              <polygon
                points={buildStarburstPoints(0, 0, 20, 9, 5)}
                fill="#FACC15"
                stroke="#111827"
                strokeWidth={2.6}
                strokeLinejoin="round"
              />
              <circle cx={-3.5} cy={-1} r={1.8} fill="#111827" />
              <circle cx={3.5} cy={-1} r={1.8} fill="#111827" />
            </g>
          </g>
        );
      })()}

      {/* 14. CHASE LEADER CROWNED */}
      {fx.powerId === 'leader_crown' && (
        <g transform="translate(300, 300)">
          <circle
            cx={0}
            cy={0}
            r={64}
            fill="rgba(250, 204, 21, 0.25)"
            stroke="#EAB308"
            strokeWidth={4}
            className="animate-nm-blast"
          />
          <g className="animate-nm-pop-burst">
            <polygon
              points="-28,16 -24,-14 -8,0 0,-22 8,0 24,-14 28,16"
              fill="#FACC15"
              stroke="#111827"
              strokeWidth={3.4}
              strokeLinejoin="round"
            />
            <rect x={-28} y={14} width={56} height={9} rx={4} fill="#F59E0B" stroke="#111827" strokeWidth={3} />
          </g>
        </g>
      )}

      {/* COMIC-BOOK CALLOUT TAG (Tilted Cel-Shaded Sticker Pill) */}
      {fx.outcomeTag && (
        <g transform={`translate(${calloutX}, ${calloutY})`} className="animate-nm-float-tag">
          <g transform="rotate(-3)">
            <rect
              x={-60}
              y={-14}
              width={120}
              height={28}
              rx={14}
              fill="#111827"
              transform="translate(2.5, 3)"
              opacity={0.85}
            />
            <rect
              x={-60}
              y={-14}
              width={120}
              height={28}
              rx={14}
              fill="#FEF08A"
              stroke="#111827"
              strokeWidth={2.8}
            />
            <text
              x={0}
              y={4.5}
              textAnchor="middle"
              fill="#111827"
              fontSize="12"
              fontWeight="900"
              fontFamily="Outfit, system-ui, sans-serif"
            >
              {fx.outcomeTag}
            </text>
          </g>
        </g>
      )}
    </g>
  );
}
