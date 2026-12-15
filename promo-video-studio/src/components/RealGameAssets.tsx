import React from 'react';
import {
  ArrowLeftCircle,
  ArrowLeftRight,
  Bomb,
  BrickWall,
  CircleDot,
  Crosshair,
  Dice6,
  Flame,
  Ghost,
  Orbit,
  RefreshCw,
  Shield,
  ShieldOff,
  Snowflake,
  Sparkles,
  Users,
  Wand2,
  Zap,
} from 'lucide-react';
import { Img, staticFile } from 'remotion';
import { SUIT_THEME, PowerSuit } from '../data/powers';
import { FONT_BODY, FONT_DISPLAY } from './StudioTheme';

export const LIVE_WEB_URL = 'gen-lang-client-0829075952.web.app';

/**
 * Renders the EXACT Lucide icon used in Ludo Crown's live NoMercyPowerHud.tsx
 */
export const RealPowerLucideIcon: React.FC<{
  powerId: string;
  size?: number;
  color?: string;
}> = ({ powerId, size = 34, color = 'currentColor' }) => {
  const props = { size, color, strokeWidth: 2.5 };
  switch (powerId) {
    case 'instant_kill':
      return <Crosshair {...props} />;
    case 'cluster_grenade':
      return <Bomb {...props} />;
    case 'knockback_5':
      return <ArrowLeftCircle {...props} />;
    case 'lightning_strike':
      return <Zap {...props} />;
    case 'landmine_trap':
      return <CircleDot {...props} />;
    case 'iron_shield':
      return <Shield {...props} />;
    case 'dodge_evade':
      return <Ghost {...props} />;
    case 'blocker_wall':
      return <BrickWall {...props} />;
    case 'cleanse_purge':
      return <Sparkles {...props} />;
    case 'dont_follow':
      return <ShieldOff {...props} />;
    case 'freeze_all':
      return <Snowflake {...props} />;
    case 'reverse_turn':
      return <RefreshCw {...props} />;
    case 'pin_swap':
      return <ArrowLeftRight {...props} />;
    case 'wormhole_portal':
      return <Orbit {...props} />;
    case 'nitro_boost':
      return <Flame {...props} />;
    case 'lucky_six':
      return <Dice6 {...props} />;
    case 'pick_power':
      return <Wand2 {...props} />;
    default:
      return <Zap {...props} />;
  }
};

/**
 * Tactile Royal Power-Up Pill/Badge matching Ludo Crown's real in-game Power Dock cards
 */
export const RealPowerIconBadge: React.FC<{
  powerId: string;
  label: string;
  suit: PowerSuit;
  badgeText?: string;
  scale?: number;
  rotation?: number;
  compact?: boolean;
}> = ({ powerId, label, suit, badgeText, scale = 1, rotation = 0, compact = false }) => {
  const theme = SUIT_THEME[suit];
  const isGold = suit === 'utility';
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? 12 : 16,
        padding: compact ? '12px 20px' : '16px 26px',
        borderRadius: 24,
        background: `linear-gradient(180deg, ${theme.top} 0%, ${theme.mid} 55%, ${theme.bottom} 100%)`,
        border: '5px solid #111827',
        boxShadow: `0 10px 0 #111827, 0 18px 34px ${theme.glow}, inset 0 4px 0 rgba(255,255,255,0.38)`,
        color: theme.textColor,
        transform: `rotate(${rotation}deg) scale(${scale})`,
        whiteSpace: 'nowrap',
      }}
    >
      <div
        style={{
          width: compact ? 48 : 60,
          height: compact ? 48 : 60,
          borderRadius: 16,
          background: isGold ? 'rgba(255,255,255,0.48)' : 'rgba(15,23,42,0.28)',
          border: '3px solid rgba(17,24,39,0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <RealPowerLucideIcon
          powerId={powerId}
          size={compact ? 28 : 34}
          color={theme.textColor}
        />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {badgeText && (
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: compact ? 15 : 17,
              letterSpacing: 1.1,
              opacity: 0.88,
            }}
          >
            {badgeText}
          </span>
        )}
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: compact ? 26 : 32,
            lineHeight: 1,
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );
};

/**
 * Exact Ludo Crown Mode Artwork Icons ported directly from src/components/NoMercyFunVisuals.tsx
 */
export const RealModeArtIcon: React.FC<{
  mode: 'chase' | 'royale' | 'draft' | 'team2v2' | 'classic';
  size?: number;
}> = ({ mode, size = 104 }) => {
  if (mode === 'team2v2') {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: 24,
          overflow: 'hidden',
          border: '5px solid #111827',
          boxShadow: '0 6px 0 #111827',
          position: 'relative',
          flexShrink: 0,
        }}
      >
        <Img
          src={staticFile('brand/icon-friends.jpg')}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 24,
        overflow: 'hidden',
        border: '5px solid #111827',
        boxShadow: '0 6px 0 #111827',
        flexShrink: 0,
      }}
    >
      {mode === 'chase' && (
        <svg viewBox="0 0 64 64" width={size} height={size}>
          <defs>
            <linearGradient id="rmChaseBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ADE80" />
              <stop offset="55%" stopColor="#16A34A" />
              <stop offset="100%" stopColor="#166534" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" fill="url(#rmChaseBg)" />
          <line x1="6" y1="22" x2="18" y2="22" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" />
          <line x1="4" y1="33" x2="15" y2="33" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          <line x1="8" y1="44" x2="20" y2="44" stroke="#FEF08A" strokeWidth="2.8" strokeLinecap="round" />
          <path
            d="M24 34 C14 30 10 22 14 16 C19 20 24 22 28 24 C20 24 14 28 16 33 C20 33 24 33 27 34 C19 36 16 40 20 44 C25 43 29 40 31 38 Z"
            fill="#FFFFFF"
            stroke="#111827"
            strokeWidth="2.2"
          />
          <g transform="rotate(8 38 34)">
            <path d="M22 44 L20 23 L30 31 L38 17 L46 31 L56 23 L54 44 Z" fill="#FACC15" stroke="#111827" strokeWidth="2.8" strokeLinejoin="round" />
            <rect x="22" y="42" width="32" height="7" rx="3" fill="#F59E0B" stroke="#111827" strokeWidth="2.6" />
            <circle cx="38" cy="34" r="3.4" fill="#FF3D71" stroke="#111827" strokeWidth="1.6" />
            <circle cx="29" cy="36" r="2.5" fill="#38BDF8" stroke="#111827" strokeWidth="1.5" />
            <circle cx="47" cy="36" r="2.5" fill="#38BDF8" stroke="#111827" strokeWidth="1.5" />
          </g>
        </svg>
      )}
      {mode === 'royale' && (
        <svg viewBox="0 0 64 64" width={size} height={size}>
          <defs>
            <linearGradient id="rmRoyaleBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="50%" stopColor="#F43F5E" />
              <stop offset="100%" stopColor="#BE123C" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" fill="url(#rmRoyaleBg)" />
          <path d="M19 50 C21 34, 41 34, 43 50 Z" fill="#FFF066" stroke="#111827" strokeWidth="2.8" />
          <ellipse cx="31" cy="51" rx="14" ry="4.5" fill="#F59E0B" stroke="#111827" strokeWidth="2.8" />
          <circle cx="31" cy="27" r="11" fill="#FFF066" stroke="#111827" strokeWidth="2.8" />
          <circle cx="27.5" cy="27" r="2" fill="#111827" />
          <circle cx="34.5" cy="27" r="2" fill="#111827" />
          <path d="M22 18 L24 9 L28.5 14 L31 8 L33.5 14 L38 9 L40 18 Z" fill="#38BDF8" stroke="#111827" strokeWidth="2.2" />
          <path d="M45 19 C45 16 49 14.5 51 17 C53 14.5 57 16 57 19 C57 23 51 27 51 27 C51 27 45 23 45 19 Z" fill="#FFFFFF" stroke="#111827" strokeWidth="2" />
        </svg>
      )}
      {mode === 'draft' && (
        <svg viewBox="0 0 64 64" width={size} height={size}>
          <defs>
            <linearGradient id="rmDraftBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="55%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" fill="url(#rmDraftBg)" />
          <g transform="rotate(-18 22 38)">
            <rect x="11" y="18" width="22" height="32" rx="5" fill="#F43F5E" stroke="#111827" strokeWidth="2.6" />
          </g>
          <g transform="rotate(18 42 38)">
            <rect x="31" y="18" width="22" height="32" rx="5" fill="#22C55E" stroke="#111827" strokeWidth="2.6" />
          </g>
          <rect x="20" y="14" width="24" height="35" rx="6" fill="#FEF08A" stroke="#111827" strokeWidth="2.8" />
          <path d="M32 22 L34.8 28 L41 28.8 L36.4 33 L37.6 39.4 L32 36.2 L26.4 39.4 L27.6 33 L23 28.8 L29.2 28 Z" fill="#F59E0B" stroke="#111827" strokeWidth="1.8" />
        </svg>
      )}
      {mode === 'classic' && (
        <svg viewBox="0 0 64 64" width={size} height={size}>
          <defs>
            <linearGradient id="rmClassicBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="55%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#F97316" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" fill="url(#rmClassicBg)" />
          <rect x="16" y="29" width="32" height="25" rx="6" fill="#FF9F1C" stroke="#111827" strokeWidth="2.8" />
          <rect x="28" y="29" width="8" height="25" fill="#FF3D71" />
          <rect x="14" y="22" width="36" height="9" rx="4" fill="#FFF066" stroke="#111827" strokeWidth="2.6" />
          <text x="32" y="48" textAnchor="middle" fill="#FFFFFF" stroke="#111827" strokeWidth="3" paintOrder="stroke" fontSize="19" fontWeight="900">
            ?
          </text>
        </svg>
      )}
    </div>
  );
};

/**
 * Authentic Ludo Crown Lobby Mode UI Card (matches actual in-app ruleset cards)
 */
export const RealModeUICard: React.FC<{
  mode: 'chase' | 'royale' | 'draft' | 'team2v2';
  title: string;
  subtitle: string;
  ruleBannerTitle: string;
  ruleBannerCopy: string;
  ctaLabel: string;
  accentBg: string;
  accentBorder: string;
  ctaGradient: string;
}> = ({
  mode,
  title,
  subtitle,
  ruleBannerTitle,
  ruleBannerCopy,
  ctaLabel,
  accentBg,
  accentBorder,
  ctaGradient,
}) => {
  return (
    <div
      style={{
        width: 900,
        borderRadius: 44,
        background: '#FFFFFF',
        border: '8px solid #111827',
        boxShadow: '0 18px 0 #111827, 0 36px 80px rgba(2,6,23,0.55)',
        padding: 40,
        display: 'flex',
        flexDirection: 'column',
        gap: 26,
      }}
    >
      {/* Top Mode Identity Row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 26 }}>
        <RealModeArtIcon mode={mode} size={120} />
        <div style={{ flex: 1 }}>
          <div
            style={{
              display: 'inline-block',
              padding: '6px 18px',
              borderRadius: 999,
              background: accentBg,
              border: `3px solid ${accentBorder}`,
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 22,
              color: '#111827',
              marginBottom: 8,
            }}
          >
            {subtitle}
          </div>
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize: 54,
              color: '#111827',
              lineHeight: 1.04,
            }}
          >
            {title}
          </div>
        </div>
      </div>

      {/* Authentic Ruleset Strip (exact match to Ludo Crown's Lobby info box) */}
      <div
        style={{
          borderRadius: 28,
          background: accentBg,
          border: `4px solid ${accentBorder}`,
          padding: '22px 28px',
        }}
      >
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 30,
            color: '#111827',
          }}
        >
          {ruleBannerTitle}
        </div>
        <div
          style={{
            fontFamily: FONT_BODY,
            fontWeight: 700,
            fontSize: 25,
            color: '#334155',
            marginTop: 6,
            lineHeight: 1.3,
          }}
        >
          {ruleBannerCopy}
        </div>
      </div>

      {/* Mode Player Count + Live Tactile CTA */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 18,
        }}
      >
        <div style={{ display: 'flex', gap: 10 }}>
          {['2P', '3P', '4P', '2v2'].map((p) => {
            const active = (mode === 'team2v2' && p === '2v2') || (mode !== 'team2v2' && p === '4P');
            return (
              <div
                key={p}
                style={{
                  padding: '12px 20px',
                  borderRadius: 18,
                  background: active ? 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)' : '#F1F5F9',
                  border: active ? '4px solid #111827' : '3px solid #CBD5E1',
                  color: active ? '#FFFFFF' : '#475569',
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 900,
                  fontSize: 24,
                }}
              >
                {p}
              </div>
            );
          })}
        </div>
        <div
          style={{
            flex: 1,
            padding: '18px 28px',
            borderRadius: 24,
            background: ctaGradient,
            border: '5px solid #111827',
            boxShadow: '0 8px 0 #111827, inset 0 4px 0 rgba(255,255,255,0.38)',
            color: '#FFFFFF',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 30,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
          }}
        >
          {mode === 'team2v2' ? <Users size={28} /> : <Zap size={28} fill="#FEF08A" color="#FEF08A" />}
          <span>{ctaLabel}</span>
        </div>
      </div>
    </div>
  );
};

/**
 * Official-Style Google Play ONLY Badge (App Store intentionally omitted as app is Play Store only)
 */
export const GooglePlayBadge: React.FC<{ scale?: number }> = ({ scale = 1 }) => {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 18,
        padding: '16px 34px',
        borderRadius: 24,
        background: '#0F172A',
        border: '5px solid #111827',
        boxShadow: '0 8px 0 #111827, inset 0 2px 0 rgba(255,255,255,0.2)',
        transform: `scale(${scale})`,
      }}
    >
      {/* Crisp Google Play Multicolor Prism */}
      <svg width={44} height={48} viewBox="0 0 40 44" fill="none">
        <path d="M2 2.8C1.4 3.4 1 4.4 1 5.7V38.3C1 39.6 1.4 40.6 2 41.2L2.3 41.4L20.8 22.9V22.5V22.1L2.3 3.6L2 2.8Z" fill="#38BDF8" />
        <path d="M27 29.1L20.8 22.9V22.5V22.1L27 15.9L27.2 16L34.5 20.2C36.6 21.4 36.6 23.4 34.5 24.6L27.2 28.8L27 29.1Z" fill="#FACC15" />
        <path d="M27.2 28.8L20.8 22.5L2 41.2C2.7 41.9 3.9 42 5.2 41.2L27.2 28.8Z" fill="#FB7185" />
        <path d="M27.2 16L5.2 3.6C3.9 2.8 2.7 2.9 2 3.6L20.8 22.5L27.2 16Z" fill="#4ADE80" />
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
        <span
          style={{
            fontFamily: FONT_BODY,
            fontWeight: 800,
            fontSize: 18,
            color: '#CBD5E1',
            letterSpacing: 1.4,
            textTransform: 'uppercase',
            lineHeight: 1.1,
          }}
        >
          GET IT ON
        </span>
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 36,
            color: '#FFFFFF',
            lineHeight: 1.05,
          }}
        >
          Google Play
        </span>
      </div>
    </div>
  );
};
