import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getBoardThemeById, PLAYER_COLOR_META } from '../data/catalog';
import {
  ALL_COLORS,
  areTeammates,
  getGlobalTrackIndex,
  getTokenBoardCoord,
  HOME_COLUMNS,
  MAIN_TRACK,
  SAFE_TRACK_INDICES,
  STAR_ONLY_INDICES,
  START_TRACK_INDEX,
  YARD_SLOTS,
} from '../game/ludoEngine';
import { tabletopAudio } from '../game/sound';
import { FEATURE_FLAGS } from '../config/featureFlags';
import { resolveFxWithFallback } from '../services/fxPackService';
import { PlayerColor, NoMercyFxEvent, NoMercyRoomState, TokenPositions } from '../types';
import { HeroFxCanvasHandle, HeroFxCanvasOverlay } from './HeroFxCanvasOverlay';
import { CaptureFinisherLayer, MoveFxTrailLayer } from './HeroFxSvgOverlays';
import { ActivePowerTargeting } from './NoMercyPowerHud';
import { getNoMercyFxDurationMs, NoMercyBoardFx } from './NoMercyBoardFx';
import { PinSkinEmblem } from './PinSkinEmblem';

export interface SeatCosmeticConfig {
  pinSkin?: string;
  moveFxId?: string;
  captureFxId?: string;
}

interface LudoBoardProps {
  tokens: TokenPositions;
  activeColors: PlayerColor[];
  currentTurnColor: PlayerColor;
  myColor?: PlayerColor | null;
  playerNames?: Partial<Record<PlayerColor, string>>;
  movableTokenIndices: number[];
  canInteract: boolean;
  boardThemeId: string;
  diceValue?: number;
  isRollingDice?: boolean;
  seatCosmetics?: Partial<Record<PlayerColor, SeatCosmeticConfig>>;
  onSelectToken: (tokenIndex: number) => void;
  onAnimatingChange?: (animating: boolean) => void;
  noMercyState?: NoMercyRoomState;
  activeTargeting?: ActivePowerTargeting | null;
  onNoMercyPinSelect?: (color: PlayerColor, tokenIndex: number) => void;
  onNoMercyTrackSelect?: (trackIdx: number) => void;
  teamMode?: boolean;
  partnerAssistInfo?: { assistedColor: PlayerColor; helperName: string } | null;
}

interface RenderedToken {
  color: PlayerColor;
  tokenIndex: number;
  step: number;
  row: number;
  col: number;
  isRetreating: boolean;
  isAnimating: boolean;
  isMovable: boolean;
}

interface AnimSession {
  frozenCoords: Record<string, [number, number]>;
  animatingKeys: Set<string>;
  retreatingKeys: Set<string>;
}

interface TokenDomHandle {
  root: SVGGElement | null;
  lift: SVGGElement | null;
  shadow: SVGEllipseElement | null;
  baseRing: SVGEllipseElement | null;
}

interface TrailState {
  color: PlayerColor;
  points: [number, number][];
}

interface BurstState {
  id: number;
  row: number;
  col: number;
  color: PlayerColor;
  kind?: 'capture' | 'home' | 'ripple';
  accentColor?: string;
}

interface MoveFxTrailState {
  style: 'flame' | 'portal' | 'bolt' | 'energy' | 'warp';
  primary: string;
  secondary: string;
  glow: string;
  core: string;
  points: [number, number][];
  progress: number;
  afterburnerScale: number;
  smokePuffs: boolean;
  smokeColor: string;
  particleCount: number;
}

interface CaptureFinisherState {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  progress: number;
  delivery: 'projectile' | 'beam' | 'shield_ricochet' | 'fallback_burst';
  arcHeight: number;
  showReticle: boolean;
  primary: string;
  secondary: string;
  glow: string;
  core: string;
  rayCount: number;
  shockwaveRadius: number;
  smokePlume: boolean;
  shrapnelCount: number;
}

interface TransientSvgFxHandle {
  setRetreatTrail: (trail: TrailState | null) => void;
  setStepRipple: (ripple: BurstState | null) => void;
  setCaptureBurst: (burst: BurstState | null) => void;
  setMoveFxTrail: (fx: MoveFxTrailState | null) => void;
  setCaptureFinisher: (fx: CaptureFinisherState | null) => void;
  clearAll: () => void;
}

const CELL = 40;

function cloneTokens(t: TokenPositions): TokenPositions {
  return {
    red: [...t.red],
    green: [...t.green],
    yellow: [...t.yellow],
    blue: [...t.blue],
  };
}

function tokenKey(color: PlayerColor, idx: number) {
  return `${color}-${idx}`;
}

/** Directional entry arrows pointing into each player's 5-tile home column */
const HOME_ENTRY_ARROWS: {
  row: number;
  col: number;
  color: PlayerColor;
  rotation: number;
}[] = [
  { row: 7, col: 0, color: 'red', rotation: 0 },
  { row: 0, col: 7, color: 'green', rotation: 90 },
  { row: 7, col: 14, color: 'yellow', rotation: 180 },
  { row: 14, col: 7, color: 'blue', rotation: 270 },
];

const HOME_ENTRY_ARROW_MAP = new Map<string, { color: PlayerColor; rotation: number }>(
  HOME_ENTRY_ARROWS.map((a) => [`${a.row},${a.col}`, { color: a.color, rotation: a.rotation }])
);

/** Precomputed static 15x15 track coordinates (computed once at module load) */
const TRACK_CELL_SPECS = (() => {
  const trackMap = new Map<string, { trackIdx: number; startColor?: PlayerColor; isStar: boolean }>();
  MAIN_TRACK.forEach(([r, c], idx) => {
    let startColor: PlayerColor | undefined;
    for (const color of ALL_COLORS) {
      if (START_TRACK_INDEX[color] === idx) startColor = color;
    }
    trackMap.set(`${r},${c}`, {
      trackIdx: idx,
      startColor,
      isStar: STAR_ONLY_INDICES.has(idx),
    });
  });

  const homeColMap = new Map<string, PlayerColor>();
  for (const color of ALL_COLORS) {
    HOME_COLUMNS[color].forEach(([r, c]) => {
      homeColMap.set(`${r},${c}`, color);
    });
  }

  const cells: Array<{
    key: string;
    row: number;
    col: number;
    cx: number;
    cy: number;
    startColor?: PlayerColor;
    homeColor?: PlayerColor;
    isStar: boolean;
    entryArrow?: { color: PlayerColor; rotation: number };
  }> = [];

  for (let row = 0; row < 15; row++) {
    for (let col = 0; col < 15; col++) {
      const inTop = row < 6;
      const inBottom = row > 8;
      const inLeft = col < 6;
      const inRight = col > 8;
      if ((inTop || inBottom) && (inLeft || inRight)) continue;
      if (row >= 6 && row <= 8 && col >= 6 && col <= 8) continue;

      const key = `${row},${col}`;
      const trackInfo = trackMap.get(key);
      cells.push({
        key,
        row,
        col,
        cx: col * CELL,
        cy: row * CELL,
        startColor: trackInfo?.startColor,
        homeColor: homeColMap.get(key),
        isStar: Boolean(trackInfo?.isStar),
        entryArrow: HOME_ENTRY_ARROW_MAP.get(key),
      });
    }
  }
  return cells;
})();

/**
 * Memoized static 15x15 track grid & center crown sanctuary.
 * Only re-renders when boardThemeId changes — never during turns or 60fps pawn hops!
 */
const StaticBoardTrack = React.memo(function StaticBoardTrack({
  boardThemeId,
}: {
  boardThemeId: string;
}) {
  const theme = getBoardThemeById(boardThemeId);

  return (
    <>
      <rect x={0} y={0} width={600} height={600} fill={theme.tileBg} />

      {TRACK_CELL_SPECS.map((cell) => {
        let fill = theme.tileBg;
        if (cell.homeColor) {
          fill = PLAYER_COLOR_META[cell.homeColor].fill;
        } else if (cell.startColor) {
          fill = PLAYER_COLOR_META[cell.startColor].fill;
        } else if (cell.isStar) {
          fill = theme.safeBg;
        }
        const { cx, cy } = cell;

        return (
          <g key={cell.key}>
            <rect
              x={cx}
              y={cy}
              width={CELL}
              height={CELL}
              fill={fill}
              stroke={theme.tileBorder}
              strokeWidth={1.35}
            />

            {cell.startColor && (
              <g>
                <circle
                  cx={cx + 20}
                  cy={cy + 20}
                  r={13.5}
                  fill="rgba(255,255,255,0.22)"
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth={1.5}
                />
                <path
                  d={`M ${cx + 20} ${cy + 9.5} L ${cx + 23.1} ${cy + 16.4} L ${cx + 30.6} ${cy + 17.2} L ${cx + 24.9} ${cy + 22.1} L ${cx + 26.6} ${cy + 29.6} L ${cx + 20} ${cy + 25.6} L ${cx + 13.4} ${cy + 29.6} L ${cx + 15.1} ${cy + 22.1} L ${cx + 9.4} ${cy + 17.2} L ${cx + 16.9} ${cy + 16.4} Z`}
                  fill="#FFFFFF"
                />
              </g>
            )}

            {cell.isStar && (
              <path
                d={`M ${cx + 20} ${cy + 8.5} L ${cx + 23.4} ${cy + 16} L ${cx + 31.6} ${cy + 16.9} L ${cx + 25.4} ${cy + 22.4} L ${cx + 27.2} ${cy + 30.5} L ${cx + 20} ${cy + 26.2} L ${cx + 12.8} ${cy + 30.5} L ${cx + 14.6} ${cy + 22.4} L ${cx + 8.4} ${cy + 16.9} L ${cx + 16.6} ${cy + 16} Z`}
                fill={theme.starFill}
                stroke={theme.starStroke}
                strokeWidth={1.4}
                strokeLinejoin="round"
              />
            )}

            {cell.entryArrow && (
              <g transform={`translate(${cx + 20}, ${cy + 20}) rotate(${cell.entryArrow.rotation})`}>
                <path
                  d="M -10 -3.5 L 1 -3.5 L 1 -8.5 L 11 0 L 1 8.5 L 1 3.5 L -10 3.5 Z"
                  fill={PLAYER_COLOR_META[cell.entryArrow.color].fill}
                  stroke={PLAYER_COLOR_META[cell.entryArrow.color].dark}
                  strokeWidth={0.9}
                  strokeLinejoin="round"
                />
              </g>
            )}
          </g>
        );
      })}

      {/* Center Home Finish Sanctuary */}
      <g>
        <polygon
          points="240,240 240,360 300,300"
          fill={PLAYER_COLOR_META.red.fill}
          stroke="#1E293B"
          strokeWidth={1.6}
        />
        <polygon
          points="240,240 360,240 300,300"
          fill={PLAYER_COLOR_META.green.fill}
          stroke="#1E293B"
          strokeWidth={1.6}
        />
        <polygon
          points="360,240 360,360 300,300"
          fill={PLAYER_COLOR_META.yellow.fill}
          stroke="#1E293B"
          strokeWidth={1.6}
        />
        <polygon
          points="240,360 360,360 300,300"
          fill={PLAYER_COLOR_META.blue.fill}
          stroke="#1E293B"
          strokeWidth={1.6}
        />
        <rect
          x={240}
          y={240}
          width={120}
          height={120}
          fill="none"
          stroke="#FFE047"
          strokeWidth={2.4}
        />
        <circle
          cx={300}
          cy={300}
          r={21}
          fill="url(#center-crown-bg)"
          stroke="#FFE047"
          strokeWidth={3}
        />
        <path
          d="M 289.5 306 L 291.8 293.5 L 297.2 299 L 300 291.5 L 302.8 299 L 308.2 293.5 L 310.5 306 Z"
          fill="#FFE047"
          stroke="#9A5B00"
          strokeWidth={1}
          strokeLinejoin="round"
        />
        <rect x={289.5} y={307} width={21} height={2.6} rx={1.3} fill="#FFCA28" />
      </g>
    </>
  );
});

const YARD_ORIGINS: Array<{ color: PlayerColor; originRow: number; originCol: number }> = [
  { color: 'red', originRow: 0, originCol: 0 },
  { color: 'green', originRow: 0, originCol: 9 },
  { color: 'yellow', originRow: 9, originCol: 9 },
  { color: 'blue', originRow: 9, originCol: 0 },
];

/**
 * Memoized 4 corner yards — skips re-render completely during pawn hops & hover previews.
 */
const BoardYardsLayer = React.memo(function BoardYardsLayer({
  boardThemeId,
  activeColors,
  currentTurnColor,
  myColor,
  playerNames,
  noMercyState,
  teamMode = false,
  partnerAssistInfo = null,
  liveDiceValue = 0,
  isRollingDice = false,
}: {
  boardThemeId: string;
  activeColors: PlayerColor[];
  currentTurnColor: PlayerColor;
  myColor: PlayerColor | null;
  playerNames?: Partial<Record<PlayerColor, string>>;
  noMercyState?: NoMercyRoomState;
  teamMode?: boolean;
  partnerAssistInfo?: { assistedColor: PlayerColor; helperName: string } | null;
  liveDiceValue?: number;
  isRollingDice?: boolean;
}) {
  const theme = getBoardThemeById(boardThemeId);
  const isReversedDir = Boolean(noMercyState?.turnDirection === -1);

  return (
    <>
      {YARD_ORIGINS.map(({ color, originRow, originCol }) => {
        const meta = PLAYER_COLOR_META[color];
        const isActiveTurn = currentTurnColor === color;
        const isPresent = activeColors.includes(color);
        const isEliminated = Boolean(noMercyState?.eliminated?.[color]);
        const isFrozen = Boolean((noMercyState?.frozenTurns?.[color] || 0) > 0);
        const isCrownedLeader = Boolean(
          noMercyState?.variant === 'chase_leader' &&
            noMercyState.leaderPhaseActive &&
            noMercyState.leaderColor === color
        );
        const isMyYard = myColor === color;
        const isAllyLeader = Boolean(
          isCrownedLeader && !isMyYard && myColor && areTeammates(myColor, color, teamMode)
        );
        const isAssistedYard = Boolean(partnerAssistInfo?.assistedColor === color);
        const assistShortName = (partnerAssistInfo?.helperName || 'Ally')
          .replace(/\s*\(Bot\)\s*/gi, '')
          .trim()
          .split(/\s+/)[0]
          .slice(0, 8);
        const x = originCol * CELL;
        const y = originRow * CELL;
        const size = 6 * CELL;
        const yardName = playerNames?.[color];

        return (
          <g key={`yard-${color}`} opacity={!isPresent ? 0.45 : isEliminated ? 0.32 : 1}>
            <rect
              x={x}
              y={y}
              width={size}
              height={size}
              fill={`url(#yard-grad-${color})`}
              stroke={isCrownedLeader ? '#FACC15' : isFrozen ? '#38BDF8' : theme.yardStroke}
              strokeWidth={isCrownedLeader || isFrozen ? 3 : 1.8}
            />

            {theme.patternStyle === 'palace' && (
              <rect
                x={x + 10}
                y={y + 10}
                width={size - 20}
                height={size - 20}
                rx={14}
                fill="none"
                stroke="#FDE68A"
                strokeOpacity={0.55}
                strokeWidth={2}
                strokeDasharray="6 4"
              />
            )}
            {theme.patternStyle === 'midnight' && (
              <rect
                x={x + 8}
                y={y + 8}
                width={size - 16}
                height={size - 16}
                rx={14}
                fill="none"
                stroke="#38BDF8"
                strokeOpacity={0.5}
                strokeWidth={2}
              />
            )}
            {theme.patternStyle === 'crystal' && (
              <g opacity={0.4} stroke="#FFFFFF" strokeWidth={1.5} fill="none">
                <polygon
                  points={`${x + 16},${y + 8} ${x + 24},${y + 16} ${x + 16},${y + 24} ${x + 8},${y + 16}`}
                />
                <polygon
                  points={`${x + size - 16},${y + 8} ${x + size - 8},${y + 16} ${x + size - 16},${y + 24} ${x + size - 24},${y + 16}`}
                />
              </g>
            )}

            {isActiveTurn && (
              <g className="animate-yard-pulse">
                <rect
                  x={x + 5}
                  y={y + 5}
                  width={size - 10}
                  height={size - 10}
                  rx={14}
                  fill="none"
                  stroke="#FFE44D"
                  strokeWidth={6}
                />
                <rect
                  x={x + 11}
                  y={y + 11}
                  width={size - 22}
                  height={size - 22}
                  rx={10}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeOpacity={0.9}
                  strokeWidth={2}
                />
              </g>
            )}

            {isPresent && yardName && (
              <text
                x={x + size / 2}
                y={y + 21}
                textAnchor="middle"
                fill={color === 'yellow' ? '#2B1600' : '#FFFFFF'}
                fontSize="12.5"
                fontWeight="800"
                fontFamily="Outfit, system-ui, sans-serif"
                style={{ letterSpacing: '0.02em' }}
              >
                {yardName.length > 13 ? `${yardName.slice(0, 12)}…` : yardName}
              </text>
            )}

            <rect
              x={x + 28}
              y={y + 30}
              width={size - 56}
              height={size - 58}
              rx={18}
              fill={theme.yardInnerBg}
              stroke={isCrownedLeader ? '#F59E0B' : meta.dark}
              strokeOpacity={isCrownedLeader ? 0.95 : 0.5}
              strokeWidth={isCrownedLeader ? 2.8 : 2.2}
            />

            {/* Diegetic Chase Leader HUNT / DEFEND badge inside the leader's home yard */}
            {isCrownedLeader && !isEliminated && (
              <g transform={`translate(${x + size / 2}, ${y + 43})`}>
                <rect
                  x={-51}
                  y={-12}
                  width={102}
                  height={24}
                  rx={12}
                  fill="none"
                  stroke={isMyYard ? '#FACC15' : isAllyLeader ? '#34D399' : '#FB7185'}
                  strokeWidth={2}
                  opacity={0.75}
                  className="animate-yard-pulse"
                />
                <rect
                  x={-48}
                  y={-9.5}
                  width={96}
                  height={19}
                  rx={9.5}
                  fill={isMyYard ? '#FEF08A' : isAllyLeader ? '#D1FAE5' : '#E11D48'}
                  stroke={isMyYard ? '#92400E' : isAllyLeader ? '#047857' : '#111827'}
                  strokeWidth={1.6}
                />
                <text
                  x={0}
                  y={3.8}
                  textAnchor="middle"
                  fill={isMyYard ? '#78350F' : isAllyLeader ? '#065F46' : '#FFFFFF'}
                  fontSize="10"
                  fontWeight="900"
                  fontFamily="Outfit, system-ui, sans-serif"
                  style={{ letterSpacing: '0.03em' }}
                >
                  {isMyYard ? '👑 DEFEND' : isAllyLeader ? '👑 ALLY' : '🎯 HUNT'}
                </text>
              </g>
            )}

            {/* Twinkling Golden Corner Sparkles when this Home Yard is Active */}
            {isActiveTurn && !isEliminated && (
              <g className="pointer-events-none">
                <path
                  d={`M ${x + 19} ${y + 12} L ${x + 21} ${y + 17} L ${x + 26} ${y + 19} L ${x + 21} ${y + 21} L ${x + 19} ${y + 26} L ${x + 17} ${y + 21} L ${x + 12} ${y + 19} L ${x + 17} ${y + 17} Z`}
                  fill="#FEF08A"
                  stroke="#92400E"
                  strokeWidth={0.7}
                  className="animate-sparkle"
                />
                <path
                  d={`M ${x + size - 19} ${y + 12} L ${x + size - 17} ${y + 17} L ${x + size - 12} ${y + 19} L ${x + size - 17} ${y + 21} L ${x + size - 19} ${y + 26} L ${x + size - 21} ${y + 21} L ${x + size - 26} ${y + 19} L ${x + size - 21} ${y + 17} Z`}
                  fill="#FEF08A"
                  stroke="#92400E"
                  strokeWidth={0.7}
                  className="animate-sparkle"
                  style={{ animationDelay: '0.65s' }}
                />
              </g>
            )}

            {(isActiveTurn || isAssistedYard) && !isEliminated && (() => {
              const showYardRoll = isActiveTurn && (isRollingDice || (liveDiceValue >= 1 && liveDiceValue <= 6));
              const isSixRoll = !isRollingDice && liveDiceValue === 6;
              const pillWidth = isAssistedYard ? 124 : showYardRoll ? 108 : 92;
              const pillFill = isAssistedYard
                ? '#10B981'
                : isRollingDice
                  ? '#1D4ED8'
                  : isSixRoll
                    ? '#FACC15'
                    : showYardRoll
                      ? '#111827'
                      : '#FFE033';
              const pillStroke = isAssistedYard
                ? '#064E3B'
                : isRollingDice
                  ? '#111827'
                  : isSixRoll
                    ? '#B91C1C'
                    : showYardRoll
                      ? '#FACC15'
                      : '#7A4900';
              const pillTextColor = isAssistedYard
                ? '#FFFFFF'
                : isRollingDice
                  ? '#FFFFFF'
                  : isSixRoll
                    ? '#111827'
                    : showYardRoll
                      ? '#FEF08A'
                      : '#2B1600';
              const pillText = isAssistedYard
                ? `🤝 ${assistShortName.toUpperCase()} ASSIST`
                : isRollingDice
                  ? '🎲 ROLLING...'
                  : showYardRoll
                    ? isSixRoll
                      ? '★ ROLLED 6! ★'
                      : `🎲 ROLLED ${liveDiceValue}`
                    : isMyYard
                      ? '★ YOUR TURN'
                      : '● PLAYING';
              return (
                <g transform={`translate(${x + size / 2}, ${y + size - 14})`}>
                  <rect
                    x={-pillWidth / 2}
                    y={-9.5}
                    width={pillWidth}
                    height={19}
                    rx={9.5}
                    fill={pillFill}
                    stroke={pillStroke}
                    strokeWidth={1.6}
                  />
                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fill={pillTextColor}
                    fontSize="10"
                    fontWeight="900"
                    fontFamily="Outfit, system-ui, sans-serif"
                    style={{ letterSpacing: '0.02em' }}
                  >
                    {pillText}
                  </text>
                </g>
              );
            })()}

            {YARD_SLOTS[color].map(([r, c], idx) => {
              const cx = (c + 0.5) * CELL;
              const cy = (r + 0.5) * CELL;
              return (
                <g key={`cradle-${color}-${idx}`}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={20}
                    fill={meta.fill}
                    stroke={meta.dark}
                    strokeWidth={2}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={14}
                    fill="none"
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth={1.6}
                  />
                </g>
              );
            })}

            {isEliminated && (
              <g transform={`translate(${x + size / 2}, ${y + size / 2})`}>
                <rect
                  x={-48}
                  y={-15}
                  width={96}
                  height={30}
                  rx={10}
                  fill="rgba(15,23,42,0.9)"
                  stroke="#F43F5E"
                  strokeWidth={2.2}
                />
                <text
                  x={0}
                  y={5}
                  textAnchor="middle"
                  fill="#FDA4AF"
                  fontSize="12.5"
                  fontWeight="900"
                  fontFamily="Outfit, system-ui, sans-serif"
                >
                  KO · OUT
                </text>
              </g>
            )}
          </g>
        );
      })}
      {/* Subtle Counter-Clockwise Ring around Center Crown when Turn Order is Reversed */}
      {isReversedDir && (
        <g className="pointer-events-none" opacity={0.92}>
          <circle
            cx={300}
            cy={300}
            r={27.5}
            fill="none"
            stroke="#A855F7"
            strokeWidth={2.5}
            strokeDasharray="10 6"
          />
          <polygon points="300,268 307,274 299,278" fill="#C084FC" stroke="#581C87" strokeWidth={0.8} />
          <polygon points="300,332 293,326 301,322" fill="#C084FC" stroke="#581C87" strokeWidth={0.8} />
        </g>
      )}
    </>
  );
});

/**
 * Isolated transient FX SVG sub-tree driven via imperative ref so ripples, retreat trails,
 * Hero Move FX, and Capture Finishers NEVER force LudoBoard or the 16 pawns to re-render!
 */
const TransientSvgFxLayer = React.memo(
  forwardRef<TransientSvgFxHandle>(function TransientSvgFxLayer(_props, ref) {
    const [retreatTrail, setRetreatTrail] = useState<TrailState | null>(null);
    const [stepRipple, setStepRipple] = useState<BurstState | null>(null);
    const [captureBurst, setCaptureBurst] = useState<BurstState | null>(null);
    const [moveFxTrail, setMoveFxTrail] = useState<MoveFxTrailState | null>(null);
    const [captureFinisher, setCaptureFinisher] = useState<CaptureFinisherState | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        setRetreatTrail,
        setStepRipple,
        setCaptureBurst,
        setMoveFxTrail,
        setCaptureFinisher,
        clearAll() {
          setRetreatTrail(null);
          setStepRipple(null);
          setCaptureBurst(null);
          setMoveFxTrail(null);
          setCaptureFinisher(null);
        },
      }),
      []
    );

    return (
      <>
        {retreatTrail && retreatTrail.points.length > 1 && (
          <g className="pointer-events-none">
            <polyline
              points={retreatTrail.points
                .map(([r, c]) => `${(c + 0.5) * CELL},${(r + 0.5) * CELL}`)
                .join(' ')}
              fill="none"
              stroke={PLAYER_COLOR_META[retreatTrail.color].fill}
              strokeWidth={7}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="6 8"
              opacity={0.85}
            />
            {retreatTrail.points.map(([r, c], idx) => {
              const alpha = ((idx + 1) / retreatTrail.points.length) * 0.9;
              return (
                <circle
                  key={`trail-dot-${idx}`}
                  cx={(c + 0.5) * CELL}
                  cy={(r + 0.5) * CELL}
                  r={3.5 + (idx / retreatTrail.points.length) * 3.5}
                  fill={PLAYER_COLOR_META[retreatTrail.color].ring}
                  opacity={alpha}
                />
              );
            })}
          </g>
        )}

        {moveFxTrail && moveFxTrail.points.length >= 2 && (
          <MoveFxTrailLayer
            style={moveFxTrail.style}
            pointsPx={moveFxTrail.points.map(([r, c]) => [(c + 0.5) * CELL, (r + 0.5) * CELL])}
            progress={moveFxTrail.progress}
            primary={moveFxTrail.primary}
            secondary={moveFxTrail.secondary}
            glow={moveFxTrail.glow}
            core={moveFxTrail.core}
            afterburnerScale={moveFxTrail.afterburnerScale}
            smokePuffs={moveFxTrail.smokePuffs}
            smokeColor={moveFxTrail.smokeColor}
            particleCount={moveFxTrail.particleCount}
          />
        )}

        {stepRipple && (
          <g
            key={`ripple-${stepRipple.id}`}
            transform={`translate(${(stepRipple.col + 0.5) * CELL}, ${(stepRipple.row + 0.5) * CELL})`}
            className="pointer-events-none"
          >
            <circle
              cx={0}
              cy={0}
              r={14}
              fill="none"
              stroke={stepRipple.accentColor || PLAYER_COLOR_META[stepRipple.color].fill}
              strokeWidth={3.5}
              className="animate-tile-ripple"
            />
          </g>
        )}

        {captureFinisher && (
          <CaptureFinisherLayer
            fromPx={[
              (captureFinisher.fromCol + 0.5) * CELL,
              (captureFinisher.fromRow + 0.5) * CELL,
            ]}
            toPx={[(captureFinisher.toCol + 0.5) * CELL, (captureFinisher.toRow + 0.5) * CELL]}
            progress={captureFinisher.progress}
            delivery={captureFinisher.delivery}
            arcHeight={captureFinisher.arcHeight}
            showReticle={captureFinisher.showReticle}
            primary={captureFinisher.primary}
            secondary={captureFinisher.secondary}
            glow={captureFinisher.glow}
            core={captureFinisher.core}
            rayCount={captureFinisher.rayCount}
            shockwaveRadius={captureFinisher.shockwaveRadius}
            smokePlume={captureFinisher.smokePlume}
            shrapnelCount={captureFinisher.shrapnelCount}
          />
        )}

        {captureBurst && (
          <g
            key={`burst-${captureBurst.id}`}
            transform={`translate(${(captureBurst.col + 0.5) * CELL}, ${(captureBurst.row + 0.5) * CELL})`}
            className="pointer-events-none"
          >
            <g className="animate-capture-burst">
              <circle
                cx={0}
                cy={0}
                r={18}
                fill={
                  captureBurst.kind === 'home'
                    ? 'rgba(43,226,114,0.42)'
                    : 'rgba(255,210,38,0.45)'
                }
                stroke={captureBurst.accentColor || '#FFE44D'}
                strokeWidth={4}
              />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <g key={deg} transform={`rotate(${deg})`}>
                  <line
                    x1={0}
                    y1={-12}
                    x2={0}
                    y2={-26}
                    stroke={
                      deg % 90 === 0 ? captureBurst.accentColor || '#FFE44D' : '#FFFFFF'
                    }
                    strokeWidth={3}
                    strokeLinecap="round"
                  />
                  <circle
                    cx={0}
                    cy={-29}
                    r={2.8}
                    fill={captureBurst.accentColor || '#FFE44D'}
                  />
                </g>
              ))}
            </g>
          </g>
        )}
      </>
    );
  })
);

export const LudoBoard = React.memo(function LudoBoard({
  tokens,
  activeColors,
  currentTurnColor,
  myColor = null,
  playerNames,
  movableTokenIndices,
  canInteract,
  boardThemeId,
  diceValue = 0,
  isRollingDice = false,
  seatCosmetics,
  onSelectToken,
  onAnimatingChange,
  noMercyState,
  activeTargeting,
  onNoMercyPinSelect,
  onNoMercyTrackSelect,
  teamMode = false,
  partnerAssistInfo = null,
}: LudoBoardProps) {
  const theme = getBoardThemeById(boardThemeId);

  const [hoveredTokenIdx, setHoveredTokenIdx] = useState<number | null>(null);
  const [hoveredTrackIdx, setHoveredTrackIdx] = useState<number | null>(null);
  const [animSession, setAnimSession] = useState<AnimSession | null>(null);
  const [nmFxActive, setNmFxActive] = useState<NoMercyFxEvent | null>(null);

  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const tokenDomRefs = useRef<Map<string, TokenDomHandle>>(new Map());
  const transientFxRef = useRef<TransientSvgFxHandle | null>(null);

  const incomingNmFxKey =
    noMercyState?.lastFx?.id != null ? String(noMercyState.lastFx.id) : null;
  const playedNmFxIdsRef = useRef<Set<string>>(
    new Set(incomingNmFxKey ? [incomingNmFxKey] : [])
  );
  const nmFxClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nmFxShakeTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const latestNmFxRef = useRef<NoMercyFxEvent | undefined>(noMercyState?.lastFx);
  latestNmFxRef.current = noMercyState?.lastFx;
  const latestNmFxKeyRef = useRef<string | null>(incomingNmFxKey);
  latestNmFxKeyRef.current = incomingNmFxKey;
  const lastConsumedAnimFxKeyRef = useRef<string | null>(incomingNmFxKey);

  const tokensRef = useRef<TokenPositions>(tokens);
  tokensRef.current = tokens;
  const seatCosmeticsRef = useRef(seatCosmetics);
  seatCosmeticsRef.current = seatCosmetics;
  const prevTokensRef = useRef<TokenPositions>(cloneTokens(tokens));
  const animRunIdRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const fxCanvasRef = useRef<HeroFxCanvasHandle | null>(null);
  const onAnimChangeRef = useRef(onAnimatingChange);
  onAnimChangeRef.current = onAnimatingChange;

  const applyBoardShakeDom = (x: number, y: number) => {
    const el = boardContainerRef.current;
    if (!el) return;
    if (x !== 0 || y !== 0) {
      el.style.willChange = 'transform';
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    } else {
      el.style.transform = '';
      el.style.willChange = '';
    }
  };

  const applyTokenDomFrame = (
    key: string,
    row: number,
    col: number,
    hopLift: number,
    scaleBoost: number,
    shakeX: number
  ) => {
    const handle = tokenDomRefs.current.get(key);
    if (!handle) return;
    const x = (col + 0.5) * CELL + shakeX;
    const y = (row + 0.5) * CELL;
    if (handle.root) {
      handle.root.setAttribute(
        'transform',
        `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scaleBoost.toFixed(3)})`
      );
    }
    if (handle.lift) {
      handle.lift.setAttribute('transform', `translate(0, ${(-hopLift).toFixed(2)})`);
    }
    if (handle.shadow) {
      const shadowScale = Math.max(0.55, 1 - hopLift / 48);
      const shadowOpacity = Math.max(0.16, 0.42 - hopLift / 65);
      handle.shadow.setAttribute('rx', (14.5 * shadowScale).toFixed(2));
      handle.shadow.setAttribute('ry', (6.2 * shadowScale).toFixed(2));
      handle.shadow.setAttribute('fill', `rgba(12, 20, 45, ${shadowOpacity.toFixed(2)})`);
    }
    if (handle.baseRing) {
      handle.baseRing.style.opacity = hopLift >= 2 ? '0' : '0.75';
    }
  };

  const tokensSignature = useMemo(
    () => ALL_COLORS.map((c) => tokens[c].join(',')).join('|'),
    [tokens]
  );

  // Trigger No Mercy FX strictly ONCE per unseen normalized fx.id so optimistic echoes,
  // intermediate Firestore snapshots, or out-of-order updates NEVER replay or cancel an animation!
  useEffect(() => {
    const fx = latestNmFxRef.current;
    if (!fx || incomingNmFxKey === null) return;
    if (playedNmFxIdsRef.current.has(incomingNmFxKey)) return;

    lastConsumedAnimFxKeyRef.current = incomingNmFxKey;
    playedNmFxIdsRef.current.add(incomingNmFxKey);
    if (playedNmFxIdsRef.current.size > 60) {
      const recent = Array.from(playedNmFxIdsRef.current).slice(-30);
      playedNmFxIdsRef.current = new Set(recent);
    }

    if (nmFxClearTimerRef.current) {
      clearTimeout(nmFxClearTimerRef.current);
      nmFxClearTimerRef.current = null;
    }
    nmFxShakeTimersRef.current.forEach((t) => clearTimeout(t));
    nmFxShakeTimersRef.current = [];

    setNmFxActive(fx);

    const durationMs = getNoMercyFxDurationMs(fx);

    if (
      fx.powerId === 'lightning_strike' ||
      fx.powerId === 'storm_strike' ||
      fx.powerId === 'instant_kill' ||
      fx.powerId === 'cluster_grenade' ||
      fx.powerId === 'landmine_detonate' ||
      fx.powerId === 'wormhole_warp'
    ) {
      const impactDelayMs =
        fx.powerId === 'landmine_detonate'
          ? Math.round(durationMs * 0.09)
          : fx.powerId === 'wormhole_warp'
            ? Math.round(durationMs * 0.56)
            : fx.powerId === 'storm_strike'
              ? Math.round(durationMs * 0.24)
              : fx.powerId === 'lightning_strike'
                ? Math.round(durationMs * 0.44)
                : Math.round(durationMs * 0.51);
      const mag = fx.powerId === 'landmine_detonate' ? 4.8 : fx.powerId === 'wormhole_warp' ? 2.8 : 3.5;
      nmFxShakeTimersRef.current.push(
        setTimeout(() => applyBoardShakeDom(-mag, mag * 0.72), impactDelayMs),
        setTimeout(() => applyBoardShakeDom(mag, -mag * 0.72), impactDelayMs + 55),
        setTimeout(() => applyBoardShakeDom(-mag * 0.62, mag * 0.4), impactDelayMs + 110),
        setTimeout(() => applyBoardShakeDom(0, 0), impactDelayMs + 175)
      );
    }

    nmFxClearTimerRef.current = setTimeout(() => {
      setNmFxActive((prev) => (prev && String(prev.id) === incomingNmFxKey ? null : prev));
      nmFxClearTimerRef.current = null;
    }, durationMs + 60);
  }, [incomingNmFxKey]);

  useEffect(() => {
    if (!canInteract) {
      setHoveredTokenIdx(null);
    }
  }, [canInteract, currentTurnColor, movableTokenIndices]);

  useEffect(() => {
    if (!activeTargeting) {
      setHoveredTrackIdx(null);
    }
  }, [activeTargeting]);

  // Cancel any stray RAF / FX timers and clear animating lock when the board component unmounts
  useEffect(() => {
    return () => {
      animRunIdRef.current++;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (nmFxClearTimerRef.current) clearTimeout(nmFxClearTimerRef.current);
      nmFxShakeTimersRef.current.forEach((t) => clearTimeout(t));
      applyBoardShakeDom(0, 0);
      fxCanvasRef.current?.clearAll();
      transientFxRef.current?.clearAll();
      onAnimChangeRef.current?.(false);
    };
  }, []);

  // Zero-React-re-render 60/120fps forward hop + capture impact + trace-back-to-home animation engine.
  // useLayoutEffect freezes starting coords before paint so pawns never flash at destination for 1 frame!
  useLayoutEffect(() => {
    const prev = prevTokensRef.current;
    const next = tokensRef.current;

    const movers: { color: PlayerColor; idx: number; from: number; to: number }[] = [];
    const captured: { color: PlayerColor; idx: number; from: number }[] = [];
    let totalChanged = 0;

    for (const color of ALL_COLORS) {
      for (let i = 0; i < 4; i++) {
        const oldStep = prev[color][i];
        const newStep = next[color][i];
        if (oldStep !== newStep) {
          totalChanged++;
          if (newStep > oldStep) {
            movers.push({ color, idx: i, from: oldStep, to: newStep });
          } else if (oldStep >= 0 && newStep === -1) {
            captured.push({ color, idx: i, from: oldStep });
          }
        }
      }
    }

    prevTokensRef.current = cloneTokens(next);

    if (totalChanged === 0) {
      return;
    }

    const currentNmFxKey = latestNmFxKeyRef.current;
    const isFreshNmFx =
      currentNmFxKey !== null && currentNmFxKey !== lastConsumedAnimFxKeyRef.current;
    if (isFreshNmFx) {
      lastConsumedAnimFxKeyRef.current = currentNmFxKey;
    }
    const freshFx = isFreshNmFx ? latestNmFxRef.current : undefined;
    const activeFxKind = freshFx?.powerId;
    const isPowerWarpOrBlastFx =
      activeFxKind === 'pin_swap' ||
      activeFxKind === 'wormhole_warp' ||
      activeFxKind === 'knockback_5' ||
      activeFxKind === 'instant_kill' ||
      activeFxKind === 'cluster_grenade' ||
      activeFxKind === 'lightning_strike' ||
      activeFxKind === 'storm_strike' ||
      activeFxKind === 'landmine_detonate';
    const hasNonCaptureBackward = totalChanged > movers.length + captured.length;

    const canRunNormalForwardMove =
      !hasNonCaptureBackward &&
      !isPowerWarpOrBlastFx &&
      totalChanged <= 4 &&
      movers.length === 1 &&
      movers[0].to - movers[0].from <= 12;

    // In No Mercy mode, power kills (Strike, Grenade, Bolt, Landmine), Wormhole captures,
    // or Shockwave-to-Mine eliminations send pins back to yard (-1) without a standard 1-pin forward hop.
    // Always trace those captured pins step-by-step back along the track to home just like Classic captures!
    const canRunRetreatOnly = !canRunNormalForwardMove && captured.length > 0 && captured.length <= 4;

    if (!canRunNormalForwardMove && !canRunRetreatOnly) {
      animRunIdRef.current++;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      tokenDomRefs.current.forEach((h) => {
        if (h.lift) h.lift.setAttribute('transform', 'translate(0, 0)');
        if (h.shadow) {
          h.shadow.setAttribute('rx', '14.5');
          h.shadow.setAttribute('ry', '6.2');
          h.shadow.setAttribute('fill', 'rgba(12, 20, 45, 0.42)');
        }
        if (h.baseRing) h.baseRing.style.opacity = '0.75';
      });
      setAnimSession(null);
      transientFxRef.current?.clearAll();
      applyBoardShakeDom(0, 0);
      fxCanvasRef.current?.clearAll();
      onAnimChangeRef.current?.(false);
      return;
    }

    const runId = ++animRunIdRef.current;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const isCancelled = () => animRunIdRef.current !== runId;

    const animateFrameLoop = (
      durationMs: number,
      onProgress: (t: number) => void
    ): Promise<void> =>
      new Promise((resolve) => {
        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          clearTimeout(fallbackTimer);
          resolve();
        };
        const start = performance.now();
        const fallbackTimer = setTimeout(() => {
          if (!isCancelled()) onProgress(1);
          done();
        }, Math.max(220, durationMs + 350));

        const tick = (now: number) => {
          if (finished || isCancelled()) {
            done();
            return;
          }
          const t = Math.min(1, (now - start) / Math.max(1, durationMs));
          onProgress(t);
          if (t < 1) {
            rafRef.current = requestAnimationFrame(tick);
          } else {
            done();
          }
        };
        rafRef.current = requestAnimationFrame(tick);
      });

    const waitMs = (ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      });

    const runCapturedPinsRetreat = async (
      impactCoords: [number, number],
      burstColor: PlayerColor,
      accentColor: string | undefined,
      playCaptureAudio: boolean
    ) => {
      if (isCancelled() || captured.length === 0) return;
      if (playCaptureAudio) {
        tabletopAudio.playCapture();
      }
      transientFxRef.current?.setCaptureBurst({
        id: performance.now(),
        row: impactCoords[0],
        col: impactCoords[1],
        color: burstColor,
        kind: 'capture',
        accentColor,
      });

      // Mark captured tokens as retreating (shows dizzy ring) and release mover to settled spot
      const capFrozen: Record<string, [number, number]> = {};
      const retreatingSet = new Set<string>();
      for (const cap of captured) {
        const k = tokenKey(cap.color, cap.idx);
        capFrozen[k] = getTokenBoardCoord(cap.color, cap.from, cap.idx);
        retreatingSet.add(k);
      }
      setAnimSession({
        frozenCoords: capFrozen,
        animatingKeys: retreatingSet,
        retreatingKeys: retreatingSet,
      });

      await animateFrameLoop(190, (t) => {
        const shake = Math.sin(t * Math.PI * 6) * 5 * (1 - t);
        const lift = Math.sin(t * Math.PI) * 7;
        for (const cap of captured) {
          const k = tokenKey(cap.color, cap.idx);
          const [r, c] = capFrozen[k];
          applyTokenDomFrame(k, r, c, lift, 1.1, shake);
        }
      });

      const budgetMs = captured.length > 1 ? 680 : 1020;

      for (const cap of captured) {
        if (isCancelled()) return;
        const capKey = tokenKey(cap.color, cap.idx);
        const retreatCoords: [number, number][] = [];
        for (let s = cap.from; s >= 0; s--) {
          retreatCoords.push(getTokenBoardCoord(cap.color, s, cap.idx));
        }
        retreatCoords.push(YARD_SLOTS[cap.color][cap.idx]);

        const totalSegments = Math.max(1, retreatCoords.length - 1);
        const stepMs = Math.max(18, Math.min(54, budgetMs / totalSegments));
        const visited: [number, number][] = [retreatCoords[0]];

        for (let seg = 0; seg < retreatCoords.length - 1; seg++) {
          if (isCancelled()) return;
          const [r0, c0] = retreatCoords[seg];
          const [r1, c1] = retreatCoords[seg + 1];
          const isFinalYardJump = seg === retreatCoords.length - 2;
          const segMs = isFinalYardJump ? 185 : stepMs;
          const segLift = isFinalYardJump ? 20 : 8;

          if (seg % Math.max(1, Math.floor(totalSegments / 12)) === 0) {
            tabletopAudio.playRetreatTick(seg / totalSegments);
          }

          await animateFrameLoop(segMs, (t) => {
            const row = r0 + (r1 - r0) * t;
            const col = c0 + (c1 - c0) * t;
            const hopLift = Math.sin(t * Math.PI) * segLift;
            const scaleBoost = isFinalYardJump ? 1 - t * 0.08 : 0.94;
            applyTokenDomFrame(capKey, row, col, hopLift, scaleBoost, 0);
          });

          visited.push([r1, c1]);
          if (seg % 2 === 0 || isFinalYardJump) {
            transientFxRef.current?.setRetreatTrail({
              color: cap.color,
              points: visited.slice(-14),
            });
          }
        }

        if (!isCancelled()) {
          const [yr, yc] = YARD_SLOTS[cap.color][cap.idx];
          transientFxRef.current?.setStepRipple({
            id: performance.now() + 99,
            row: yr,
            col: yc,
            color: cap.color,
            kind: 'ripple',
          });
          await waitMs(captured.length > 1 ? 85 : 140);
        }
      }
    };

    const runSequence = async () => {
      onAnimChangeRef.current?.(true);
      try {
        if (canRunRetreatOnly) {
          // Freeze captured pins at their board tiles immediately so they stay visible under
          // the power strike / grenade / bolt / mine impact before tracing back to home!
          const frozenCoords: Record<string, [number, number]> = {};
          const animatingKeys = new Set<string>();
          for (const cap of captured) {
            const capKey = tokenKey(cap.color, cap.idx);
            frozenCoords[capKey] = getTokenBoardCoord(cap.color, cap.from, cap.idx);
            animatingKeys.add(capKey);
          }
          setAnimSession({
            frozenCoords,
            animatingKeys,
            retreatingKeys: new Set(),
          });

          const impactDelayMs =
            activeFxKind === 'landmine_detonate'
              ? 220
              : activeFxKind === 'wormhole_warp'
                ? 360
                : activeFxKind === 'storm_strike'
                  ? 320
                  : activeFxKind === 'lightning_strike'
                    ? 400
                    : activeFxKind === 'instant_kill' || activeFxKind === 'cluster_grenade'
                      ? 460
                      : 0;

          if (impactDelayMs > 0) {
            await waitMs(impactDelayMs);
            if (isCancelled()) return;
          }

          const firstCap = captured[0];
          const impactCoord = getTokenBoardCoord(firstCap.color, firstCap.from, firstCap.idx);
          const burstColor = freshFx?.actorColor || firstCap.color;
          // Power blasts already play their own signature SFX; play capture audio if no fresh blast SFX fired.
          const shouldPlayCaptureSfx = !isPowerWarpOrBlastFx;
          await runCapturedPinsRetreat(impactCoord, burstColor, undefined, shouldPlayCaptureSfx);
          return;
        }

        const mover = movers[0];
        const moverKey = tokenKey(mover.color, mover.idx);

        const forwardCoords: [number, number][] = [];
        if (mover.from === -1 && mover.to === 0) {
          forwardCoords.push(YARD_SLOTS[mover.color][mover.idx]);
          forwardCoords.push(getTokenBoardCoord(mover.color, 0, mover.idx));
        } else {
          for (let s = mover.from; s <= mover.to; s++) {
            forwardCoords.push(getTokenBoardCoord(mover.color, s, mover.idx));
          }
        }

        // Freeze mover at start tile & captured pins at their capture square in a SINGLE React commit
        const frozenCoords: Record<string, [number, number]> = {
          [moverKey]: forwardCoords[0],
        };
        const animatingKeys = new Set<string>([moverKey]);
        for (const cap of captured) {
          const capKey = tokenKey(cap.color, cap.idx);
          frozenCoords[capKey] = getTokenBoardCoord(cap.color, cap.from, cap.idx);
          animatingKeys.add(capKey);
        }
        setAnimSession({
          frozenCoords,
          animatingKeys,
          retreatingKeys: new Set(),
        });

        // Apply exact start transform immediately on next animation frame
        const isDeployment = mover.from === -1 && mover.to === 0;
        const hopDuration = isDeployment ? 260 : 165;
        const peakLift = isDeployment ? 28 : 19;

        const moverCosmetics = seatCosmeticsRef.current?.[mover.color];
        const moveFxRes = resolveFxWithFallback('move', moverCosmetics?.moveFxId);
        const moverColorMeta = PLAYER_COLOR_META[mover.color];
        const activeMoveTrailStyle: MoveFxTrailState['style'] | null =
          moveFxRes.tier === 1
            ? moveFxRes.pack.moveFx?.trailStyle || 'flame'
            : moveFxRes.tier === 2
              ? moveFxRes.fallbackCategory === 'warp'
                ? 'warp'
                : 'energy'
              : null;
        const activeMovePalette =
          moveFxRes.tier === 1
            ? moveFxRes.pack.palette
            : moveFxRes.tier === 2
              ? {
                  primary: moveFxRes.catalogItem?.swatchPrimary || moverColorMeta.fill,
                  secondary: moveFxRes.catalogItem?.swatchSecondary || moverColorMeta.ring,
                  glow: moveFxRes.catalogItem?.swatchSecondary || moverColorMeta.ring,
                  core: '#FFFFFF',
                }
              : null;

        const trailHistory: [number, number][] = forwardCoords.length > 0 ? [forwardCoords[0]] : [];

        if (activeMoveTrailStyle && activeMovePalette && forwardCoords.length > 1) {
          const [startR, startC] = forwardCoords[0];
          fxCanvasRef.current?.emitStepTileEffect(
            (startC + 0.5) * CELL,
            (startR + 0.5) * CELL,
            activeMoveTrailStyle,
            activeMovePalette,
            1.05
          );
        }

        // Phase 1: Pure DOM-ref 60/120fps buoyant square-by-square hops (ZERO LudoBoard React re-renders!)
        for (let seg = 0; seg < forwardCoords.length - 1; seg++) {
          if (isCancelled()) return;
          const [r0, c0] = forwardCoords[seg];
          const [r1, c1] = forwardCoords[seg + 1];
          const vx = (c1 - c0) * CELL;
          const vy = (r1 - r0) * CELL;
          let lastFxEmitTs = 0;

          await animateFrameLoop(hopDuration, (t) => {
            const eased = isDeployment
              ? t < 0.5
                ? 2 * t * t
                : 1 - Math.pow(-2 * t + 2, 2) / 2
              : 0.35 * t + 0.65 * (0.5 - 0.5 * Math.cos(Math.PI * t));
            const row = r0 + (r1 - r0) * eased;
            const col = c0 + (c1 - c0) * eased;
            const hopLift = Math.sin(t * Math.PI) * peakLift;
            const scaleBoost = 1 + Math.sin(t * Math.PI) * 0.2;

            applyTokenDomFrame(moverKey, row, col, hopLift, scaleBoost, 0);

            if (activeMoveTrailStyle && activeMovePalette) {
              const nowTs = performance.now();
              if (nowTs - lastFxEmitTs >= 32 || t >= 1) {
                lastFxEmitTs = nowTs;
                const mf = moveFxRes.tier === 1 ? moveFxRes.pack.moveFx : undefined;
                transientFxRef.current?.setMoveFxTrail({
                  style: activeMoveTrailStyle,
                  primary: activeMovePalette.primary,
                  secondary: activeMovePalette.secondary,
                  glow: activeMovePalette.glow,
                  core: activeMovePalette.core,
                  points: [...trailHistory.slice(-4), [row, col]],
                  progress: t,
                  afterburnerScale: mf?.afterburnerScale ?? 1.35,
                  smokePuffs: mf?.smokePuffs ?? activeMoveTrailStyle === 'flame',
                  smokeColor: mf?.smokeColor ?? '#E2E8F0',
                  particleCount: mf?.particleCount ?? 8,
                });

                fxCanvasRef.current?.emitMoveTrailBurst(
                  (col + 0.5) * CELL,
                  (row + 0.5) * CELL - hopLift * 0.35,
                  vx,
                  vy,
                  activeMoveTrailStyle,
                  activeMovePalette,
                  1.05
                );
              }
            }
          });

          if (isCancelled()) return;
          trailHistory.push([r1, c1]);
          tabletopAudio.playHopStep(seg);

          if (activeMoveTrailStyle && activeMovePalette) {
            fxCanvasRef.current?.emitStepTileEffect(
              (c1 + 0.5) * CELL,
              (r1 + 0.5) * CELL,
              activeMoveTrailStyle,
              activeMovePalette,
              1.1
            );
          }

          transientFxRef.current?.setStepRipple({
            id: performance.now() + seg,
            row: r1,
            col: c1,
            color: mover.color,
            kind: 'ripple',
            accentColor: activeMovePalette?.primary,
          });
        }

        if (!isCancelled()) {
          transientFxRef.current?.setMoveFxTrail(null);
        }

        // Celebratory star burst when reaching Home Finish (step 56)
        if (mover.to === 56 && !isCancelled()) {
          const [hr, hc] = forwardCoords[forwardCoords.length - 1];
          transientFxRef.current?.setCaptureBurst({
            id: performance.now(),
            row: hr,
            col: hc,
            color: mover.color,
            kind: 'home',
          });
          await waitMs(400);
        }

        // Phase 2: Hero Capture Finisher FX + trace backward to yard
        if (captured.length > 0 && !isCancelled()) {
          const [impactRow, impactCol] = forwardCoords[forwardCoords.length - 1];
          const [rawLaunchRow, rawLaunchCol] =
            forwardCoords.length >= 2
              ? forwardCoords[forwardCoords.length - 2]
              : [Math.max(0, impactRow - 1.5), Math.max(0, impactCol - 1.5)];
          const capFxRes = resolveFxWithFallback('capture', moverCosmetics?.captureFxId);

          if (capFxRes.tier === 1 || capFxRes.tier === 2) {
            const delivery: CaptureFinisherState['delivery'] =
              capFxRes.tier === 1
                ? capFxRes.pack.captureFx?.delivery || 'projectile'
                : 'fallback_burst';
            const finisherPalette =
              capFxRes.tier === 1
                ? capFxRes.pack.palette
                : {
                    primary: capFxRes.catalogItem?.swatchPrimary || moverColorMeta.fill,
                    secondary: capFxRes.catalogItem?.swatchSecondary || '#FFE033',
                    glow: capFxRes.catalogItem?.swatchSecondary || moverColorMeta.ring,
                    core: '#FFFFFF',
                  };
            const finisherDuration =
              capFxRes.tier === 1 ? Math.min(560, Math.max(220, capFxRes.pack.durationMs)) : 230;
            const arcHeight = capFxRes.tier === 1 ? capFxRes.pack.captureFx?.arcHeight ?? 34 : 18;
            const showReticle =
              capFxRes.tier === 1 ? Boolean(capFxRes.pack.captureFx?.showReticle) : true;
            const cf = capFxRes.tier === 1 ? capFxRes.pack.captureFx : undefined;
            const maxShakePx = cf?.boardShakePx ?? 2.5;

            const x1 = (rawLaunchCol + 0.5) * CELL;
            const y1 = (rawLaunchRow + 0.5) * CELL;
            const x2 = (impactCol + 0.5) * CELL;
            const y2 = (impactRow + 0.5) * CELL;
            let impactedTriggered = false;

            await animateFrameLoop(finisherDuration, (t) => {
              transientFxRef.current?.setCaptureFinisher({
                fromRow: rawLaunchRow,
                fromCol: rawLaunchCol,
                toRow: impactRow,
                toCol: impactCol,
                progress: t,
                delivery,
                arcHeight,
                showReticle,
                primary: finisherPalette.primary,
                secondary: finisherPalette.secondary,
                glow: finisherPalette.glow,
                core: finisherPalette.core,
                rayCount: cf?.rayCount ?? 10,
                shockwaveRadius: cf?.shockwaveRadius ?? 42,
                smokePlume: cf?.smokePlume ?? delivery === 'projectile',
                shrapnelCount: cf?.shrapnelCount ?? 8,
              });

              if (delivery === 'projectile' && t <= 0.56) {
                const ft = t / 0.56;
                const px = x1 + (x2 - x1) * ft;
                const py = y1 - 8 + (y2 - y1) * ft - Math.sin(ft * Math.PI) * arcHeight;
                fxCanvasRef.current?.emitCaptureFlightSpark(px, py, delivery, finisherPalette, 1.05);
              } else if (delivery === 'shield_ricochet') {
                const out = t <= 0.52;
                const u = out ? t / 0.52 : (t - 0.52) / 0.48;
                const sx = out ? x1 + (x2 - x1) * u : x2 + (x1 - x2) * u;
                const sy =
                  (out ? y1 + (y2 - y1) * u : y2 + (y1 - y2) * u) -
                  Math.sin(u * Math.PI) * arcHeight;
                fxCanvasRef.current?.emitCaptureFlightSpark(
                  sx,
                  sy - 10,
                  delivery,
                  finisherPalette,
                  1.05
                );
              } else if (delivery === 'beam' && t >= 0.25 && t <= 0.82) {
                fxCanvasRef.current?.emitCaptureFlightSpark(
                  x2,
                  y2 - 10,
                  delivery,
                  finisherPalette,
                  1.05
                );
              }

              const impactMoment =
                (delivery === 'projectile' && t >= 0.56) ||
                (delivery === 'shield_ricochet' && t >= 0.5) ||
                (delivery === 'beam' && t >= 0.28) ||
                (delivery === 'fallback_burst' && t >= 0.2);
              if (impactMoment && !impactedTriggered) {
                impactedTriggered = true;
                fxCanvasRef.current?.emitCaptureImpact(x2, y2, delivery, finisherPalette, 1.15);
              }

              const impactWindow =
                delivery === 'projectile'
                  ? t > 0.56
                    ? (t - 0.56) / 0.44
                    : 0
                  : delivery === 'shield_ricochet'
                    ? t > 0.45 && t < 0.78
                      ? (t - 0.45) / 0.33
                      : 0
                    : t > 0.28 && t < 0.82
                      ? (t - 0.28) / 0.54
                      : 0;

              if (impactWindow > 0) {
                const decay = 1 - impactWindow;
                applyBoardShakeDom(
                  Math.sin(t * Math.PI * 14) * maxShakePx * decay,
                  Math.cos(t * Math.PI * 12) * maxShakePx * 0.7 * decay
                );
              } else {
                applyBoardShakeDom(0, 0);
              }
            });

            if (!isCancelled()) {
              transientFxRef.current?.setCaptureFinisher(null);
              applyBoardShakeDom(0, 0);
            }
          }

          if (isCancelled()) return;
          const accentColor =
            capFxRes.tier === 1
              ? capFxRes.pack.palette.primary
              : capFxRes.tier === 2
                ? capFxRes.catalogItem?.swatchPrimary
                : undefined;
          await runCapturedPinsRetreat([impactRow, impactCol], mover.color, accentColor, true);
        }
      } finally {
        if (!isCancelled()) {
          tokenDomRefs.current.forEach((h) => {
            if (h.lift) h.lift.setAttribute('transform', 'translate(0, 0)');
            if (h.shadow) {
              h.shadow.setAttribute('rx', '14.5');
              h.shadow.setAttribute('ry', '6.2');
              h.shadow.setAttribute('fill', 'rgba(12, 20, 45, 0.42)');
            }
            if (h.baseRing) h.baseRing.style.opacity = '0.75';
          });
          setAnimSession(null);
          transientFxRef.current?.clearAll();
          applyBoardShakeDom(0, 0);
          onAnimChangeRef.current?.(false);
        }
      }
    };

    runSequence();
  }, [tokensSignature]);

  const previewPath = useMemo(() => {
    if (
      !canInteract ||
      hoveredTokenIdx === null ||
      !movableTokenIndices.includes(hoveredTokenIdx) ||
      diceValue < 1
    ) {
      return null;
    }
    const curStep = tokens[currentTurnColor][hoveredTokenIdx];
    const targetStep = curStep === -1 ? 0 : curStep + diceValue;
    if (targetStep > 56) return null;

    const coords: [number, number][] = [];
    if (curStep === -1) {
      coords.push(getTokenBoardCoord(currentTurnColor, 0, hoveredTokenIdx));
    } else {
      for (let s = curStep + 1; s <= targetStep; s++) {
        coords.push(getTokenBoardCoord(currentTurnColor, s, hoveredTokenIdx));
      }
    }

    let willCapture = false;
    const destGlobal = getGlobalTrackIndex(currentTurnColor, targetStep);
    if (destGlobal !== null && !SAFE_TRACK_INDICES.has(destGlobal)) {
      for (const opp of activeColors) {
        if (areTeammates(currentTurnColor, opp, teamMode)) continue;
        for (let t = 0; t < 4; t++) {
          if (getGlobalTrackIndex(opp, tokens[opp][t]) === destGlobal) {
            willCapture = true;
          }
        }
      }
    }

    return {
      coords,
      dest: coords[coords.length - 1],
      willCapture,
    };
  }, [
    canInteract,
    hoveredTokenIdx,
    movableTokenIndices,
    diceValue,
    tokens,
    currentTurnColor,
    activeColors,
    teamMode,
  ]);

  const positionedTokens = useMemo(() => {
    const list: RenderedToken[] = [];
    const hasActiveAnim = Boolean(animSession);

    for (const color of activeColors) {
      for (let i = 0; i < 4; i++) {
        const key = tokenKey(color, i);
        const frozen = animSession?.frozenCoords[key];
        const step = tokens[color][i];
        const [baseRow, baseCol] = frozen ?? getTokenBoardCoord(color, step, i);
        const isAnimating = Boolean(animSession?.animatingKeys.has(key));
        const isRetreating = Boolean(animSession?.retreatingKeys.has(key));
        const isMovable =
          canInteract &&
          !hasActiveAnim &&
          color === currentTurnColor &&
          movableTokenIndices.includes(i);

        list.push({
          color,
          tokenIndex: i,
          step,
          row: baseRow,
          col: baseCol,
          isRetreating,
          isAnimating,
          isMovable,
        });
      }
    }

    const groups = new Map<string, RenderedToken[]>();
    for (const item of list) {
      const key = item.isAnimating
        ? `anim-${item.color}-${item.tokenIndex}`
        : `${item.row.toFixed(2)},${item.col.toFixed(2)}`;
      const arr = groups.get(key) || [];
      arr.push(item);
      groups.set(key, arr);
    }

    const result: (RenderedToken & { offsetX: number; offsetY: number; scale: number })[] = [];
    groups.forEach((group) => {
      const count = group.length;
      group.forEach((item, idx) => {
        let offsetX = 0;
        let offsetY = 0;
        let scale = item.step === 56 ? 0.8 : 1;
        if (count === 2) {
          offsetX = idx === 0 ? -0.24 : 0.24;
          offsetY = idx === 0 ? -0.05 : 0.08;
          scale = item.step === 56 ? 0.7 : 0.88;
        } else if (count === 3) {
          const offsets = [
            [0, -0.22],
            [-0.24, 0.15],
            [0.24, 0.15],
          ];
          offsetX = offsets[idx][0];
          offsetY = offsets[idx][1];
          scale = 0.8;
        } else if (count >= 4) {
          const offsets = [
            [-0.23, -0.19],
            [0.23, -0.19],
            [-0.23, 0.19],
            [0.23, 0.19],
          ];
          const pair = offsets[idx % 4];
          offsetX = pair[0];
          offsetY = pair[1];
          scale = 0.76;
        }
        result.push({ ...item, offsetX, offsetY, scale });
      });
    });

    const isTokenPowerTargetable = (item: RenderedToken): boolean => {
      if (!activeTargeting) return false;
      const onOuter = item.step >= 0 && item.step <= 50;
      if (!onOuter) return false;
      if (activeTargeting.stage === 'pick_own_pin') {
        return item.color === currentTurnColor;
      }
      if (activeTargeting.stage === 'pick_enemy_pin') {
        if (areTeammates(currentTurnColor, item.color, teamMode) || noMercyState?.eliminated?.[item.color]) return false;
        const gIdx = getGlobalTrackIndex(item.color, item.step);
        if (gIdx === null || SAFE_TRACK_INDICES.has(gIdx)) return false;
        if (
          activeTargeting.powerId === 'pin_swap' &&
          activeTargeting.ownTokenIdx !== undefined
        ) {
          const ownG = getGlobalTrackIndex(
            currentTurnColor,
            tokens[currentTurnColor]?.[activeTargeting.ownTokenIdx] ?? -1
          );
          if (ownG !== null && ownG === gIdx) return false;
        }
        return true;
      }
      return false;
    };

    result.sort((a, b) => {
      const aTarget = isTokenPowerTargetable(a);
      const bTarget = isTokenPowerTargetable(b);
      if (aTarget !== bTarget) return Number(aTarget) - Number(bTarget);
      if (a.isAnimating !== b.isAnimating) return Number(a.isAnimating) - Number(b.isAnimating);
      if (a.isMovable !== b.isMovable) return Number(a.isMovable) - Number(b.isMovable);
      return a.row + a.offsetY - (b.row + b.offsetY);
    });
    return result;
  }, [
    tokens,
    activeColors,
    animSession,
    canInteract,
    currentTurnColor,
    movableTokenIndices,
    activeTargeting,
    noMercyState?.eliminated,
    teamMode,
  ]);

  return (
    <div
      ref={boardContainerRef}
      className="relative w-full h-full aspect-square mx-auto rounded-[22px] p-[8px] sm:p-[11px] shadow-[0_18px_48px_rgba(6,18,64,0.45)] select-none"
      style={{
        background: theme.outerBezelGradient,
        contain: 'layout style paint',
        touchAction: 'manipulation',
      }}
    >
      <div
        className="w-full h-full rounded-[16px] p-[4px] shadow-inner"
        style={{ backgroundColor: theme.frameBg }}
      >
        <div className="relative w-full h-full">
          <svg
            viewBox="0 0 600 600"
            className="w-full h-full block overflow-visible"
            style={{ touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }}
            role="img"
            aria-label={`Ludo Crown 15 by 15 game board — ${theme.name}`}
          >
            <defs>
              <clipPath id="board-rounded-clip">
                <rect x={0} y={0} width={600} height={600} rx={12} ry={12} />
              </clipPath>
              {ALL_COLORS.map((c) => {
                const meta = PLAYER_COLOR_META[c];
                return (
                  <React.Fragment key={`defs-${c}`}>
                    <linearGradient id={`yard-grad-${c}`} x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor={meta.fill} />
                      <stop offset="100%" stopColor={meta.dark} />
                    </linearGradient>
                    <radialGradient id={`pin-jewel-${c}`} cx="34%" cy="28%" r="70%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.78" />
                      <stop offset="28%" stopColor={meta.ring} />
                      <stop offset="68%" stopColor={meta.fill} />
                      <stop offset="100%" stopColor={meta.dark} />
                    </radialGradient>
                  </React.Fragment>
                );
              })}
              <linearGradient id="pin-shell-metal" x1="0.15" y1="0" x2="0.85" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#F1F5F9" />
                <stop offset="100%" stopColor="#CBD5E1" />
              </linearGradient>
              <radialGradient id="center-crown-bg" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor={theme.centerGradientStart} />
                <stop offset="100%" stopColor={theme.centerBg} />
              </radialGradient>
            </defs>

            <g clipPath="url(#board-rounded-clip)">
              <StaticBoardTrack boardThemeId={boardThemeId} />
              <BoardYardsLayer
                boardThemeId={boardThemeId}
                activeColors={activeColors}
                currentTurnColor={currentTurnColor}
                myColor={myColor}
                playerNames={playerNames}
                noMercyState={noMercyState}
                teamMode={teamMode}
                partnerAssistInfo={partnerAssistInfo}
                liveDiceValue={diceValue}
                isRollingDice={isRollingDice}
              />
            </g>

            {/* Interactive Hover / Focus Step-by-Step Path & Destination Preview */}
            {previewPath && (
              <g className="pointer-events-none">
                {previewPath.coords.slice(0, -1).map(([r, c], idx) => (
                  <circle
                    key={`preview-step-${idx}`}
                    cx={(c + 0.5) * CELL}
                    cy={(r + 0.5) * CELL}
                    r={6}
                    fill={previewPath.willCapture ? '#EF4444' : '#FFB800'}
                    stroke="#FFFFFF"
                    strokeWidth={1.8}
                  />
                ))}
                {previewPath.dest && (
                  <g
                    transform={`translate(${(previewPath.dest[1] + 0.5) * CELL}, ${(previewPath.dest[0] + 0.5) * CELL})`}
                  >
                    <circle
                      cx={0}
                      cy={0}
                      r={16}
                      fill={
                        previewPath.willCapture ? 'rgba(239,68,68,0.28)' : 'rgba(255,184,0,0.32)'
                      }
                      stroke={previewPath.willCapture ? '#EF4444' : '#FF9900'}
                      strokeWidth={3}
                      strokeDasharray="5 3"
                      className="animate-token-ready"
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={5}
                      fill={previewPath.willCapture ? '#EF4444' : '#FFB800'}
                    />
                  </g>
                )}
              </g>
            )}

            {/* Isolated Transient SVG FX Layer (ripples, retreat trail, Hero FX, capture burst) */}
            <TransientSvgFxLayer ref={transientFxRef} />

            {/* No Mercy Mystery Boxes (? Crates), Barricade Walls & Track Targeting Layer */}
            {noMercyState && (
              <g>
                {(Array.isArray(noMercyState.mysteryTiles) ? noMercyState.mysteryTiles : []).map((tIdx) => {
                  const coord = MAIN_TRACK[tIdx];
                  if (!coord) return null;
                  const cx = (coord[1] + 0.5) * CELL;
                  const cy = (coord[0] + 0.5) * CELL;
                  return (
                    <g
                      key={`nm-crate-${tIdx}`}
                      transform={`translate(${cx}, ${cy})`}
                      className="pointer-events-none"
                    >
                      <g className="animate-nm-crate">
                        <rect
                          x={-13}
                          y={-13}
                          width={26}
                          height={26}
                          rx={7}
                          fill="#1E1B4B"
                          stroke="#FACC15"
                          strokeWidth={2.4}
                        />
                        <rect
                          x={-9}
                          y={-9}
                          width={18}
                          height={18}
                          rx={4}
                          fill="#F59E0B"
                        />
                        <text
                          x={0}
                          y={5}
                          textAnchor="middle"
                          fill="#111827"
                          fontSize="14"
                          fontWeight="900"
                          fontFamily="Outfit, system-ui, sans-serif"
                        >
                          ?
                        </text>
                      </g>
                    </g>
                  );
                })}

                {(Array.isArray(noMercyState.walls) ? noMercyState.walls : []).map((wall) => {
                  if (!wall) return null;
                  const coord = MAIN_TRACK[wall.trackIdx];
                  if (!coord) return null;
                  const cx = (coord[1] + 0.5) * CELL;
                  const cy = (coord[0] + 0.5) * CELL;
                  const wallMeta = PLAYER_COLOR_META[wall.ownerColor] || PLAYER_COLOR_META.red;
                  return (
                    <g
                      key={wall.id}
                      transform={`translate(${cx}, ${cy})`}
                      className="pointer-events-none"
                    >
                      <rect
                        x={-17}
                        y={-17}
                        width={34}
                        height={34}
                        rx={7}
                        fill="rgba(15, 23, 42, 0.85)"
                        stroke={wallMeta.fill}
                        strokeWidth={2.8}
                      />
                      <line x1={-12} y1={-6} x2={12} y2={-6} stroke="#94A3B8" strokeWidth={2.2} />
                      <line x1={-12} y1={2} x2={12} y2={2} stroke="#94A3B8" strokeWidth={2.2} />
                      <line x1={-12} y1={10} x2={12} y2={10} stroke="#94A3B8" strokeWidth={2.2} />
                      <circle
                        cx={12}
                        cy={-12}
                        r={7.5}
                        fill={wallMeta.fill}
                        stroke="#0F172A"
                        strokeWidth={1.5}
                      />
                      <text
                        x={12}
                        y={-8.5}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="9"
                        fontWeight="900"
                      >
                        {wall.turnsRemaining}
                      </text>
                    </g>
                  );
                })}

                {/* Don't Follow Blazing Plasma Trails (blocks opponents from following or crossing) */}
                {(Array.isArray(noMercyState.trailGuards) ? noMercyState.trailGuards : []).map(
                  (tg) => {
                    if (!tg || !Array.isArray(tg.trailTiles)) return null;
                    const guardMeta = PLAYER_COLOR_META[tg.ownerColor] || PLAYER_COLOR_META.green;
                    return (
                      <g key={tg.id} className="pointer-events-none">
                        {tg.trailTiles.map((tileIdx, stepOrder) => {
                          const coord = MAIN_TRACK[tileIdx];
                          if (!coord) return null;
                          const cx = (coord[1] + 0.5) * CELL;
                          const cy = (coord[0] + 0.5) * CELL;
                          const isHead = stepOrder === tg.trailTiles.length - 1;
                          return (
                            <g key={`${tg.id}-${tileIdx}`} transform={`translate(${cx}, ${cy})`}>
                              <g className="animate-nm-trail-glow">
                                <rect
                                  x={-17}
                                  y={-17}
                                  width={34}
                                  height={34}
                                  rx={8}
                                  fill="rgba(16, 185, 129, 0.24)"
                                  stroke="#10B981"
                                  strokeWidth={isHead ? 2.6 : 2}
                                  strokeDasharray={isHead ? undefined : '4 3'}
                                />
                                <rect
                                  x={-11}
                                  y={-11}
                                  width={22}
                                  height={22}
                                  rx={5}
                                  fill="rgba(52, 211, 153, 0.28)"
                                  stroke={guardMeta.fill}
                                  strokeWidth={1.2}
                                />
                                {/* Plasma flame chevron */}
                                <path
                                  d="M 0 -7 C 4.5 -2.5 5 3.5 0 7.5 C -5 3.5 -4.5 -2.5 0 -7 Z"
                                  fill="#34D399"
                                  stroke="#064E3B"
                                  strokeWidth={1.1}
                                />
                              </g>
                            </g>
                          );
                        })}
                      </g>
                    );
                  }
                )}

                {/* Armed Plasma Landmines */}
                {(Array.isArray(noMercyState.landmines) ? noMercyState.landmines : []).map(
                  (mine) => {
                    if (!mine) return null;
                    const coord = MAIN_TRACK[mine.trackIdx];
                    if (!coord) return null;
                    const cx = (coord[1] + 0.5) * CELL;
                    const cy = (coord[0] + 0.5) * CELL;
                    const mineMeta = PLAYER_COLOR_META[mine.ownerColor] || PLAYER_COLOR_META.red;
                    return (
                      <g
                        key={mine.id}
                        transform={`translate(${cx}, ${cy})`}
                        className="pointer-events-none"
                      >
                        <circle
                          cx={0}
                          cy={0}
                          r={16}
                          fill="none"
                          stroke="#EF4444"
                          strokeWidth={2}
                          className="animate-nm-mine-pulse"
                        />
                        {[0, 60, 120, 180, 240, 300].map((deg) => (
                          <line
                            key={deg}
                            x1={0}
                            y1={-10}
                            x2={0}
                            y2={-15.5}
                            stroke="#475569"
                            strokeWidth={2.6}
                            strokeLinecap="round"
                            transform={`rotate(${deg})`}
                          />
                        ))}
                        <circle
                          cx={0}
                          cy={0}
                          r={12.5}
                          fill="#1E293B"
                          stroke={mineMeta.fill}
                          strokeWidth={2.5}
                        />
                        <circle
                          cx={0}
                          cy={0}
                          r={8.2}
                          fill="#334155"
                          stroke="#0F172A"
                          strokeWidth={1.2}
                        />
                        <circle
                          cx={0}
                          cy={0}
                          r={4.2}
                          fill="#FF2A55"
                          stroke="#FEF08A"
                          strokeWidth={1.2}
                          className="animate-nm-mine-led"
                        />
                      </g>
                    );
                  }
                )}

                {/* Bidirectional Wormhole Rifts (Dual Counter-Rotating Portals + Curved Spacetime Tether) */}
                {(Array.isArray(noMercyState.wormholes) ? noMercyState.wormholes : []).map(
                  (wh) => {
                    if (!wh) return null;
                    const cA = MAIN_TRACK[wh.entryIdx];
                    const cB = MAIN_TRACK[wh.exitIdx];
                    if (!cA || !cB) return null;
                    const ax = (cA[1] + 0.5) * CELL;
                    const ay = (cA[0] + 0.5) * CELL;
                    const bx = (cB[1] + 0.5) * CELL;
                    const by = (cB[0] + 0.5) * CELL;
                    const midX = (ax + bx) / 2;
                    const midY = (ay + by) / 2;
                    const dx = bx - ax;
                    const dy = by - ay;
                    const dist = Math.hypot(dx, dy) || 1;
                    const lift = Math.min(58, dist * 0.28);
                    const ctrlX = midX + (-dy / dist) * lift;
                    const ctrlY = midY + (dx / dist) * lift;
                    const pathD = `M ${ax} ${ay} Q ${ctrlX} ${ctrlY} ${bx} ${by}`;
                    const ownerMeta = PLAYER_COLOR_META[wh.ownerColor] || PLAYER_COLOR_META.blue;

                    return (
                      <g key={wh.id} className="pointer-events-none">
                        {/* Soft cosmic glow tether */}
                        <path
                          d={pathD}
                          fill="none"
                          stroke="rgba(139, 92, 246, 0.34)"
                          strokeWidth={7}
                          strokeLinecap="round"
                        />
                        {/* Animated flowing spacetime energy strand */}
                        <path
                          d={pathD}
                          fill="none"
                          stroke="#22D3EE"
                          strokeWidth={2.5}
                          strokeDasharray="7 5"
                          strokeLinecap="round"
                          className="animate-nm-tether-flow"
                        />
                        {[
                          { x: ax, y: ay, tag: 'A', ring: '#22D3EE', rim: '#8B5CF6' },
                          { x: bx, y: by, tag: 'B', ring: '#F472B6', rim: '#A855F7' },
                        ].map((portal) => (
                          <g
                            key={`${wh.id}-${portal.tag}`}
                            transform={`translate(${portal.x}, ${portal.y})`}
                          >
                            <circle
                              cx={0}
                              cy={0}
                              r={17.5}
                              fill="rgba(76, 29, 149, 0.38)"
                              stroke={portal.rim}
                              strokeWidth={2.4}
                              strokeDasharray="7 4"
                              className="animate-nm-portal-spin"
                            />
                            <circle
                              cx={0}
                              cy={0}
                              r={12.5}
                              fill="#0F172A"
                              stroke={portal.ring}
                              strokeWidth={2.2}
                              strokeDasharray="5 3"
                              className="animate-nm-portal-spin-rev"
                            />
                            <circle cx={0} cy={0} r={7.2} fill="#1E1B4B" />
                            <text
                              x={0}
                              y={3.2}
                              textAnchor="middle"
                              fill="#E0F2FE"
                              fontSize="9.5"
                              fontWeight="900"
                              fontFamily="Outfit, system-ui, sans-serif"
                            >
                              ⇄
                            </text>
                            <circle
                              cx={13}
                              cy={-13}
                              r={6.8}
                              fill={ownerMeta.fill}
                              stroke="#0F172A"
                              strokeWidth={1.3}
                            />
                            <text
                              x={13}
                              y={-10}
                              textAnchor="middle"
                              fill="#FFFFFF"
                              fontSize="8"
                              fontWeight="900"
                            >
                              {wh.turnsRemaining}
                            </text>
                          </g>
                        ))}
                      </g>
                    );
                  }
                )}

              </g>
            )}

            {/* Iconic Glossy Metallic Teardrop Pin Ludo Tokens (animated directly via DOM refs at 60/120fps) */}
            {positionedTokens.map((token) => {
              const key = tokenKey(token.color, token.tokenIndex);
              const meta = PLAYER_COLOR_META[token.color];
              const x = (token.col + 0.5 + token.offsetX) * CELL;
              const y = (token.row + 0.5 + token.offsetY) * CELL;

              const isTileTargeting = Boolean(
                activeTargeting &&
                  (activeTargeting.stage === 'pick_track_tile' ||
                    activeTargeting.stage === 'pick_wormhole_start' ||
                    activeTargeting.stage === 'pick_wormhole_end')
              );
              const isPinTargeting = Boolean(
                activeTargeting &&
                  (activeTargeting.stage === 'pick_own_pin' ||
                    activeTargeting.stage === 'pick_enemy_pin')
              );

              const isOuterTrackPin = token.step >= 0 && token.step <= 50;
              const tokenGlobalIdx = getGlobalTrackIndex(token.color, token.step);
              const isPinOnSafeSquare =
                tokenGlobalIdx !== null && SAFE_TRACK_INDICES.has(tokenGlobalIdx);
              const ownSwapGlobalIdx =
                activeTargeting?.powerId === 'pin_swap' &&
                activeTargeting.stage === 'pick_enemy_pin' &&
                activeTargeting.ownTokenIdx !== undefined
                  ? getGlobalTrackIndex(
                      currentTurnColor,
                      tokens[currentTurnColor]?.[activeTargeting.ownTokenIdx] ?? -1
                    )
                  : null;
              const isSameTileAsOwnSwap =
                ownSwapGlobalIdx !== null &&
                tokenGlobalIdx !== null &&
                ownSwapGlobalIdx === tokenGlobalIdx;
              const isSelectedOwnSwapPin = Boolean(
                activeTargeting?.powerId === 'pin_swap' &&
                  activeTargeting.stage === 'pick_enemy_pin' &&
                  token.color === currentTurnColor &&
                  token.tokenIndex === activeTargeting.ownTokenIdx
              );
              const isEnemyTargetPin = Boolean(
                activeTargeting?.stage === 'pick_enemy_pin' &&
                  !areTeammates(currentTurnColor, token.color, teamMode) &&
                  isOuterTrackPin &&
                  !isPinOnSafeSquare &&
                  !isSameTileAsOwnSwap &&
                  !noMercyState?.eliminated?.[token.color]
              );
              const isEnemySafeProtectedDuringTarget = Boolean(
                activeTargeting?.stage === 'pick_enemy_pin' &&
                  !areTeammates(currentTurnColor, token.color, teamMode) &&
                  isOuterTrackPin &&
                  isPinOnSafeSquare &&
                  !noMercyState?.eliminated?.[token.color]
              );
              const isOwnSwapTargetPin = Boolean(
                activeTargeting?.stage === 'pick_own_pin' &&
                  token.color === currentTurnColor &&
                  isOuterTrackPin
              );
              const isPowerTargetable = isEnemyTargetPin || isOwnSwapTargetPin;
              const isPinClickable = isTileTargeting
                ? false
                : isPinTargeting
                  ? isPowerTargetable
                  : token.isMovable;
              const tokenOpacity = isTileTargeting
                ? 0.58
                : isPinTargeting && !isPowerTargetable && !isSelectedOwnSwapPin
                  ? 0.34
                  : 1;

              const tokenFrozen = Boolean(
                noMercyState && (noMercyState.frozenTurns?.[token.color] || 0) > 0 && isOuterTrackPin
              );
              const hasShieldBuff = Boolean(
                noMercyState && (noMercyState.shields?.[token.color] || 0) > 0 && isOuterTrackPin
              );
              const hasDodgeBuff = Boolean(
                noMercyState && (noMercyState.dodges?.[token.color] || 0) > 0 && isOuterTrackPin
              );
              const activePinTrailGuard = isOuterTrackPin
                ? (noMercyState?.trailGuards || []).find(
                    (tg) => tg.ownerColor === token.color && tg.tokenIdx === token.tokenIndex
                  )
                : undefined;

              const ensureHandle = (): TokenDomHandle => {
                let h = tokenDomRefs.current.get(key);
                if (!h) {
                  h = { root: null, lift: null, shadow: null, baseRing: null };
                  tokenDomRefs.current.set(key, h);
                }
                return h;
              };

              return (
                <g
                  key={key}
                  ref={(el) => {
                    ensureHandle().root = el;
                  }}
                  transform={`translate(${x}, ${y}) scale(${token.scale})`}
                  style={{
                    cursor: isPinClickable ? 'pointer' : 'default',
                    pointerEvents:
                      isTileTargeting || (isPinTargeting && !isPowerTargetable)
                        ? 'none'
                        : 'auto',
                    opacity: tokenOpacity,
                    transition: 'opacity 140ms ease',
                  }}
                  onClick={() => {
                    if (isPowerTargetable && onNoMercyPinSelect) {
                      onNoMercyPinSelect(token.color, token.tokenIndex);
                      return;
                    }
                    if (!activeTargeting && token.isMovable) {
                      setHoveredTokenIdx(null);
                      onSelectToken(token.tokenIndex);
                    }
                  }}
                  onMouseEnter={(e) => {
                    // Skip hover path preview on touch-emulated mouse events to avoid sticky previews on mobile
                    if (
                      !activeTargeting &&
                      token.isMovable &&
                      typeof window !== 'undefined' &&
                      !window.matchMedia('(pointer: coarse)').matches &&
                      (e.nativeEvent as PointerEvent | MouseEvent).detail === 0
                    ) {
                      setHoveredTokenIdx(token.tokenIndex);
                    }
                  }}
                  onMouseLeave={() => {
                    if (hoveredTokenIdx === token.tokenIndex) setHoveredTokenIdx(null);
                  }}
                  onFocus={() => {
                    if (!activeTargeting && token.isMovable) setHoveredTokenIdx(token.tokenIndex);
                  }}
                  onBlur={() => {
                    if (hoveredTokenIdx === token.tokenIndex) setHoveredTokenIdx(null);
                  }}
                  role={isPinClickable ? 'button' : undefined}
                  tabIndex={isPinClickable ? 0 : undefined}
                  aria-label={`${meta.label} pawn ${token.tokenIndex + 1}${
                    isPowerTargetable
                      ? ' (tap to target power)'
                      : token.isMovable
                        ? ' (tap to move)'
                        : ''
                  }`}
                  onKeyDown={(e: React.KeyboardEvent) => {
                    if (!isPinClickable) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (isPowerTargetable && onNoMercyPinSelect) {
                        onNoMercyPinSelect(token.color, token.tokenIndex);
                        return;
                      }
                      if (!activeTargeting && token.isMovable) {
                        setHoveredTokenIdx(null);
                        onSelectToken(token.tokenIndex);
                      }
                    }
                  }}
                >
                  {isPinClickable && (
                    <circle
                      cx={0}
                      cy={-10}
                      r={isPowerTargetable ? 34 : 29}
                      fill="transparent"
                    />
                  )}

                  {isSelectedOwnSwapPin && (
                    <g className="pointer-events-none">
                      <circle
                        cx={0}
                        cy={-14}
                        r={24}
                        fill="rgba(217,70,239,0.22)"
                        stroke="#E879F9"
                        strokeWidth={3}
                      />
                      <rect
                        x={-20}
                        y={-47}
                        width={40}
                        height={14}
                        rx={7}
                        fill="#86198F"
                        stroke="#FFFFFF"
                        strokeWidth={1.4}
                      />
                      <text
                        x={0}
                        y={-37.5}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="8"
                        fontWeight="900"
                      >
                        YOURS
                      </text>
                    </g>
                  )}

                  {isEnemySafeProtectedDuringTarget && (
                    <g className="pointer-events-none">
                      <circle
                        cx={0}
                        cy={-14}
                        r={21}
                        fill="rgba(250,204,21,0.16)"
                        stroke="#FACC15"
                        strokeWidth={2.2}
                        strokeDasharray="3 3"
                      />
                    </g>
                  )}

                  {isPowerTargetable && (
                    <g className="animate-nm-reticle">
                      <circle
                        cx={0}
                        cy={-14}
                        r={26}
                        fill={
                          isEnemyTargetPin
                            ? 'rgba(244,63,94,0.26)'
                            : activeTargeting?.powerId === 'dont_follow'
                              ? 'rgba(16,185,129,0.28)'
                              : 'rgba(217,70,239,0.26)'
                        }
                        stroke={
                          isEnemyTargetPin
                            ? '#F43F5E'
                            : activeTargeting?.powerId === 'dont_follow'
                              ? '#10B981'
                              : '#E879F9'
                        }
                        strokeWidth={3.2}
                        strokeDasharray="5 3"
                      />
                      <line x1={-30} y1={-14} x2={-19} y2={-14} stroke="#FFFFFF" strokeWidth={2.4} />
                      <line x1={19} y1={-14} x2={30} y2={-14} stroke="#FFFFFF" strokeWidth={2.4} />
                    </g>
                  )}

                  {token.isMovable && !activeTargeting && (
                    <g transform="translate(0, 8)">
                      <ellipse
                        cx={0}
                        cy={0}
                        rx={20}
                        ry={13}
                        fill="rgba(255, 212, 38, 0.36)"
                        stroke="#FF9900"
                        strokeWidth={3.4}
                        className="animate-token-ready"
                      />
                    </g>
                  )}

                  <ellipse
                    ref={(el) => {
                      ensureHandle().shadow = el;
                    }}
                    cx={0}
                    cy={10.5}
                    rx={14.5}
                    ry={6.2}
                    fill="rgba(12, 20, 45, 0.42)"
                  />

                  <ellipse
                    ref={(el) => {
                      ensureHandle().baseRing = el;
                    }}
                    cx={0}
                    cy={8.5}
                    rx={12.2}
                    ry={5.4}
                    fill="none"
                    stroke={meta.dark}
                    strokeWidth={2.4}
                    style={{ opacity: 0.75 }}
                  />

                  <g
                    ref={(el) => {
                      ensureHandle().lift = el;
                    }}
                    transform="translate(0, 0)"
                  >
                    <g
                      className={
                        token.isMovable && !activeTargeting ? 'animate-pawn-ready' : undefined
                      }
                    >
                      {token.isMovable && !activeTargeting && (
                        <g transform="translate(0, -40)" className="animate-turn-drop">
                          <path
                            d="M -7 -7 L 7 -7 L 0 2.5 Z"
                            fill="#FFE033"
                            stroke="#8A4B00"
                            strokeWidth={1.8}
                            strokeLinejoin="round"
                          />
                        </g>
                      )}

                      <path
                        d="M 0 9.5 C -4.8 2.2 -15.6 -6.8 -15.6 -16.4 C -15.6 -25.4 -8.6 -32.2 0 -32.2 C 8.6 -32.2 15.6 -25.4 15.6 -16.4 C 15.6 -6.8 4.8 2.2 0 9.5 Z"
                        fill="url(#pin-shell-metal)"
                        stroke="#111827"
                        strokeWidth={2.3}
                        strokeLinejoin="round"
                      />

                      <path
                        d="M 0 5.5 C -3.6 -0.8 -12.6 -8.4 -12.6 -16.4 C -12.6 -23.6 -6.9 -29.2 0 -29.2 C 6.9 -29.2 12.6 -23.6 12.6 -16.4 C 12.6 -8.4 3.6 -0.8 0 5.5 Z"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth={1.6}
                      />

                      <circle
                        cx={0}
                        cy={-16.6}
                        r={9.8}
                        fill={`url(#pin-jewel-${token.color})`}
                        stroke={meta.dark}
                        strokeWidth={1.8}
                      />

                      <PinSkinEmblem
                        pinSkinId={seatCosmetics?.[token.color]?.pinSkin}
                        cx={0}
                        cy={-16.6}
                      />

                      {(!FEATURE_FLAGS.HERO_FX_PHASE_1 ||
                        !seatCosmetics?.[token.color]?.pinSkin ||
                        seatCosmetics?.[token.color]?.pinSkin === 'pin_classic') && (
                        <ellipse
                          cx={-3.3}
                          cy={-20.1}
                          rx={3.4}
                          ry={2}
                          transform="rotate(-30 -3.3 -20.1)"
                          fill="#FFFFFF"
                          opacity={0.94}
                        />
                      )}

                      {(hasShieldBuff || hasDodgeBuff) && (
                        <circle
                          cx={0}
                          cy={-16.6}
                          r={17}
                          fill="none"
                          stroke={hasDodgeBuff ? '#2DD4BF' : '#38BDF8'}
                          strokeWidth={2.4}
                          strokeDasharray={hasDodgeBuff ? '4 3' : undefined}
                        />
                      )}
                      {activePinTrailGuard && (
                        <g className="pointer-events-none">
                          <circle
                            cx={0}
                            cy={-16.6}
                            r={19}
                            fill="rgba(16,185,129,0.14)"
                            stroke="#10B981"
                            strokeWidth={2.6}
                            strokeDasharray="5 3"
                            className="animate-nm-portal-spin"
                          />
                          <circle
                            cx={13}
                            cy={-30}
                            r={7}
                            fill="#059669"
                            stroke="#ECFDF5"
                            strokeWidth={1.4}
                          />
                          <text
                            x={13}
                            y={-27}
                            textAnchor="middle"
                            fill="#FFFFFF"
                            fontSize="8.5"
                            fontWeight="900"
                          >
                            {activePinTrailGuard.rollsRemaining > 0
                              ? activePinTrailGuard.rollsRemaining
                              : '★'}
                          </text>
                        </g>
                      )}
                      {tokenFrozen && (
                        <polygon
                          points="0,-34 15,-16 0,2 -15,-16"
                          fill="rgba(56,189,248,0.28)"
                          stroke="#67E8F9"
                          strokeWidth={2}
                        />
                      )}

                      {token.isRetreating && (
                        <circle
                          cx={0}
                          cy={-16.6}
                          r={13.8}
                          fill="none"
                          stroke="#FFE033"
                          strokeWidth={2.5}
                          strokeDasharray="4 3"
                        />
                      )}
                    </g>
                  </g>
                </g>
              );
            })}

            {/* TOP-LAYER Interactive Track Tile Targeting (renders ABOVE all pins so crowded pins NEVER block taps!) */}
            {noMercyState &&
              activeTargeting?.stage === 'pick_track_tile' &&
              onNoMercyTrackSelect && (
                <g>
                  {MAIN_TRACK.map(([r, c], idx) => {
                    const requiresNonSafe =
                      activeTargeting.powerId === 'blocker_wall' ||
                      activeTargeting.powerId === 'landmine_trap';
                    if (requiresNonSafe && SAFE_TRACK_INDICES.has(idx)) return null;
                    const cx = (c + 0.5) * CELL;
                    const cy = (r + 0.5) * CELL;
                    const isMine = activeTargeting.powerId === 'landmine_trap';
                    const isGrenade = activeTargeting.powerId === 'cluster_grenade';
                    const isHovered = hoveredTrackIdx === idx;
                    const inGrenadeSplash =
                      isGrenade &&
                      hoveredTrackIdx !== null &&
                      Math.min(
                        (idx - hoveredTrackIdx + 52) % 52,
                        (hoveredTrackIdx - idx + 52) % 52
                      ) <= 2;
                    return (
                      <g
                        key={`nm-target-tile-${idx}`}
                        transform={`translate(${cx}, ${cy})`}
                        style={{ cursor: 'pointer' }}
                        onClick={() => onNoMercyTrackSelect(idx)}
                        onMouseEnter={() => setHoveredTrackIdx(idx)}
                        onMouseLeave={() =>
                          setHoveredTrackIdx((prev) => (prev === idx ? null : prev))
                        }
                      >
                        {/* Full 40x40 square touch hit area */}
                        <rect x={-20} y={-20} width={40} height={40} fill="transparent" />
                        <rect
                          x={-18}
                          y={-18}
                          width={36}
                          height={36}
                          rx={7}
                          fill={
                            inGrenadeSplash
                              ? 'rgba(249,115,22,0.44)'
                              : isHovered
                                ? isMine
                                  ? 'rgba(244,63,94,0.44)'
                                  : isGrenade
                                    ? 'rgba(249,115,22,0.42)'
                                    : 'rgba(56,189,248,0.42)'
                                : isMine
                                  ? 'rgba(244,63,94,0.22)'
                                  : isGrenade
                                    ? 'rgba(249,115,22,0.22)'
                                    : 'rgba(56,189,248,0.22)'
                          }
                          stroke={
                            inGrenadeSplash || isHovered
                              ? '#FFFFFF'
                              : isMine
                                ? '#F43F5E'
                                : isGrenade
                                  ? '#F97316'
                                  : '#38BDF8'
                          }
                          strokeWidth={inGrenadeSplash || isHovered ? 2.6 : 2}
                          strokeDasharray={inGrenadeSplash || isHovered ? undefined : '4 3'}
                          className="animate-nm-reticle"
                        />
                        {isMine && (
                          <circle cx={0} cy={0} r={4.5} fill="#FF2A55" stroke="#FEF08A" strokeWidth={1.3} />
                        )}
                      </g>
                    );
                  })}
                </g>
              )}

            {/* TOP-LAYER Interactive 2-Step Wormhole Placement (renders ABOVE all pins!) */}
            {noMercyState &&
              (activeTargeting?.stage === 'pick_wormhole_start' ||
                activeTargeting?.stage === 'pick_wormhole_end') &&
              onNoMercyTrackSelect && (
                <g>
                  {/* Render anchored Portal A & live hover tether during Step 2 */}
                  {activeTargeting.stage === 'pick_wormhole_end' &&
                    activeTargeting.wormholeStartIdx !== undefined &&
                    MAIN_TRACK[activeTargeting.wormholeStartIdx] && (() => {
                      const [sr, sc] = MAIN_TRACK[activeTargeting.wormholeStartIdx];
                      const sx = (sc + 0.5) * CELL;
                      const sy = (sr + 0.5) * CELL;
                      const hoverCoord =
                        hoveredTrackIdx !== null &&
                        hoveredTrackIdx !== activeTargeting.wormholeStartIdx
                          ? MAIN_TRACK[hoveredTrackIdx]
                          : null;
                      return (
                        <g className="pointer-events-none">
                          {hoverCoord && (() => {
                            const hx = (hoverCoord[1] + 0.5) * CELL;
                            const hy = (hoverCoord[0] + 0.5) * CELL;
                            const mx = (sx + hx) / 2;
                            const my = (sy + hy) / 2;
                            const ddx = hx - sx;
                            const ddy = hy - sy;
                            const dd = Math.hypot(ddx, ddy) || 1;
                            const lft = Math.min(54, dd * 0.25);
                            const cx0 = mx + (-ddy / dd) * lft;
                            const cy0 = my + (ddx / dd) * lft;
                            return (
                              <path
                                d={`M ${sx} ${sy} Q ${cx0} ${cy0} ${hx} ${hy}`}
                                fill="none"
                                stroke="#22D3EE"
                                strokeWidth={3.8}
                                strokeDasharray="7 5"
                                strokeLinecap="round"
                                className="animate-nm-tether-flow"
                              />
                            );
                          })()}
                          <g transform={`translate(${sx}, ${sy})`}>
                            <circle
                              cx={0}
                              cy={0}
                              r={19}
                              fill="rgba(139,92,246,0.48)"
                              stroke="#22D3EE"
                              strokeWidth={2.8}
                              strokeDasharray="6 4"
                              className="animate-nm-portal-spin"
                            />
                            <circle cx={0} cy={0} r={10} fill="#1E1B4B" stroke="#E9D5FF" strokeWidth={2} />
                            <text
                              x={0}
                              y={3.5}
                              textAnchor="middle"
                              fill="#FFFFFF"
                              fontSize="9.5"
                              fontWeight="900"
                            >
                              A
                            </text>
                          </g>
                        </g>
                      );
                    })()}

                  {MAIN_TRACK.map(([r, c], idx) => {
                    if (SAFE_TRACK_INDICES.has(idx)) return null;
                    if (
                      activeTargeting.stage === 'pick_wormhole_end' &&
                      idx === activeTargeting.wormholeStartIdx
                    ) {
                      return null;
                    }
                    const cx = (c + 0.5) * CELL;
                    const cy = (r + 0.5) * CELL;
                    const isEndStep = activeTargeting.stage === 'pick_wormhole_end';
                    const isHovered = hoveredTrackIdx === idx;
                    return (
                      <g
                        key={`nm-wh-tile-${idx}`}
                        transform={`translate(${cx}, ${cy})`}
                        style={{ cursor: 'pointer' }}
                        onClick={() => onNoMercyTrackSelect(idx)}
                        onMouseEnter={() => setHoveredTrackIdx(idx)}
                        onMouseLeave={() =>
                          setHoveredTrackIdx((prev) => (prev === idx ? null : prev))
                        }
                      >
                        <rect x={-20} y={-20} width={40} height={40} fill="transparent" />
                        <rect
                          x={-18}
                          y={-18}
                          width={36}
                          height={36}
                          rx={9}
                          fill={
                            isHovered
                              ? isEndStep
                                ? 'rgba(34,211,238,0.44)'
                                : 'rgba(139,92,246,0.44)'
                              : isEndStep
                                ? 'rgba(34,211,238,0.22)'
                                : 'rgba(139,92,246,0.22)'
                          }
                          stroke={isHovered ? '#FFFFFF' : isEndStep ? '#22D3EE' : '#A855F7'}
                          strokeWidth={isHovered ? 2.6 : 2.1}
                          strokeDasharray={isHovered ? undefined : '5 3'}
                          className="animate-nm-reticle"
                        />
                        <circle
                          cx={0}
                          cy={0}
                          r={4.2}
                          fill={isEndStep ? '#22D3EE' : '#C084FC'}
                        />
                      </g>
                    );
                  })}
                </g>
              )}

          </svg>
          {nmFxActive && <NoMercyBoardFx key={String(nmFxActive.id)} fx={nmFxActive} />}
          {FEATURE_FLAGS.HERO_FX_PHASE_1 && (
            <HeroFxCanvasOverlay ref={fxCanvasRef} logicalWidth={600} logicalHeight={600} />
          )}
        </div>
      </div>
    </div>
  );
});
