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
import { AnimatedLudoBoard, AnimatedPin, MiniDie3D } from '../components/AnimatedLudoBoard';
import { KineticHeadline } from '../components/KineticHeadline';
import { PhoneStage3D } from '../components/PhoneStage3D';
import { PromoEndCard } from '../components/PromoEndCard';
import { FONT_DISPLAY, SafeZoneOverlay, StudioBackdrop } from '../components/StudioTheme';
import { buildTrackSteps, sampleHopPath } from '../data/ludoTrack';

export const noMercyViralHookSchema = z.object({
  hookText: z.string().default('LEFT THE SAFE STAR...'),
  twistText: z.string().default('UNTIL NO MERCY HITS!'),
  ctaText: z.string().default('PLAY FREE · CLASSIC & NO MERCY'),
  handleText: z.string().default('@LudoCrownGame'),
  audioTrackPath: z.string().default(''),
  showSafeZones: z.boolean().default(false),
});

export type NoMercyViralHookProps = z.infer<typeof noMercyViralHookSchema>;

// Red starts legally on Safe Star [8,2] (index 47) and hops 3 legal steps -> [8,1] -> [8,0] -> [7,0] (EXPOSED doorstep of Red Home!)
const RED_DOORSTEP_PATH = buildTrackSteps(47, 3); // [[8,2], [8,1], [8,0], [7,0]]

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

  // Impact camera shake when Orbital Strike blasts exposed Red pin at [7,0]
  const shakeIntensity =
    timeSec >= 3.7 && timeSec <= 4.35
      ? interpolate(timeSec, [3.7, 4.35], [22, 0], { extrapolateRight: 'clamp' })
      : 0;

  // Scene 1: Red rolls a 3 and hops legally off Safe Star [8,2] -> exposed [7,0] (1 step from safe Red Home Stretch!)
  const hopP = interpolate(timeSec, [1.0, 2.25], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const redPos = sampleHopPath(RED_DOORSTEP_PATH, hopP);
  const blasted = timeSec >= 3.75;

  // Scene 2b: Blue warps across the board through exposed Wormhole portals [2,8] -> [11,6]
  const warpP = interpolate(timeSec, [5.15, 6.0], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const pins: AnimatedPin[] = [
    {
      color: 'red',
      row: blasted ? 1.9 : redPos.row,
      col: blasted ? 1.9 : redPos.col,
      lift: blasted ? 0 : redPos.lift,
      scale: blasted
        ? spring({ frame: Math.max(0, frame - Math.round(3.75 * fps)), fps, config: { damping: 10 } })
        : 1.15,
    },
    // Green safely chilling on exposed track [6,10] then activating Iron Shield
    { color: 'green', row: 6, col: 10, shielded: timeSec >= 7.4, scale: 1.05 },
    { color: 'yellow', row: 11, col: 8, scale: 1.05 },
    {
      color: 'blue',
      row: warpP < 0.5 ? 2 : 11,
      col: warpP < 0.5 ? 8 : 6,
      scale: warpP > 0 && warpP < 1 ? 1 + Math.sin(warpP * Math.PI) * 0.42 : 1.08,
    },
  ];

  // Orbital Strike hits EXPOSED outer-track tile [7,0] (NOT safe home column, NOT safe star!)
  const strikeProgress = interpolate(timeSec, [3.3, 4.05], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const shockwaveProgress = interpolate(timeSec, [3.72, 4.65], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const wormholeBurst = interpolate(timeSec, [5.55, 6.3], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Contextual comic reaction bubble on the board
  const boardCallout =
    timeSec >= 2.15 && timeSec < 3.4
      ? { row: 7, col: 0, text: '1 STEP TO HOME! 😅', bg: '#FEF08A', textColor: '#111827' }
      : timeSec >= 3.78 && timeSec < 5.1
        ? { row: 3.2, col: 1.5, text: 'BACK TO YARD!! 💀', bg: '#E11D48', textColor: '#FFFFFF' }
        : timeSec >= 5.5 && timeSec < 6.85
          ? { row: 11, col: 6, text: 'WORMHOLE WARP! 🌀', bg: '#4F46E5', textColor: '#FFFFFF' }
          : undefined;

  const powerFanCards = [
    { name: 'STRIKE', suit: 'ATTACK', bg: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)', text: '#FFFFFF', rot: -12, x: -285 },
    { name: 'SHIELD', suit: 'DEFENSE', bg: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)', text: '#FFFFFF', rot: -4, x: -95 },
    { name: 'WORMHOLE', suit: 'CONTROL', bg: 'linear-gradient(180deg, #818CF8 0%, #3730A3 100%)', text: '#FFFFFF', rot: 4, x: 95 },
    { name: 'LUCKY 6', suit: 'SPECIAL', bg: 'linear-gradient(180deg, #FEF08A 0%, #F59E0B 100%)', text: '#111827', rot: 12, x: 285 },
  ];

  const tiltY = interpolate(Math.sin(timeSec * 0.9), [-1, 1], [-4.5, 4.5]);
  const dieRolling = timeSec >= 0.4 && timeSec < 0.95;

  return (
    <AbsoluteFill>
      <StudioBackdrop
        mode={isChaos ? 'chaos' : 'sunlit'}
        accentGlow={isChaos ? 'rgba(225, 29, 72, 0.45)' : 'rgba(56, 189, 248, 0.32)'}
      />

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

      {/* White flash beat-drop into No Mercy */}
      {timeSec >= 2.82 && timeSec <= 3.08 && (
        <AbsoluteFill
          style={{
            background: '#FFFFFF',
            opacity: interpolate(timeSec, [2.82, 2.9, 3.08], [0, 0.88, 0]),
            zIndex: 60,
          }}
        />
      )}

      {!isEndCard ? (
        <AbsoluteFill>
          {/* TOP SAFE ZONE: Relatable Kinetic Storytelling */}
          <div style={{ position: 'absolute', top: 205, left: 0, right: 0, zIndex: 30 }}>
            <Sequence from={0} durationInFrames={Math.round(2.85 * fps)}>
              <KineticHeadline
                text={hookText}
                highlightWords={['SAFE', 'STAR']}
                subtitle="Just 1 exposed square before Home..."
                pillBadge="EVERY LUDO PLAYER KNOWS THIS"
                pillGradient="linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)"
                size={76}
              />
            </Sequence>

            <Sequence from={Math.round(2.85 * fps)} durationInFrames={Math.round(4.15 * fps)}>
              <KineticHeadline
                text={twistText}
                highlightWords={['NO', 'MERCY']}
                accentColor="#FB7185"
                subtitle={
                  timeSec >= 5.0
                    ? 'Then Vikram warps 25 tiles via Wormhole!'
                    : 'Exposed on the outer track = ZERO MERCY!'
                }
                pillBadge={timeSec >= 5.0 ? 'WORMHOLE RIFT ACTIVE' : 'ORBITAL STRIKE!'}
                pillGradient="linear-gradient(180deg, #FEF08A 0%, #F59E0B 100%)"
                pillTextColor="#111827"
                size={74}
              />
            </Sequence>

            <Sequence from={Math.round(7.0 * fps)} durationInFrames={Math.round(3.6 * fps)}>
              <KineticHeadline
                text="17 ARENA POWERS"
                highlightWords={['17', 'POWERS']}
                accentColor="#FACC15"
                subtitle="Safe Stars protect you · Exposed tiles get wrecked!"
                pillBadge="NO MERCY MODE"
                pillGradient="linear-gradient(180deg, #FB7185 0%, #BE123C 100%)"
                size={78}
              />
            </Sequence>
          </div>

          {/* CENTER STAGE: Authentic Ludo Crown In-Match Phone Screen */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              top: 180,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 20,
            }}
          >
            <PhoneStage3D
              width={640}
              height={930}
              tiltYDeg={tiltY}
              tiltXDeg={3.5}
              shakeIntensity={shakeIntensity}
              glowColor={isChaos ? 'rgba(225, 29, 72, 0.55)' : 'rgba(56, 189, 248, 0.38)'}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  background: isChaos
                    ? 'linear-gradient(180deg, #0F172A 0%, #1E1B4B 100%)'
                    : 'linear-gradient(180deg, #E0F2FE 0%, #F0FDFA 100%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingTop: 48,
                  paddingBottom: 24,
                  gap: 16,
                }}
              >
                {/* Authentic Top Player Match Bar */}
                <div
                  style={{
                    width: 540,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      flex: 1,
                      padding: '10px 14px',
                      borderRadius: 18,
                      background: !isChaos ? '#FEF9C3' : '#FFFFFF',
                      border: !isChaos ? '4px solid #111827' : '3px solid #94A3B8',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontFamily: FONT_DISPLAY,
                      fontWeight: 900,
                      fontSize: 20,
                      color: '#111827',
                    }}
                  >
                    <span>🔴 YOU</span>
                    <span style={{ color: '#E11D48', fontSize: 16 }}>
                      {blasted ? 'KO!' : 'EXPOSED'}
                    </span>
                  </div>
                  <div
                    style={{
                      flex: 1,
                      padding: '10px 14px',
                      borderRadius: 18,
                      background: isChaos ? '#FFE4E6' : '#FFFFFF',
                      border: isChaos ? '4px solid #E11D48' : '3px solid #94A3B8',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontFamily: FONT_DISPLAY,
                      fontWeight: 900,
                      fontSize: 20,
                      color: '#111827',
                    }}
                  >
                    <span>🔵 VIKRAM</span>
                    <span style={{ color: '#BE123C', fontSize: 16 }}>
                      {isChaos ? '⚡ STRIKE' : 'WAIT'}
                    </span>
                  </div>
                </div>

                {/* Live Rule-Accurate Board */}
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
                  landmine={timeSec >= 4.4 ? [8, 4] : undefined}
                  highlightExposedRing={timeSec >= 2.2 && timeSec < 3.75 ? [7, 0] : undefined}
                  strikeTarget={
                    strikeProgress > 0 && strikeProgress < 1
                      ? { row: 7, col: 0, progress: strikeProgress }
                      : undefined
                  }
                  shockwave={
                    shockwaveProgress > 0 && shockwaveProgress < 1
                      ? { row: 7, col: 0, progress: shockwaveProgress, color: '#E11D48' }
                      : wormholeBurst > 0 && wormholeBurst < 1
                        ? { row: 11, col: 6, progress: wormholeBurst, color: '#818CF8' }
                        : undefined
                  }
                  callout={boardCallout}
                />

                {/* Authentic Bottom Action Bar with 3D Die */}
                <div
                  style={{
                    width: 540,
                    padding: '12px 20px',
                    borderRadius: 24,
                    background: isChaos
                      ? 'linear-gradient(180deg, #E11D48 0%, #9F1239 100%)'
                      : 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
                    border: '4px solid #111827',
                    boxShadow: '0 6px 0 #111827',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                  }}
                >
                  <MiniDie3D
                    value={dieRolling ? ((Math.floor(timeSec * 16) % 6) + 1) : 3}
                    size={58}
                    spinning={dieRolling}
                  />
                  <div style={{ flex: 1, fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 24 }}>
                    {isChaos
                      ? '💥 VIKRAM USED ORBITAL STRIKE!'
                      : dieRolling
                        ? '🎲 ROLLING DICE...'
                        : '🎲 ROLLED 3 · 1 STEP FROM HOME!'}
                  </div>
                </div>
              </div>
            </PhoneStage3D>
          </div>

          {/* 4-Suit Power Card Fan Showcase (7.0s..10.5s) */}
          <Sequence from={Math.round(7.0 * fps)} durationInFrames={Math.round(3.6 * fps)}>
            <div
              style={{
                position: 'absolute',
                bottom: 350,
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
            tagline="Safe Stars Stay Safe · Exposed Tiles Get Wrecked!"
          />
        </Sequence>
      )}

      <SafeZoneOverlay visible={showSafeZones} />
    </AbsoluteFill>
  );
};
