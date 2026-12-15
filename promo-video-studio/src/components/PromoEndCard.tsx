import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { GooglePlayBadge, LIVE_WEB_URL } from './RealGameAssets';
import { FONT_BODY, FONT_DISPLAY } from './StudioTheme';

export interface PromoEndCardProps {
  ctaText: string;
  handleText: string;
  tagline: string;
  webUrl?: string;
}

export const PromoEndCard: React.FC<PromoEndCardProps> = ({
  ctaText,
  handleText,
  tagline,
  webUrl = LIVE_WEB_URL,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardSpring = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 180, mass: 0.8 },
  });

  const logoDrop = spring({
    frame: Math.max(0, frame - 5),
    fps,
    config: { damping: 10, stiffness: 210, mass: 0.75 },
  });

  const ctaSpring = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: { damping: 10, stiffness: 200 },
  });

  const pulse = 1 + Math.sin((frame / fps) * 6) * 0.028;

  return (
    <AbsoluteFill
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        paddingBottom: 120,
      }}
    >
      {/* Main Tactile Royal Studio Card */}
      <div
        style={{
          width: 900,
          borderRadius: 52,
          padding: '44px 44px 48px',
          background: 'linear-gradient(180deg, #FFFFFF 0%, #FFFDF2 60%, #FEF9C3 100%)',
          border: '8px solid #111827',
          boxShadow: '0 18px 0 #111827, 0 38px 80px rgba(2,6,23,0.58)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 22,
          transform: `scale(${interpolate(cardSpring, [0, 1], [0.76, 1])})`,
          opacity: cardSpring,
        }}
      >
        {/* Real LUDO CROWN Logo Emblem */}
        <div
          style={{
            width: 176,
            height: 176,
            borderRadius: 42,
            overflow: 'hidden',
            border: '6px solid #111827',
            boxShadow: '0 10px 0 #111827, 0 18px 36px rgba(245,158,11,0.35)',
            transform: `translateY(${interpolate(logoDrop, [0, 1], [-50, 0])}px) scale(${logoDrop})`,
          }}
        >
          <Img
            src={staticFile('brand/logo-512.png')}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>

        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 88,
            lineHeight: 0.96,
            color: '#FACC15',
            WebkitTextStroke: '5px #111827',
            paintOrder: 'stroke fill',
            textShadow: '0 9px 0 #111827',
            letterSpacing: 1.5,
            textAlign: 'center',
          }}
        >
          LUDO CROWN
        </div>

        <div
          style={{
            padding: '6px 22px',
            borderRadius: 999,
            background: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
            border: '4px solid #111827',
            color: '#FFFFFF',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 26,
            letterSpacing: 1.4,
          }}
        >
          NO MERCY EDITION
        </div>

        <div
          style={{
            fontFamily: FONT_BODY,
            fontWeight: 800,
            fontSize: 28,
            color: '#334155',
            textAlign: 'center',
            lineHeight: 1.25,
          }}
        >
          {tagline}
        </div>

        {/* High-Contrast Tactile Arcade CTA Button */}
        <div
          style={{
            marginTop: 6,
            padding: '22px 54px',
            borderRadius: 999,
            background: 'linear-gradient(180deg, #22C55E 0%, #16A34A 55%, #15803D 100%)',
            border: '6px solid #111827',
            boxShadow: '0 10px 0 #111827, inset 0 5px 0 rgba(255,255,255,0.42)',
            color: '#FFFFFF',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 36,
            letterSpacing: 0.8,
            transform: `scale(${ctaSpring * pulse})`,
            textAlign: 'center',
          }}
        >
          {ctaText}
        </div>

        {/* Available ONLY on Google Play Store */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            marginTop: 4,
          }}
        >
          <GooglePlayBadge scale={0.96} />
          <div
            style={{
              fontFamily: FONT_BODY,
              fontWeight: 800,
              fontSize: 22,
              color: '#1D4ED8',
              background: '#EFF6FF',
              border: '3px solid #93C5FD',
              padding: '6px 22px',
              borderRadius: 999,
            }}
          >
            🌐 Play Web: {webUrl}
          </div>
        </div>
      </div>

      {/* Social Handle Pill Safely Above Reels Caption Zone */}
      {handleText.trim() && (
        <div
          style={{
            marginTop: 26,
            padding: '12px 34px',
            borderRadius: 999,
            background: 'linear-gradient(180deg, #FEF08A 0%, #F59E0B 100%)',
            border: '5px solid #111827',
            boxShadow: '0 7px 0 #111827',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 30,
            color: '#111827',
            transform: `scale(${ctaSpring})`,
          }}
        >
          {handleText}
        </div>
      )}
    </AbsoluteFill>
  );
};
