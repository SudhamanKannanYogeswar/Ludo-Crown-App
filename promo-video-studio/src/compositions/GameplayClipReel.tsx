import React from 'react';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { z } from 'zod';
import { AnimatedLudoBoard } from '../components/AnimatedLudoBoard';
import { KineticHeadline } from '../components/KineticHeadline';
import { PhoneStage3D } from '../components/PhoneStage3D';
import { PromoEndCard } from '../components/PromoEndCard';
import { FONT_BODY, FONT_DISPLAY, SafeZoneOverlay, StudioBackdrop } from '../components/StudioTheme';

export const gameplayClipReelSchema = z.object({
  clipFileName: z.string().default(''),
  topBadge: z.string().default('REAL GAMEPLAY · NO MERCY'),
  hookHeadline: z.string().default('WATCH THIS INSANE LUDO COMEBACK'),
  midCallout: z.string().default('WAIT FOR THE PLOT TWIST...'),
  ctaText: z.string().default('PLAY LUDO CROWN FREE'),
  handleText: z.string().default('@LudoCrownGame'),
  clipStartSeconds: z.number().min(0).default(0),
  keepClipAudio: z.boolean().default(true),
  audioTrackPath: z.string().default(''),
  showSafeZones: z.boolean().default(false),
});

export type GameplayClipReelProps = z.infer<typeof gameplayClipReelSchema>;

export const GameplayClipReel: React.FC<GameplayClipReelProps> = ({
  clipFileName,
  topBadge,
  hookHeadline,
  midCallout,
  ctaText,
  handleText,
  clipStartSeconds,
  keepClipAudio,
  audioTrackPath,
  showSafeZones,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const timeSec = frame / fps;
  const isEndCard = timeSec >= 11.4;
  const hasRealClip = clipFileName.trim().length > 0;

  return (
    <AbsoluteFill>
      <StudioBackdrop mode="cobalt" accentGlow="rgba(56, 189, 248, 0.42)" />

      {audioTrackPath.trim() !== '' && (
        <Audio
          src={staticFile(audioTrackPath.trim())}
          volume={(f) =>
            interpolate(f, [0, 18, durationInFrames - 45, durationInFrames], [0, 0.7, 0.7, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          }
        />
      )}

      {!isEndCard ? (
        <AbsoluteFill>
          {/* Top Viral Hook Headline */}
          <div style={{ position: 'absolute', top: 185, left: 0, right: 0, zIndex: 30 }}>
            <KineticHeadline
              text={hookHeadline}
              highlightWords={['INSANE', 'COMEBACK', 'LUDO', 'NO', 'MERCY']}
              accentColor="#FACC15"
              pillBadge={topBadge}
              pillGradient="linear-gradient(180deg, #FB7185 0%, #BE123C 100%)"
              size={68}
            />
          </div>

          {/* Glossy 3D Floating iPhone Framing Real Screen Recording */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              top: 230,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 20,
            }}
          >
            <PhoneStage3D
              width={620}
              height={1120}
              tiltYDeg={interpolate(Math.sin(timeSec * 0.85), [-1, 1], [-5.5, 5.5])}
              tiltXDeg={3}
              glowColor="rgba(250, 204, 21, 0.36)"
            >
              {hasRealClip ? (
                <OffthreadVideo
                  src={staticFile(clipFileName.trim())}
                  startFrom={Math.round(clipStartSeconds * fps)}
                  muted={!keepClipAudio}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    background: 'linear-gradient(180deg, #E0F2FE 0%, #F0FDFA 55%, #FEF9C3 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 24,
                    padding: 24,
                  }}
                >
                  <AnimatedLudoBoard
                    size={500}
                    crates={[[6, 4], [8, 10], [3, 6]]}
                    wormholes={[[3, 8], [11, 6]]}
                    pins={[
                      { color: 'red', row: 6, col: 3, scale: 1.1 },
                      { color: 'green', row: 3, col: 8, shielded: true, scale: 1.1 },
                      { color: 'yellow', row: 8, col: 11, scale: 1.1 },
                      { color: 'blue', row: 11, col: 6, scale: 1.1 },
                    ]}
                  />
                  <div
                    style={{
                      padding: '18px 24px',
                      borderRadius: 22,
                      background: '#0F172A',
                      border: '4px solid #FACC15',
                      color: '#FFFFFF',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 24, color: '#FACC15' }}>
                      DROP YOUR REAL GAMEPLAY CLIP HERE
                    </div>
                    <div style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 19, marginTop: 6, opacity: 0.9 }}>
                      Put your phone recording in public/clips/gameplay.mp4
                      <br />
                      and set clipFileName = &quot;clips/gameplay.mp4&quot;
                    </div>
                  </div>
                </div>
              )}
            </PhoneStage3D>
          </div>

          {/* Mid-Reel Retention Callout Pill */}
          <Sequence from={Math.round(4.2 * fps)} durationInFrames={Math.round(3.4 * fps)}>
            <div
              style={{
                position: 'absolute',
                bottom: 390,
                left: 0,
                right: 0,
                display: 'flex',
                justifyContent: 'center',
                zIndex: 45,
              }}
            >
              <div
                style={{
                  padding: '16px 38px',
                  borderRadius: 999,
                  background: 'linear-gradient(180deg, #FEF08A 0%, #F59E0B 100%)',
                  border: '5px solid #111827',
                  boxShadow: '0 8px 0 #111827',
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 900,
                  fontSize: 34,
                  color: '#111827',
                }}
              >
                {midCallout}
              </div>
            </div>
          </Sequence>
        </AbsoluteFill>
      ) : (
        <Sequence from={Math.round(11.4 * fps)}>
          <PromoEndCard
            ctaText={ctaText}
            handleText={handleText}
            tagline="Real Matches · Zero Mercy · Play Free With Friends"
          />
        </Sequence>
      )}

      <SafeZoneOverlay visible={showSafeZones} />
    </AbsoluteFill>
  );
};
