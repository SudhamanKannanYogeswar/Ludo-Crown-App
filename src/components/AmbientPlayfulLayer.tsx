import React from 'react';
import { FEATURE_FLAGS } from '../config/featureFlags';

export type StickerId =
  | 'bunny'
  | 'crown'
  | 'flame'
  | 'ninja'
  | 'robot'
  | 'shark'
  | 'viking'
  | 'ice'
  | 'rocket'
  | 'oneUp'
  | 'bolt'
  | 'bomb'
  | 'coin'
  | 'star'
  | 'astro'
  | 'ufo';

const STICKER_SRC: Record<StickerId, string> = {
  bunny: '/assets/stickers/chibi_bunny.png',
  crown: '/assets/stickers/chibi_crown.png',
  flame: '/assets/stickers/chibi_flame.png',
  ninja: '/assets/stickers/chibi_ninja.png',
  robot: '/assets/stickers/chibi_robot.png',
  shark: '/assets/stickers/chibi_shark.png',
  viking: '/assets/stickers/chibi_viking.png',
  ice: '/assets/stickers/cute_ice.png',
  rocket: '/assets/stickers/cute_rocket.png',
  oneUp: '/assets/stickers/retro_1up.png',
  bolt: '/assets/stickers/retro_bolt.png',
  bomb: '/assets/stickers/retro_bomb.png',
  coin: '/assets/stickers/retro_coin.png',
  star: '/assets/stickers/retro_star.png',
  astro: '/assets/stickers/space_astro.png',
  ufo: '/assets/stickers/space_ufo.png',
};

function FallingVectorDie({
  face,
  fill,
  pipColor,
  accentPip,
  className,
}: {
  face: 1 | 2 | 3 | 4 | 5 | 6;
  fill: string;
  pipColor: string;
  accentPip: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect
        x="5"
        y="5"
        width="54"
        height="54"
        rx="14"
        fill={fill}
        stroke="#111827"
        strokeWidth="3.5"
      />
      <path
        d="M14 10 H50 C52 10 54 12 54 14 V19 H10 V14 C10 12 12 10 14 10 Z"
        fill="rgba(255,255,255,0.48)"
      />
      {face === 6 && (
        <>
          <circle cx="21" cy="19" r="4.3" fill={pipColor} />
          <circle cx="43" cy="19" r="4.3" fill={pipColor} />
          <circle cx="21" cy="32" r="4.3" fill={accentPip} />
          <circle cx="43" cy="32" r="4.3" fill={accentPip} />
          <circle cx="21" cy="45" r="4.3" fill={pipColor} />
          <circle cx="43" cy="45" r="4.3" fill={pipColor} />
        </>
      )}
      {face === 5 && (
        <>
          <circle cx="21" cy="21" r="4.3" fill={pipColor} />
          <circle cx="43" cy="21" r="4.3" fill={pipColor} />
          <circle cx="32" cy="32" r="4.8" fill={accentPip} />
          <circle cx="21" cy="43" r="4.3" fill={pipColor} />
          <circle cx="43" cy="43" r="4.3" fill={pipColor} />
        </>
      )}
      {face === 4 && (
        <>
          <circle cx="21" cy="21" r="4.5" fill={pipColor} />
          <circle cx="43" cy="21" r="4.5" fill={accentPip} />
          <circle cx="21" cy="43" r="4.5" fill={accentPip} />
          <circle cx="43" cy="43" r="4.5" fill={pipColor} />
        </>
      )}
      {face === 3 && (
        <>
          <circle cx="20" cy="20" r="4.6" fill={pipColor} />
          <circle cx="32" cy="32" r="4.8" fill={accentPip} />
          <circle cx="44" cy="44" r="4.6" fill={pipColor} />
        </>
      )}
      {face === 2 && (
        <>
          <circle cx="22" cy="22" r="5" fill={pipColor} />
          <circle cx="42" cy="42" r="5" fill={accentPip} />
        </>
      )}
      {face === 1 && <circle cx="32" cy="32" r="6.5" fill={accentPip} />}
    </svg>
  );
}

interface FallingDiceBackdropProps {
  paused?: boolean;
}

/**
 * Gentle tumbling Ludo dice in the background (strictly outer lanes, GPU transform-only).
 * Automatically pauses during live board gameplay so matches stay 60fps & distraction-free.
 */
export const FallingDiceBackdrop = React.memo(function FallingDiceBackdrop({
  paused = false,
}: FallingDiceBackdropProps) {
  if (!FEATURE_FLAGS.AMBIENT_STICKERS_AND_DICE || paused) return null;

  const diceLanes: Array<{
    id: string;
    left: string;
    duration: string;
    delay: string;
    sway: string;
    opacity: number;
    desktopOnly?: boolean;
    face: 1 | 2 | 3 | 4 | 5 | 6;
    fill: string;
    pipColor: string;
    accentPip: string;
    sizeClass: string;
  }> = [
    {
      id: 'die-1',
      left: '3%',
      duration: '18s',
      delay: '-3s',
      sway: '14px',
      opacity: 0.4,
      face: 6,
      fill: '#FFFFFF',
      pipColor: '#1D4ED8',
      accentPip: '#E11D48',
      sizeClass: 'w-8 h-8 sm:w-10 sm:h-10',
    },
    {
      id: 'die-2',
      left: '11%',
      duration: '24s',
      delay: '-13s',
      sway: '-16px',
      opacity: 0.34,
      desktopOnly: true,
      face: 4,
      fill: '#FEF9C3',
      pipColor: '#111827',
      accentPip: '#059669',
      sizeClass: 'w-8 h-8 sm:w-9 sm:h-9',
    },
    {
      id: 'die-3',
      left: '26%',
      duration: '27s',
      delay: '-19s',
      sway: '15px',
      opacity: 0.28,
      desktopOnly: true,
      face: 1,
      fill: '#FFFFFF',
      pipColor: '#111827',
      accentPip: '#E11D48',
      sizeClass: 'w-7 h-7 sm:w-8 sm:h-8',
    },
    {
      id: 'die-4',
      left: '74%',
      duration: '25s',
      delay: '-9s',
      sway: '-14px',
      opacity: 0.3,
      desktopOnly: true,
      face: 3,
      fill: '#E0F2FE',
      pipColor: '#1D4ED8',
      accentPip: '#F59E0B',
      sizeClass: 'w-7 h-7 sm:w-9 sm:h-9',
    },
    {
      id: 'die-5',
      left: '88%',
      duration: '20s',
      delay: '-6s',
      sway: '-12px',
      opacity: 0.38,
      face: 5,
      fill: '#FFF066',
      pipColor: '#111827',
      accentPip: '#E11D48',
      sizeClass: 'w-8 h-8 sm:w-10 sm:h-10',
    },
    {
      id: 'die-6',
      left: '93.5%',
      duration: '23s',
      delay: '-16s',
      sway: '12px',
      opacity: 0.34,
      face: 2,
      fill: '#FFFFFF',
      pipColor: '#059669',
      accentPip: '#2563EB',
      sizeClass: 'w-7 h-7 sm:w-9 sm:h-9',
    },
  ];

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      {diceLanes.map((lane) => (
        <div
          key={lane.id}
          className={`absolute top-0 animate-dice-cascade ${lane.desktopOnly ? 'hidden lg:block' : 'block'}`}
          style={
            {
              left: lane.left,
              animationDuration: lane.duration,
              animationDelay: lane.delay,
              '--cascade-sway': lane.sway,
              '--cascade-opacity': String(lane.opacity),
            } as React.CSSProperties
          }
        >
          <FallingVectorDie
            face={lane.face}
            fill={lane.fill}
            pipColor={lane.pipColor}
            accentPip={lane.accentPip}
            className={`${lane.sizeClass} drop-shadow-[0_3px_4px_rgba(15,23,42,0.16)]`}
          />
        </div>
      ))}
    </div>
  );
});

interface PerchedStickerProps {
  sticker: StickerId;
  /** Tailwind positioning classes relative to the host card (e.g. "-top-5 right-3") */
  className?: string;
  /** Resting tilt angle in degrees (e.g. -8, 10) so it looks playfully tucked on the edge */
  rotateDeg?: number;
  /** Gentle resting bob animation */
  bob?: boolean;
}

/**
 * Grounded cartoon sticker resting/peeking playfully on top of a card, table, or tile edge.
 * Strictly pointer-events-none so it never blocks taps or scrolls.
 */
export const PerchedSticker = React.memo(function PerchedSticker({
  sticker,
  className = '-top-5 right-3 w-10 h-10 sm:w-11 sm:h-11',
  rotateDeg = 0,
  bob = false,
}: PerchedStickerProps) {
  if (!FEATURE_FLAGS.AMBIENT_STICKERS_AND_DICE) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute z-20 ${className}`}
    >
      <img
        src={STICKER_SRC[sticker]}
        alt=""
        draggable={false}
        decoding="async"
        style={rotateDeg ? { transform: `rotate(${rotateDeg}deg)` } : undefined}
        className={`w-full h-full object-contain drop-shadow-[0_3px_4px_rgba(15,23,42,0.24)] ${
          bob ? 'animate-badge-bob' : ''
        }`}
      />
    </div>
  );
});
