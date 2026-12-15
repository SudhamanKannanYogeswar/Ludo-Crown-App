import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CrownLogoSvg, FONT_BODY, FONT_DISPLAY } from './StudioTheme';

export interface PromoEndCardProps {
  ctaText: string;
  handleText: string;
  tagline: string;
}

export const PromoEndCard: React.FC<PromoEndCardProps> = ({
  ctaText,
  handleText,
  tagline,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardSpring = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 180, mass: 0.8 },
  });

  const ctaSpring = spring({
    frame: Math.max(0, frame - 12),
    fps,
    config: { damping: 10, stiffness: 200 },
  });

  const pulse = 1 + Math.sin((frame / fps) * 6) * 0.028;

  const pinColors = ['#E11D48', '#16A34A', '#F59E0B', '#2563EB'];

  return (
    <AbsoluteFill
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        paddingBottom: 140,
      }}
    >
      {/* Main Tactile Royal Studio Card */}
      <div
        style={{
          width: 890,
          borderRadius: 52,
          padding: '54px 48px',
          background: 'linear-gradient(180deg, #FFFFFF 0%, #FFFDF2 60%, #FEF9C3 100%)',
          border: '8px solid #111827',
          boxShadow: '0 18px 0 #111827, 0 38px 80px rgba(2,6,23,0.55)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 24,
          transform: `scale(${interpolate(cardSpring, [0, 1], [0.76, 1])})`,
          opacity: cardSpring,
        }}
      >
        <CrownLogoSvg size={136} />

        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 92,
            lineHeight: 1,
            color: '#FACC15',
            WebkitTextStroke: '5px #111827',
            paintOrder: 'stroke fill',
            textShadow: '0 9px 0 #111827',
            letterSpacing: 1.5,
          }}
        >
          LUDO CROWN
        </div>

        <div
          style={{
            fontFamily: FONT_BODY,
            fontWeight: 800,
            fontSize: 32,
            color: '#334155',
            textAlign: 'center',
          }}
        >
          {tagline}
        </div>

        {/* 4 Bouncing Hero Pin Dots */}
        <div style={{ display: 'flex', gap: 22, marginTop: 6, marginBottom: 6 }}>
          {pinColors.map((hex, i) => {
            const hop = Math.max(0, Math.sin((frame / fps) * 6.5 - i * 0.7)) * 22;
            return (
              <div
                key={hex}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 999,
                  background: hex,
                  border: '5px solid #111827',
                  boxShadow: '0 6px 0 #111827, inset 0 6px 0 rgba(255,255,255,0.45)',
                  transform: `translateY(${-hop}px)`,
                }}
              />
            );
          })}
        </div>

        {/* High-Contrast Royal Blue CTA */}
        <div
          style={{
            marginTop: 8,
            padding: '24px 54px',
            borderRadius: 999,
            background: 'linear-gradient(180deg, #3B82F6 0%, #2563EB 55%, #1D4ED8 100%)',
            border: '6px solid #111827',
            boxShadow: '0 10px 0 #111827, inset 0 4px 0 rgba(255,255,255,0.4)',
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

        {/* Store Launch Pills */}
        <div style={{ display: 'flex', gap: 18, marginTop: 8 }}>
          {['App Store', 'Google Play'].map((store) => (
            <div
              key={store}
              style={{
                padding: '10px 26px',
                borderRadius: 16,
                background: '#0F172A',
                color: '#FFFFFF',
                border: '3px solid #111827',
                fontFamily: FONT_BODY,
                fontWeight: 800,
                fontSize: 22,
              }}
            >
              {store}
            </div>
          ))}
        </div>
      </div>

      {/* Social Handle Pill Safely Above Reels Caption Zone */}
      {handleText.trim() && (
        <div
          style={{
            marginTop: 32,
            padding: '14px 36px',
            borderRadius: 999,
            background: 'linear-gradient(180deg, #FEF08A 0%, #F59E0B 100%)',
            border: '5px solid #111827',
            boxShadow: '0 7px 0 #111827',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 32,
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
