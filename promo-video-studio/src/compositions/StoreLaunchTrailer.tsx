import React from 'react';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  Sequence,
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

export const storeLaunchTrailerSchema = z.object({
  ctaText: z.string().default('DOWNLOAD LUDO CROWN'),
  handleText: z.string().default('@LudoCrownGame'),
  audioTrackPath: z.string().default(''),
  showSafeZones: z.boolean().default(false),
});

export type StoreLaunchTrailerProps = z.infer<typeof storeLaunchTrailerSchema>;

export const StoreLaunchTrailer: React.FC<StoreLaunchTrailerProps> = ({
  ctaText,
  handleText,
  audioTrackPath,
  showSafeZones,
}) => {
  const frame = useCurrentFrame();
  const { fps, height, durationInFrames } = useVideoConfig();
  const timeSec = frame / fps;
  const isFeed4x5 = height < 1500;

  const beat = timeSec < 3.8 ? 0 : timeSec < 7.6 ? 1 : timeSec < 11.4 ? 2 : 3;

  const beatMeta = [
    {
      mode: 'sunlit' as const,
      glow: 'rgba(56, 189, 248, 0.35)',
      badge: 'CLASSIC & QUICK LUDO',
      badgeGrad: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
      headline: 'SMOOTH 3D TABLETOP',
      sub: '2P, 3P, 4P Online · Pass & Play · Smart Bots',
      highlight: ['3D', 'TABLETOP'],
    },
    {
      mode: 'chaos' as const,
      glow: 'rgba(225, 29, 72, 0.48)',
      badge: 'NO MERCY ARENA',
      badgeGrad: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
      headline: '17 TACTICAL POWERS',
      sub: 'Orbital Strike · Shield · Wormhole · Swap',
      highlight: ['17', 'POWERS'],
    },
    {
      mode: 'cobalt' as const,
      glow: 'rgba(250, 204, 21, 0.38)',
      badge: '2v2 TEAM UP',
      badgeGrad: 'linear-gradient(180deg, #1EA84C 0%, #166534 100%)',
      headline: 'CLUTCH PARTNER ASSIST',
      sub: 'Team Gold vs Team Blue · Climb to Grandmaster',
      highlight: ['PARTNER', 'ASSIST'],
    },
  ][Math.min(2, beat)];

  const pins: AnimatedPin[] = [
    {
      color: 'red',
      row: 6,
      col: interpolate(timeSec, [0.4, 3.4], [1, 4.5], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      }),
      scale: 1.12,
    },
    { color: 'green', row: 3, col: 8, shielded: beat === 1, scale: 1.08 },
    {
      color: 'yellow',
      row: 8,
      col:
        beat === 2
          ? interpolate(timeSec, [8.0, 10.2], [12, 8.2], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          : 11,
      scale: 1.12,
    },
    { color: 'blue', row: 11, col: 6, scale: 1.08 },
  ];

  const blastP = interpolate(timeSec, [4.6, 5.6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <StudioBackdrop mode={beat === 3 ? 'indigo' : beatMeta.mode} accentGlow={beatMeta.glow} />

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

      {beat < 3 ? (
        <AbsoluteFill>
          <div style={{ position: 'absolute', top: isFeed4x5 ? 90 : 210, left: 0, right: 0, zIndex: 30 }}>
            <Sequence from={0} durationInFrames={Math.round(3.8 * fps)}>
              <KineticHeadline
                text={beatMeta.headline}
                highlightWords={beatMeta.highlight}
                pillBadge={beatMeta.badge}
                pillGradient={beatMeta.badgeGrad}
                subtitle={beatMeta.sub}
                size={isFeed4x5 ? 64 : 76}
              />
            </Sequence>
            <Sequence from={Math.round(3.8 * fps)} durationInFrames={Math.round(3.8 * fps)}>
              <KineticHeadline
                text="17 TACTICAL POWERS"
                highlightWords={['17', 'POWERS']}
                accentColor="#FEF08A"
                pillBadge="NO MERCY ARENA"
                pillGradient="linear-gradient(180deg, #FB7185 0%, #BE123C 100%)"
                subtitle="Orbital Strike · Shield · Wormhole · Swap"
                size={isFeed4x5 ? 64 : 76}
              />
            </Sequence>
            <Sequence from={Math.round(7.6 * fps)} durationInFrames={Math.round(3.8 * fps)}>
              <KineticHeadline
                text="CLUTCH PARTNER ASSIST"
                highlightWords={['PARTNER', 'ASSIST']}
                accentColor="#FACC15"
                pillBadge="2v2 TEAM UP"
                pillGradient="linear-gradient(180deg, #1EA84C 0%, #166534 100%)"
                subtitle="Team Gold vs Team Blue · Climb to Grandmaster"
                size={isFeed4x5 ? 64 : 76}
              />
            </Sequence>
          </div>

          <div
            style={{
              position: 'absolute',
              inset: 0,
              top: isFeed4x5 ? 250 : 190,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 20,
            }}
          >
            <PhoneStage3D
              width={isFeed4x5 ? 540 : 620}
              height={isFeed4x5 ? 680 : 840}
              tiltYDeg={interpolate(Math.sin(timeSec * 0.9), [-1, 1], [-4.5, 4.5])}
              glowColor={beatMeta.glow}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  background:
                    beat === 0
                      ? 'linear-gradient(180deg, #E0F2FE 0%, #F0FDFA 100%)'
                      : 'linear-gradient(180deg, #0F172A 0%, #1E293B 100%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 20,
                  paddingTop: 26,
                }}
              >
                <AnimatedLudoBoard
                  size={isFeed4x5 ? 450 : 520}
                  pins={pins}
                  crates={beat === 1 ? [[6, 4], [3, 6], [8, 10], [11, 6]] : []}
                  wormholes={beat === 1 ? [[3, 8], [11, 6]] : undefined}
                  teamLinkOpacity={beat === 2 ? 0.9 : 0}
                  shockwave={
                    beat === 1 && blastP > 0 && blastP < 1
                      ? { row: 8, col: 11, progress: blastP, color: '#E11D48' }
                      : undefined
                  }
                />
                <div
                  style={{
                    padding: '12px 28px',
                    borderRadius: 999,
                    background: '#111827',
                    border: '3px solid #FACC15',
                    color: '#FEF08A',
                    fontFamily: FONT_DISPLAY,
                    fontWeight: 900,
                    fontSize: 22,
                  }}
                >
                  {beat === 0
                    ? '👑 FREE ON iOS & ANDROID'
                    : beat === 1
                      ? '⚡ LOOT ? CRATES · TRIGGER POWERS'
                      : '🤝 FINISH EARLY · CONTROL ALLY PINS'}
                </div>
              </div>
            </PhoneStage3D>
          </div>
        </AbsoluteFill>
      ) : (
        <Sequence from={Math.round(11.4 * fps)}>
          <PromoEndCard
            ctaText={ctaText}
            handleText={handleText}
            tagline="Classic Ludo · No Mercy · 2v2 Team Up · Crown Pass"
          />
        </Sequence>
      )}

      <SafeZoneOverlay visible={showSafeZones} />
    </AbsoluteFill>
  );
};
