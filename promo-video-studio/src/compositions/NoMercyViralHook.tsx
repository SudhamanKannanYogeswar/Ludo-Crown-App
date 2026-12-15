import React from 'react';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { z } from 'zod';
import { AnimatedLudoBoard, AnimatedPin } from '../components/AnimatedLudoBoard';
import { KineticHeadline } from '../components/KineticHeadline';
import { PhoneStage3D } from '../components/PhoneStage3D';
import { PromoEndCard } from '../components/PromoEndCard';
import { FONT_DISPLAY, SafeZoneOverlay, StudioBackdrop } from '../components/StudioTheme';

export const noMercyViralHookSchema = z.object({
  hookText: z.string().default('CLASSIC LUDO?'),
  twistText: z.string().default('UNTIL NO MERCY HITS!'),
  ctaText: z.string().default('PLAY FREE · CLASSIC & NO MERCY'),
  handleText: z.string().default('@LudoCrownGame'),
  audioTrackPath: z.string().default(''),
  showSafeZones: z.boolean().default(false),
});

export type NoMercyViralHookProps = z.infer<typeof noMercyViralHookSchema>;

export const NoMercyViralHook: React.FC<NoMercyViralHookProps> = ({
  hookText,
  twistText,
  ctaText,
  handleText,
  audioTrackPath,
  showSafeZones,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const timeSec = frame / fps;

  const isChaos = timeSec >= 2.85;
  const isEndCard = timeSec >= 10.6;

  // Impact camera shake at Orbital Strike hit (3.7s..4.35s)
  const shakeIntensity =
    timeSec >= 3.7 && timeSec <= 4.35
      ? interpolate(timeSec, [3.7, 4.35], [22, 0], { extrapolateRight: 'clamp' })
      : 0;

  // Pin animations
  const hopP = interpolate(timeSec, [1.2, 2.2], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const redCol = interpolate(hopP, [0, 1], [2.4, 4.8]);
  const redLift = Math.sin(hopP * Math.PI) * 0.85;
  const blasted = timeSec >= 3.75;

  const warpP = interpolate(timeSec, [5.1, 6.0], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const pins: AnimatedPin[] = [
    {
      color: 'red',
      row: blasted ? 1.9 : 7,
      col: blasted ? 1.9 : redCol,
      lift: blasted ? 0 : redLift,
      scale: blasted
        ? spring({ frame: Math.max(0, frame - Math.round(3.75 * fps)), fps, config: { damping: 10 } })
        : 1.15,
    },
    { color: 'green', row: 6, col: 11, shielded: timeSec >= 7.6, scale: 1.05 },
    { color: 'yellow', row: 11, col: 8, scale: 1.05 },
    {
      color: 'blue',
      row: warpP < 0.5 ? 2 : 11,
      col: warpP < 0.5 ? 8 : 6,
      scale: warpP > 0 && warpP < 1 ? 1 + Math.sin(warpP * Math.PI) * 0.4 : 1.05,
    },
  ];

  const strikeProgress = interpolate(timeSec, [3.3, 4.05], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const shockwaveProgress = interpolate(timeSec, [3.72, 4.65], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const powerFanCards = [
    { name: 'STRIKE', suit: 'ATTACK', bg: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)', text: '#FFFFFF', rot: -12, x: -285 },
    { name: 'SHIELD', suit: 'DEFENSE', bg: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)', text: '#FFFFFF', rot: -4, x: -95 },
    { name: 'WORMHOLE', suit: 'CONTROL', bg: 'linear-gradient(180deg, #818CF8 0%, #3730A3 100%)', text: '#FFFFFF', rot: 4, x: 95 },
    { name: 'LUCKY 6', suit: 'SPECIAL', bg: 'linear-gradient(180deg, #FEF08A 0%, #F59E0B 100%)', text: '#111827', rot: 12, x: 285 },
  ];

  const tiltY = interpolate(Math.sin(timeSec * 0.9), [-1, 1], [-5, 5]);

  return (
    <AbsoluteFill>
      <StudioBackdrop
        mode={isChaos ? 'chaos' : 'sunlit'}
        accentGlow={isChaos ? 'rgba(225, 29, 72, 0.45)' : 'rgba(56, 189, 248, 0.32)'}
      />

      {/* Optional Royalty-Free Background Track with smooth outro fade */}
      {audioTrackPath.trim() !== '' && (
        <Audio
          src={staticFile(audioTrackPath.trim())}
          volume={(f) =>
            interpolate(f, [0, 18, durationInFrames - 45, durationInFrames], [0, 0.85, 0.85, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          }
        />
      )}

      {/* White flash transition on No Mercy beat drop (2.82s..3.05s) */}
      {timeSec >= 2.82 && timeSec <= 3.08 && (
        <AbsoluteFill
          style={{
            background: '#FFFFFF',
            opacity: interpolate(timeSec, [2.82, 2.9, 3.08], [0, 0.9, 0]),
            zIndex: 60,
          }}
        />
      )}

      {!isEndCard ? (
        <AbsoluteFill>
          {/* TOP SAFE ZONE: Kinetic Headlines per Beat */}
          <div style={{ position: 'absolute', top: 220, left: 0, right: 0, zIndex: 30 }}>
            <Sequence from={0} durationInFrames={Math.round(2.85 * fps)}>
              <KineticHeadline
                text={hookText}
                highlightWords={['LUDO', 'CLASSIC']}
                subtitle="1 step away from winning..."
                pillBadge="WAIT FOR IT"
                pillGradient="linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)"
                size={84}
              />
            </Sequence>

            <Sequence from={Math.round(2.85 * fps)} durationInFrames={Math.round(4.15 * fps)}>
              <KineticHeadline
                text={twistText}
                highlightWords={['NO', 'MERCY']}
                accentColor="#FB7185"
                pillBadge={timeSec >= 5.0 ? 'WORMHOLE RIFT ACTIVE' : 'ORBITAL STRIKE!'}
                pillGradient="linear-gradient(180deg, #FEF08A 0%, #F59E0B 100%)"
                pillTextColor="#111827"
                size={76}
              />
            </Sequence>

            <Sequence from={Math.round(7.0 * fps)} durationInFrames={Math.round(3.6 * fps)}>
              <KineticHeadline
                text="17 ARENA POWERS"
                highlightWords={['17', 'POWERS']}
                accentColor="#FACC15"
                subtitle="Zero Mercy · Solo & 2v2 Team Up"
                pillBadge="NO MERCY MODE"
                pillGradient="linear-gradient(180deg, #FB7185 0%, #BE123C 100%)"
                size={80}
              />
            </Sequence>
          </div>

          {/* CENTER STAGE: 3D Floating Phone With Live Board VFX */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              top: 150,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 20,
            }}
          >
            <PhoneStage3D
              width={640}
              height={880}
              tiltYDeg={tiltY}
              tiltXDeg={4}
              shakeIntensity={shakeIntensity}
              glowColor={isChaos ? 'rgba(225, 29, 72, 0.55)' : 'rgba(56, 189, 248, 0.38)'}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  background: isChaos
                    ? 'linear-gradient(180deg, #111827 0%, #1E1B4B 100%)'
                    : 'linear-gradient(180deg, #E0F2FE 0%, #F0FDFA 100%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingTop: 32,
                  gap: 20,
                }}
              >
                <AnimatedLudoBoard
                  size={540}
                  pins={pins}
                  crates={[
                    [6, 4],
                    [3, 6],
                    [8, 10],
                    [11, 6],
                  ]}
                  wormholes={timeSec >= 4.7 ? [[2, 8], [11, 6]] : undefined}
                  landmine={timeSec >= 4.3 ? [8, 4] : undefined}
                  strikeTarget={
                    strikeProgress > 0 && strikeProgress < 1
                      ? { row: 7, col: 4.8, progress: strikeProgress }
                      : undefined
                  }
                  shockwave={
                    shockwaveProgress > 0 && shockwaveProgress < 1
                      ? { row: 7, col: 4.8, progress: shockwaveProgress, color: '#E11D48' }
                      : undefined
                  }
                />

                {/* Bottom Phone HUD Bar */}
                <div
                  style={{
                    width: 520,
                    padding: '16px 24px',
                    borderRadius: 24,
                    background: isChaos
                      ? 'linear-gradient(180deg, #E11D48 0%, #9F1239 100%)'
                      : 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
                    border: '4px solid #111827',
                    boxShadow: '0 6px 0 #111827',
                    color: '#FFFFFF',
                    fontFamily: FONT_DISPLAY,
                    fontWeight: 900,
                    fontSize: 28,
                    textAlign: 'center',
                    letterSpacing: 0.8,
                  }}
                >
                  {isChaos ? '🔥 NO MERCY ARENA · 17 POWERS' : '🎲 YOUR TURN · ROLLED A 6!'}
                </div>
              </div>
            </PhoneStage3D>
          </div>

          {/* 4-Suit Power Card Fan Showcase (7.0s..10.5s) */}
          <Sequence from={Math.round(7.0 * fps)} durationInFrames={Math.round(3.6 * fps)}>
            <div
              style={{
                position: 'absolute',
                bottom: 360,
                left: 0,
                right: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 45,
              }}
            >
              {powerFanCards.map((card, i) => {
                const localF = frame - Math.round(7.0 * fps) - i * 6;
                const sc = spring({
                  frame: Math.max(0, localF),
                  fps,
                  config: { damping: 11, stiffness: 210 },
                });
                return (
                  <div
                    key={card.name}
                    style={{
                      position: 'absolute',
                      width: 220,
                      height: 146,
                      borderRadius: 26,
                      background: card.bg,
                      border: '5px solid #111827',
                      boxShadow: '0 10px 0 #111827, inset 0 4px 0 rgba(255,255,255,0.32)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: card.text,
                      transform: `translateX(${card.x * sc}px) translateY(${Math.abs(card.rot) * 3}px) rotate(${card.rot}deg) scale(${sc})`,
                    }}
                  >
                    <div
                      style={{
                        fontFamily: FONT_DISPLAY,
                        fontWeight: 800,
                        fontSize: 18,
                        opacity: 0.86,
                        letterSpacing: 1.2,
                      }}
                    >
                      {card.suit}
                    </div>
                    <div
                      style={{
                        fontFamily: FONT_DISPLAY,
                        fontWeight: 900,
                        fontSize: 32,
                        marginTop: 4,
                      }}
                    >
                      {card.name}
                    </div>
                  </div>
                );
              })}
            </div>
          </Sequence>
        </AbsoluteFill>
      ) : (
        <Sequence from={Math.round(10.6 * fps)}>
          <PromoEndCard
            ctaText={ctaText}
            handleText={handleText}
            tagline="Classic Ludo · 17 No Mercy Powers · 2v2 Team Up"
          />
        </Sequence>
      )}

      <SafeZoneOverlay visible={showSafeZones} />
    </AbsoluteFill>
  );
};
