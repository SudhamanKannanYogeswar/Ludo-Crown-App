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
import { buildTrackSteps, GridCoord, sampleHopPath } from '../data/ludoTrack';

export const team2v2ComebackSchema = z.object({
  hookText: z.string().default('TAG YOUR LUDO PARTNER'),
  ctaText: z.string().default('TEAM UP 2v2 · PLAY FREE'),
  handleText: z.string().default('@LudoCrownGame'),
  audioTrackPath: z.string().default(''),
  showSafeZones: z.boolean().default(false),
});

export type Team2v2ComebackProps = z.infer<typeof team2v2ComebackSchema>;

// Red legally finishes into Red Center Home: [7,4] -> [7,5] -> [7,6.4]
const RED_FINISH_PATH: GridCoord[] = [
  [7, 4],
  [7, 5],
  [7, 6.4],
];

// Yellow ally hops legally 4 outer-track steps from [11,8] (index 33) -> [14,7] (index 37, EXPOSED!) to capture Blue!
const YELLOW_ASSIST_CAPTURE_PATH = buildTrackSteps(33, 4);

export const Team2v2Comeback: React.FC<Team2v2ComebackProps> = ({
  hookText,
  ctaText,
  handleText,
  audioTrackPath,
  showSafeZones,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const timeSec = frame / fps;

  const isEndCard = timeSec >= 9.4;
  const assistActive = timeSec >= 3.5;

  const redFinishP = interpolate(timeSec, [1.1, 2.5], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const redPos = sampleHopPath(RED_FINISH_PATH, redFinishP);

  const yellowHopP = interpolate(timeSec, [4.6, 6.35], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const yellowPos = sampleHopPath(YELLOW_ASSIST_CAPTURE_PATH, yellowHopP);
  const blueCaptured = timeSec >= 6.35;

  const shakeIntensity =
    timeSec >= 6.35 && timeSec <= 6.95
      ? interpolate(timeSec, [6.35, 6.95], [18, 0], { extrapolateRight: 'clamp' })
      : 0;

  const pins: AnimatedPin[] = [
    { color: 'red', row: redPos.row, col: redPos.col, lift: redPos.lift, scale: 1.08 },
    { color: 'yellow', row: yellowPos.row, col: yellowPos.col, lift: yellowPos.lift, scale: 1.18 },
    {
      color: 'blue',
      row: blueCaptured ? 10.9 : 14,
      col: blueCaptured ? 1.9 : 7,
      scale: blueCaptured
        ? spring({ frame: Math.max(0, frame - Math.round(6.35 * fps)), fps, config: { damping: 10 } })
        : 1.12,
    },
    { color: 'green', row: 3, col: 8, scale: 1.04 },
  ];

  const captureBurst = interpolate(timeSec, [6.32, 7.25], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const dieRolling = timeSec >= 3.7 && timeSec < 4.45;

  const boardCallout =
    timeSec >= 2.4 && timeSec < 3.6
      ? { row: 7, col: 5.5, text: 'RED FINISHED! 👑', bg: '#FEF08A', textColor: '#111827' }
      : timeSec >= 4.4 && timeSec < 6.3
        ? { row: 11.5, col: 8, text: 'MOVING ALLY PIN! 🤝', bg: '#F59E0B', textColor: '#111827' }
        : blueCaptured
          ? { row: 13.5, col: 7, text: 'CLUTCH CAPTURE! 🏆', bg: '#16A34A', textColor: '#FFFFFF' }
          : undefined;

  return (
    <AbsoluteFill>
      <StudioBackdrop mode="cobalt" accentGlow="rgba(250, 204, 21, 0.36)" />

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

      {!isEndCard ? (
        <AbsoluteFill>
          {/* Top Viral Headline */}
          <div style={{ position: 'absolute', top: 205, left: 0, right: 0, zIndex: 30 }}>
            <Sequence from={0} durationInFrames={Math.round(3.5 * fps)}>
              <KineticHeadline
                text={hookText}
                highlightWords={['PARTNER', 'LUDO']}
                accentColor="#FEF08A"
                subtitle="Team Gold (Red + Yellow) vs Team Blue"
                pillBadge="2v2 DIAGONAL TEAM UP"
                pillGradient="linear-gradient(180deg, #FEF08A 0%, #F59E0B 100%)"
                pillTextColor="#111827"
                size={76}
              />
            </Sequence>

            <Sequence from={Math.round(3.5 * fps)} durationInFrames={Math.round(5.9 * fps)}>
              <KineticHeadline
                text={blueCaptured ? 'CLUTCH 2v2 COMEBACK!' : 'PARTNER ASSIST ON!'}
                highlightWords={['PARTNER', 'ASSIST', 'CLUTCH', '2v2']}
                accentColor="#4ADE80"
                subtitle={
                  blueCaptured
                    ? 'Captured exposed Blue 1 step before Home!'
                    : 'Finished early? Control your partner’s pins!'
                }
                pillBadge="REAL 2v2 RULE"
                pillGradient="linear-gradient(180deg, #1EA84C 0%, #166534 100%)"
                size={74}
              />
            </Sequence>
          </div>

          {/* Center 3D Phone Stage */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              top: 185,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 20,
            }}
          >
            <PhoneStage3D
              width={640}
              height={915}
              tiltYDeg={interpolate(Math.sin(timeSec * 0.9), [-1, 1], [-4, 4])}
              shakeIntensity={shakeIntensity}
              glowColor="rgba(250, 204, 21, 0.42)"
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  background: 'linear-gradient(180deg, #0F172A 0%, #1E3A8A 100%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingTop: 46,
                  paddingBottom: 22,
                  gap: 16,
                }}
              >
                {/* Team Score Strip */}
                <div
                  style={{
                    width: 540,
                    padding: '10px 20px',
                    borderRadius: 20,
                    background: '#FFFFFF',
                    border: '4px solid #111827',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontFamily: FONT_DISPLAY,
                    fontWeight: 900,
                    fontSize: 20,
                    color: '#111827',
                  }}
                >
                  <span style={{ color: '#B45309' }}>🟡 TEAM GOLD {blueCaptured ? '· WIN!' : ''}</span>
                  <span style={{ color: '#64748B' }}>VS</span>
                  <span style={{ color: '#1D4ED8' }}>🔵 TEAM BLUE</span>
                </div>

                <AnimatedLudoBoard
                  size={540}
                  pins={pins}
                  teamLinkOpacity={0.85}
                  highlightExposedRing={assistActive && !blueCaptured ? [14, 7] : undefined}
                  shockwave={
                    captureBurst > 0 && captureBurst < 1
                      ? { row: 14, col: 7, progress: captureBurst, color: '#F59E0B' }
                      : undefined
                  }
                  callout={boardCallout}
                />

                {/* Bottom Dice + Assist HUD */}
                <div
                  style={{
                    width: 540,
                    padding: '12px 20px',
                    borderRadius: 24,
                    background: blueCaptured
                      ? 'linear-gradient(180deg, #1EA84C 0%, #166534 100%)'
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
                    value={dieRolling ? ((Math.floor(timeSec * 16) % 6) + 1) : 4}
                    size={58}
                    spinning={dieRolling}
                  />
                  <div style={{ flex: 1, fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 23 }}>
                    {blueCaptured
                      ? '🏆 TEAM GOLD CLUTCHES THE MATCH!'
                      : assistActive
                        ? '🤝 ROLLED 4 · MOVING ALLY YELLOW!'
                        : '👑 RED FINISHING FINAL PIN...'}
                  </div>
                </div>
              </div>
            </PhoneStage3D>
          </div>
        </AbsoluteFill>
      ) : (
        <Sequence from={Math.round(9.4 * fps)}>
          <PromoEndCard
            ctaText={ctaText}
            handleText={handleText}
            tagline="Play 2v2 With Friends or Live Matchmaking"
          />
        </Sequence>
      )}

      <SafeZoneOverlay visible={showSafeZones} />
    </AbsoluteFill>
  );
};
