import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_BODY, FONT_DISPLAY } from './StudioTheme';

export interface KineticHeadlineProps {
  text: string;
  subtitle?: string;
  highlightWords?: string[];
  accentColor?: string;
  pillBadge?: string;
  pillGradient?: string;
  pillTextColor?: string;
  size?: number;
}

export const KineticHeadline: React.FC<KineticHeadlineProps> = ({
  text,
  subtitle,
  highlightWords = [],
  accentColor = '#FACC15',
  pillBadge,
  pillGradient = 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
  pillTextColor = '#FFFFFF',
  size = 76,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const words = text.trim().split(/\s+/);
  const highlightSet = new Set(highlightWords.map((w) => w.toUpperCase()));

  const badgeSpring = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 210, mass: 0.7 },
  });

  const subSpring = spring({
    frame: Math.max(0, frame - 8),
    fps,
    config: { damping: 14, stiffness: 180 },
  });

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 14,
        width: '90%',
        margin: '0 auto',
      }}
    >
      {pillBadge && (
        <div
          style={{
            transform: `scale(${interpolate(badgeSpring, [0, 1], [0.65, 1])})`,
            opacity: badgeSpring,
            padding: '10px 28px',
            borderRadius: 999,
            background: pillGradient,
            color: pillTextColor,
            border: '4px solid #111827',
            boxShadow: '0 6px 0 #111827, inset 0 3px 0 rgba(255,255,255,0.35)',
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 28,
            letterSpacing: 1.4,
            textTransform: 'uppercase',
          }}
        >
          {pillBadge}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          columnGap: 16,
          rowGap: 6,
        }}
      >
        {words.map((word, idx) => {
          const wordSpring = spring({
            frame: Math.max(0, frame - idx * 3),
            fps,
            config: { damping: 11, stiffness: 240, mass: 0.65 },
          });
          const isHighlight = highlightSet.has(word.replace(/[^A-Z0-9]/gi, '').toUpperCase());

          return (
            <span
              key={`${word}-${idx}`}
              style={{
                display: 'inline-block',
                fontFamily: FONT_DISPLAY,
                fontWeight: 900,
                fontSize: size,
                lineHeight: 1.04,
                color: isHighlight ? accentColor : '#FFFFFF',
                WebkitTextStroke: '4px #111827',
                paintOrder: 'stroke fill',
                textShadow: '0 8px 0 #111827, 0 14px 26px rgba(15,23,42,0.45)',
                transform: `translateY(${interpolate(wordSpring, [0, 1], [34, 0])}px) scale(${interpolate(
                  wordSpring,
                  [0, 1],
                  [0.72, 1]
                )})`,
                opacity: wordSpring,
              }}
            >
              {word}
            </span>
          );
        })}
      </div>

      {subtitle && (
        <div
          style={{
            fontFamily: FONT_BODY,
            fontWeight: 800,
            fontSize: 25,
            lineHeight: 1.24,
            maxWidth: '94%',
            textAlign: 'center',
            color: '#F8FAFC',
            background: 'rgba(15, 23, 42, 0.82)',
            border: '3px solid rgba(255,255,255,0.24)',
            padding: '9px 22px',
            borderRadius: 18,
            boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
            opacity: subSpring,
            transform: `translateY(${interpolate(subSpring, [0, 1], [18, 0])}px)`,
          }}
        >
          {subtitle}
        </div>
      )}
    </div>
  );
};
