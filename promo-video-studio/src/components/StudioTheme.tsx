import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont as loadOutfit } from '@remotion/google-fonts/Outfit';
import { loadFont as loadJakarta } from '@remotion/google-fonts/PlusJakartaSans';

const outfit = loadOutfit('normal', { weights: ['700', '800', '900'], subsets: ['latin'] });
const jakarta = loadJakarta('normal', { weights: ['600', '700', '800'], subsets: ['latin'] });

export const FONT_DISPLAY = outfit.fontFamily;
export const FONT_BODY = jakarta.fontFamily;

export interface StudioBackdropProps {
  mode?: 'sunlit' | 'chaos' | 'cobalt' | 'indigo' | 'gold';
  accentGlow?: string;
}

const BACKDROP_GRADIENTS: Record<NonNullable<StudioBackdropProps['mode']>, string> = {
  sunlit: 'linear-gradient(180deg, #DBEAFE 0%, #ECFEFF 45%, #FEF9C3 100%)',
  chaos: 'linear-gradient(180deg, #0B1120 0%, #24103B 46%, #450A1F 100%)',
  cobalt: 'linear-gradient(180deg, #0C1B3A 0%, #1E3A8A 52%, #0F172A 100%)',
  indigo: 'linear-gradient(180deg, #0F172A 0%, #312E81 52%, #1E1B4B 100%)',
  gold: 'linear-gradient(180deg, #1E1B4B 0%, #451A03 58%, #0F172A 100%)',
};

export const StudioBackdrop: React.FC<StudioBackdropProps> = ({
  mode = 'sunlit',
  accentGlow = 'rgba(250, 204, 21, 0.35)',
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;
  const isDark = mode !== 'sunlit';

  // Deterministic floating bokeh sparkles
  const particles = Array.from({ length: 18 }, (_, i) => {
    const x = ((i * 73 + 19) % 92) + 4;
    const baseY = ((i * 47 + 11) % 94) + 3;
    const y = (baseY - timeSec * (3.5 + (i % 4) * 1.4) + 120) % 110 - 5;
    const size = 8 + (i % 4) * 5;
    const opacity = isDark ? 0.22 + (i % 3) * 0.14 : 0.38 + (i % 3) * 0.15;
    const color =
      i % 3 === 0 ? '#FACC15' : i % 3 === 1 ? '#38BDF8' : '#FB7185';
    return { x, y, size, opacity, color, key: i };
  });

  return (
    <AbsoluteFill
      style={{
        background: BACKDROP_GRADIENTS[mode],
        overflow: 'hidden',
      }}
    >
      {/* Rotating studio sunburst beams */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '48%',
          width: 2400,
          height: 2400,
          transform: `translate(-50%, -50%) rotate(${timeSec * 8}deg)`,
          background: isDark
            ? 'repeating-conic-gradient(from 0deg, rgba(250,204,21,0.06) 0deg 11deg, transparent 11deg 22.5deg)'
            : 'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.45) 0deg 11deg, transparent 11deg 22.5deg)',
        }}
      />

      {/* Center hero ambient halo */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(circle at 50% 48%, ${accentGlow} 0%, transparent 62%)`,
        }}
      />

      {/* Tactile arcade dot grid */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: isDark
            ? 'radial-gradient(rgba(255,255,255,0.11) 2px, transparent 2px)'
            : 'radial-gradient(rgba(15,23,42,0.08) 2px, transparent 2px)',
          backgroundSize: '42px 42px',
          opacity: 0.75,
        }}
      />

      {/* Rising glowing particles */}
      {particles.map((p) => (
        <div
          key={p.key}
          style={{
            position: 'absolute',
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: p.size,
            height: p.size,
            borderRadius: 999,
            background: p.color,
            opacity: p.opacity,
            boxShadow: `0 0 ${p.size * 2}px ${p.color}`,
          }}
        />
      ))}

      {/* Subtle cinematic vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: isDark
            ? 'radial-gradient(circle at 50% 50%, transparent 52%, rgba(2,6,23,0.68) 100%)'
            : 'radial-gradient(circle at 50% 50%, transparent 60%, rgba(15,23,42,0.14) 100%)',
        }}
      />
    </AbsoluteFill>
  );
};

export const CrownLogoSvg: React.FC<{ size?: number }> = ({ size = 120 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sheen = interpolate(Math.sin((frame / fps) * 3.5), [-1, 1], [0.85, 1]);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      style={{
        filter: 'drop-shadow(0 8px 0 #111827)',
        opacity: sheen,
      }}
    >
      <defs>
        <linearGradient id="crownGoldGrad" x1="60" y1="16" x2="60" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path
        d="M22 80L14 34L44 56L60 18L76 56L106 34L98 80H22Z"
        fill="url(#crownGoldGrad)"
        stroke="#111827"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <rect
        x="22"
        y="78"
        width="76"
        height="18"
        rx="8"
        fill="#D97706"
        stroke="#111827"
        strokeWidth="6"
      />
      <circle cx="60" cy="60" r="8" fill="#E11D48" stroke="#111827" strokeWidth="4" />
      <circle cx="38" cy="64" r="6" fill="#2563EB" stroke="#111827" strokeWidth="3.5" />
      <circle cx="82" cy="64" r="6" fill="#2563EB" stroke="#111827" strokeWidth="3.5" />
    </svg>
  );
};

export const SafeZoneOverlay: React.FC<{ visible?: boolean }> = ({ visible = false }) => {
  if (!visible) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 999 }}>
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '11%',
          background: 'rgba(225, 29, 72, 0.28)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: FONT_DISPLAY,
          fontWeight: 900,
          fontSize: 24,
          color: '#FFFFFF',
          letterSpacing: 1,
        }}
      >
        TOP STATUS SAFE ZONE (TURN OFF BEFORE FINAL RENDER)
      </div>
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '20%',
          background: 'rgba(225, 29, 72, 0.28)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: FONT_DISPLAY,
          fontWeight: 900,
          fontSize: 24,
          color: '#FFFFFF',
        }}
      >
        REELS / TIKTOK CAPTION + AUDIO BAR ZONE
      </div>
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: '42%',
          width: '15%',
          height: '38%',
          background: 'rgba(225, 29, 72, 0.28)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '4%',
          top: '11.5%',
          width: '80%',
          height: '68%',
          border: '4px dashed #FACC15',
          borderRadius: 24,
        }}
      />
    </AbsoluteFill>
  );
};
