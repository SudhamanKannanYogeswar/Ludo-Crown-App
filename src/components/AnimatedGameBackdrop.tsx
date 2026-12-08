import React from 'react';
import { FEATURE_FLAGS } from '../config/featureFlags';
import { getBackdropThemeById } from '../data/catalog';

interface AnimatedGameBackdropProps {
  backdropThemeId?: string;
  noMercyMode?: boolean;
  /** Freeze heavy ambient animations during active board gameplay so 100% of GPU budget goes to 60fps pawn & dice FX */
  paused?: boolean;
}

/**
 * Luminous AAA Casual-Game Backdrop
 * Uses pure radial gradients (zero expensive CSS blur filters) and automatically pauses
 * continuous background animations while an active Ludo match is on screen.
 */
export const AnimatedGameBackdrop = React.memo(function AnimatedGameBackdrop({
  backdropThemeId = 'backdrop_sky',
  noMercyMode = false,
  paused = false,
}: AnimatedGameBackdropProps) {
  const theme = getBackdropThemeById(backdropThemeId);
  const useV2LobbyAtmosphere = FEATURE_FLAGS.LOBBY_V2_VISUAL_OVERHAUL && !paused;
  const isV2NoMercy = useV2LobbyAtmosphere && noMercyMode;
  const isV2ClassicDefault =
    useV2LobbyAtmosphere && !noMercyMode && backdropThemeId === 'backdrop_sky';

  const isDark = isV2NoMercy ? true : Boolean(theme.isDark);
  const canvasBg = isV2NoMercy
    ? 'linear-gradient(165deg, #0F172A 0%, #3B0764 42%, #881337 100%)'
    : isV2ClassicDefault
      ? 'linear-gradient(165deg, #0284C7 0%, #0EA5E9 36%, #38BDF8 74%, #BAE6FD 100%)'
      : theme.canvasGradient;
  const bloomColors = isV2NoMercy
    ? ['rgba(244, 63, 94, 0.55)', 'rgba(251, 191, 36, 0.4)', 'rgba(139, 92, 246, 0.45)', 'rgba(225, 29, 72, 0.5)']
    : isV2ClassicDefault
      ? ['rgba(254, 240, 138, 0.52)', 'rgba(56, 189, 248, 0.45)', 'rgba(16, 185, 129, 0.35)', 'rgba(250, 204, 21, 0.35)']
      : theme.bloomColors;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none transition-[background] duration-300"
      style={{
        background: canvasBg,
        contain: 'strict',
      }}
    >
      {/* Radial burst rays — rotates smoothly in menus, held static during active gameplay to save GPU fill-rate */}
      <div
        className={`absolute -top-[35vmax] left-1/2 -translate-x-1/2 w-[115vmax] h-[115vmax] ${
          paused ? '' : 'animate-sun-spin'
        } ${isDark ? 'opacity-[0.18]' : 'opacity-[0.26]'}`}
        style={{
          background: `repeating-conic-gradient(from 0deg, ${theme.rayColor} 0deg 12deg, transparent 12deg 24deg)`,
          willChange: paused ? 'auto' : 'transform',
        }}
      />

      {/* Crisp comic halftone tabletop dot grid */}
      <div
        className={`absolute inset-0 ${isDark ? 'opacity-25' : 'opacity-45'}`}
        style={{
          backgroundImage: `radial-gradient(${theme.dotColor} 1.15px, transparent 1.15px)`,
          backgroundSize: '22px 22px',
        }}
      />

      {/* Soft 4-color ambient corner glows — pure radial gradients (zero GPU blur-filter overdraw) */}
      <div
        className={`absolute -top-28 -left-28 w-[26rem] h-[26rem] rounded-full ${
          isDark ? 'opacity-38' : 'opacity-52'
        }`}
        style={{
          background: `radial-gradient(circle, ${bloomColors[0]} 0%, transparent 68%)`,
        }}
      />
      <div
        className={`absolute -top-24 -right-28 w-[26rem] h-[26rem] rounded-full ${
          isDark ? 'opacity-34' : 'opacity-52'
        }`}
        style={{
          background: `radial-gradient(circle, ${bloomColors[1]} 0%, transparent 68%)`,
        }}
      />
      <div
        className={`absolute -bottom-28 -left-24 w-[26rem] h-[26rem] rounded-full ${
          isDark ? 'opacity-28' : 'opacity-40'
        }`}
        style={{
          background: `radial-gradient(circle, ${bloomColors[2]} 0%, transparent 68%)`,
        }}
      />
      <div
        className={`absolute -bottom-28 -right-24 w-[26rem] h-[26rem] rounded-full ${
          isDark ? 'opacity-34' : 'opacity-44'
        }`}
        style={{
          background: `radial-gradient(circle, ${bloomColors[3]} 0%, transparent 68%)`,
        }}
      />

      {/* Floating Animated Graphic Overlays — replaced by FallingDiceAndStickers when AMBIENT_STICKERS_AND_DICE is enabled to avoid clutter */}
      {!paused && !FEATURE_FLAGS.AMBIENT_STICKERS_AND_DICE && (
        <>
          {/* Top-left floating glossy die */}
          <svg
            viewBox="0 0 64 64"
            className={`absolute top-[11%] left-[3%] w-12 h-12 sm:w-14 sm:h-14 animate-float-drift ${
              isDark ? 'opacity-[0.42]' : 'opacity-[0.34]'
            }`}
          >
            <rect
              x="6"
              y="6"
              width="52"
              height="52"
              rx="14"
              fill={theme.diePrimaryFill}
              stroke={theme.diePrimaryStroke}
              strokeWidth="3.5"
            />
            <circle cx="22" cy="22" r="4.5" fill={theme.diePrimaryPip} />
            <circle cx="42" cy="22" r="4.5" fill={theme.diePrimaryPip} />
            <circle cx="32" cy="32" r="4.8" fill="#FF2E54" />
            <circle cx="22" cy="42" r="4.5" fill={theme.diePrimaryPip} />
            <circle cx="42" cy="42" r="4.5" fill={theme.diePrimaryPip} />
          </svg>

          {/* Top-right floating golden star */}
          <svg
            viewBox="0 0 48 48"
            className={`absolute top-[13%] right-[5%] w-10 h-10 sm:w-12 sm:h-12 animate-sparkle ${
              isDark ? 'opacity-75' : 'opacity-60'
            }`}
          >
            <path
              d="M24 2 L29.5 18.5 L46 24 L29.5 29.5 L24 46 L18.5 29.5 L2 24 L18.5 18.5 Z"
              fill={theme.starFill}
              stroke={theme.starStroke}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>

          {/* Mid-left floating Red Ludo pawn */}
          <svg
            viewBox="0 0 64 76"
            className={`hidden sm:block absolute top-[46%] left-[2.5%] w-11 h-13 animate-float-drift-alt ${
              isDark ? 'opacity-[0.36]' : 'opacity-[0.28]'
            }`}
          >
            <circle cx="32" cy="20" r="14" fill="#FF2E54" stroke="#111827" strokeWidth="3" />
            <path
              d="M15 62 C17 42, 47 42, 49 62 Z"
              fill="#FF2E54"
              stroke="#111827"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <ellipse cx="32" cy="64" rx="20" ry="6" fill="#E11D48" stroke="#111827" strokeWidth="3" />
          </svg>

          {/* Mid-right floating Emerald Ludo pawn */}
          <svg
            viewBox="0 0 64 76"
            className={`hidden sm:block absolute top-[52%] right-[3%] w-11 h-13 animate-float-drift ${
              isDark ? 'opacity-[0.36]' : 'opacity-[0.28]'
            }`}
            style={{ animationDelay: '1.4s' }}
          >
            <circle cx="32" cy="20" r="14" fill="#10E587" stroke="#111827" strokeWidth="3" />
            <path
              d="M15 62 C17 42, 47 42, 49 62 Z"
              fill="#10E587"
              stroke="#111827"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <ellipse cx="32" cy="64" rx="20" ry="6" fill="#059669" stroke="#111827" strokeWidth="3" />
          </svg>

          {/* Bottom-left twinkling accent star */}
          <svg
            viewBox="0 0 48 48"
            className={`absolute bottom-[14%] left-[6%] w-8 h-8 animate-sparkle ${
              isDark ? 'opacity-70' : 'opacity-55'
            }`}
            style={{ animationDelay: '1.1s' }}
          >
            <path
              d="M24 3 L28.8 19.2 L45 24 L28.8 28.8 L24 45 L19.2 28.8 L3 24 L19.2 19.2 Z"
              fill={theme.starAltFill}
              stroke={theme.starAltStroke}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>

          {/* Bottom-right floating sunny gold die */}
          <svg
            viewBox="0 0 64 64"
            className={`absolute bottom-[13%] right-[4%] w-11 h-11 sm:w-13 sm:h-13 animate-float-drift-alt ${
              isDark ? 'opacity-[0.42]' : 'opacity-[0.34]'
            }`}
            style={{ animationDelay: '0.8s' }}
          >
            <rect
              x="6"
              y="6"
              width="52"
              height="52"
              rx="14"
              fill={theme.dieSecondaryFill}
              stroke={theme.dieSecondaryStroke}
              strokeWidth="3.5"
            />
            <circle cx="22" cy="20" r="4.2" fill="#111827" />
            <circle cx="42" cy="20" r="4.2" fill="#111827" />
            <circle cx="22" cy="32" r="4.2" fill="#111827" />
            <circle cx="42" cy="32" r="4.2" fill="#111827" />
            <circle cx="22" cy="44" r="4.2" fill="#111827" />
            <circle cx="42" cy="44" r="4.2" fill="#111827" />
          </svg>
        </>
      )}
    </div>
  );
});
