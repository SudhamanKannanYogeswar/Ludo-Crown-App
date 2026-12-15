import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { z } from 'zod';
import { KineticHeadline } from '../components/KineticHeadline';
import { PromoEndCard } from '../components/PromoEndCard';
import { LIVE_WEB_URL, RealModeUICard } from '../components/RealGameAssets';
import { SafeZoneOverlay, StudioBackdrop } from '../components/StudioTheme';

export const reelModesShowcaseSchema = z.object({
  ctaText: z.string().default('PLAY FREE ON GOOGLE PLAY'),
  handleText: z.string().default('@LudoCrownGame'),
  enableSfx: z.boolean().default(true),
  audioTrackPath: z.string().default(''),
  showSafeZones: z.boolean().default(false),
});

export type ReelModesShowcaseProps = z.infer<typeof reelModesShowcaseSchema>;

const MODES = [
  {
    mode: 'chase' as const,
    startSec: 1.8,
    endSec: 3.7,
    backdrop: 'cobalt' as const,
    glow: 'rgba(34, 197, 94, 0.45)',
    topBadge: 'MODE 1 · CHASE',
    headline: '4-MINUTE CROWN HUNT',
    highlight: ['CROWN', 'HUNT'],
    badgeGrad: 'linear-gradient(180deg, #4ADE80 0%, #15803D 100%)',
    title: 'Chase Mode',
    subtitle: '4m Score Sprint → Crown Hunt',
    ruleBannerTitle: '⚡ FAST SCORE SPRINT + CROWN RACE',
    ruleBannerCopy: 'Score capture combos & mystery crates in 4 minutes, then sprint for the Crown!',
    ctaLabel: 'PLAY CHASE',
    accentBg: '#DCFCE7',
    accentBorder: '#4ADE80',
    ctaGradient: 'linear-gradient(180deg, #22C55E 0%, #15803D 100%)',
  },
  {
    mode: 'royale' as const,
    startSec: 3.7,
    endSec: 5.6,
    backdrop: 'chaos' as const,
    glow: 'rgba(225, 29, 72, 0.52)',
    topBadge: 'MODE 2 · ROYALE',
    headline: '4 LIVES · LAST STANDING',
    highlight: ['4', 'LIVES'],
    badgeGrad: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
    title: 'Royale Arena',
    subtitle: 'Survival Ludo · 4 Hearts',
    ruleBannerTitle: '💀 EVERY STRIKE BURNS A HEART',
    ruleBannerCopy: 'Lose all 4 lives and you are eliminated. Outlast every rival on the board!',
    ctaLabel: 'ENTER ROYALE',
    accentBg: '#FFE4E6',
    accentBorder: '#FB7185',
    ctaGradient: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
  },
  {
    mode: 'draft' as const,
    startSec: 5.6,
    endSec: 7.5,
    backdrop: 'indigo' as const,
    glow: 'rgba(59, 130, 246, 0.48)',
    topBadge: 'MODE 3 · DRAFT',
    headline: 'BUILD YOUR 17-POWER DECK',
    highlight: ['17-POWER', 'DECK'],
    badgeGrad: 'linear-gradient(180deg, #60A5FA 0%, #1D4ED8 100%)',
    title: 'Power Draft',
    subtitle: 'Custom Tactical Loadout',
    ruleBannerTitle: '🃏 DRAFT YOUR FAVORITE POWERS',
    ruleBannerCopy: 'Pick Wormhole, Orbital Strike, Cluster Grenade & Iron Shield before rolling!',
    ctaLabel: 'DRAFT DECK',
    accentBg: '#DBEAFE',
    accentBorder: '#60A5FA',
    ctaGradient: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
  },
  {
    mode: 'team2v2' as const,
    startSec: 7.5,
    endSec: 9.5,
    backdrop: 'gold' as const,
    glow: 'rgba(250, 204, 21, 0.5)',
    topBadge: 'MODE 4 · 2v2 TEAM UP',
    headline: 'PARTNER ASSIST CLUTCH',
    highlight: ['PARTNER', 'ASSIST'],
    badgeGrad: 'linear-gradient(180deg, #FACC15 0%, #D97706 100%)',
    title: '2v2 Partner Assist',
    subtitle: 'Team Gold vs Team Blue',
    ruleBannerTitle: '🤝 FINISH EARLY → MOVE ALLY PINS',
    ruleBannerCopy: 'Get all 4 pins Home first, then take control of your teammate’s pins for the win!',
    ctaLabel: 'TEAM UP 2v2',
    accentBg: '#FEF9C3',
    accentBorder: '#FACC15',
    ctaGradient: 'linear-gradient(180deg, #F59E0B 0%, #B45309 100%)',
  },
];

export const ReelModesShowcase: React.FC<ReelModesShowcaseProps> = ({
  ctaText,
  handleText,
  enableSfx,
  audioTrackPath,
  showSafeZones,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const timeSec = frame / fps;

  const isIntro = timeSec < 1.8;
  const isEnd = timeSec >= 9.5;
  const activeMode = MODES.find((m) => timeSec >= m.startSec && timeSec < m.endSec);

  const cutFrames = [
    Math.round(1.8 * fps),
    Math.round(3.7 * fps),
    Math.round(5.6 * fps),
    Math.round(7.5 * fps),
    Math.round(9.5 * fps),
  ];
  let flash = 0;
  for (const cf of cutFrames) {
    if (frame >= cf && frame <= cf + 8) {
      flash = Math.max(flash, interpolate(frame, [cf, cf + 8], [0.58, 0], { extrapolateRight: 'clamp' }));
    }
  }

  return (
    <AbsoluteFill style={{ background: '#0B1120', overflow: 'hidden' }}>
      {audioTrackPath.trim() !== '' && (
        <Audio
          src={staticFile(audioTrackPath.trim())}
          volume={(f) =>
            interpolate(f, [0, 15, durationInFrames - 40, durationInFrames], [0, 0.72, 0.72, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          }
        />
      )}

      {enableSfx && (
        <>
          <Sequence from={4} durationInFrames={54}>
            <Audio src={staticFile('audio/dice-roll.wav')} volume={0.9} />
          </Sequence>
          {cutFrames.slice(0, 4).map((cf) => (
            <Sequence key={`w-${cf}`} from={cf} durationInFrames={22}>
              <Audio src={staticFile('audio/whoosh-cut.wav')} volume={0.85} />
            </Sequence>
          ))}
          <Sequence from={cutFrames[4]} durationInFrames={85}>
            <Audio src={staticFile('audio/crown-fanfare.wav')} volume={0.92} />
          </Sequence>
        </>
      )}

      {isIntro && (
        <AbsoluteFill>
          <Img
            src={staticFile('brand/hero-banner.jpg')}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: 'blur(8px) brightness(0.45)',
              transform: `scale(${interpolate(timeSec, [0, 1.8], [1.18, 1.05])})`,
            }}
          />
          <AbsoluteFill
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 36,
              paddingBottom: 110,
            }}
          >
            <KineticHeadline
              text="4 WILD WAYS TO PLAY LUDO"
              highlightWords={['4', 'WILD']}
              accentColor="#FACC15"
              pillBadge="LUDO CROWN · NO MERCY"
              pillGradient="linear-gradient(180deg, #FB7185 0%, #BE123C 100%)"
              subtitle="Chase · Royale · Draft · 2v2 Partner Assist"
              size={92}
            />
            <div
              style={{
                width: 880,
                height: 460,
                borderRadius: 40,
                overflow: 'hidden',
                border: '8px solid #111827',
                boxShadow: '0 16px 0 #111827',
              }}
            >
              <Img
                src={staticFile('brand/hero-banner.jpg')}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </div>
          </AbsoluteFill>
        </AbsoluteFill>
      )}

      {activeMode && (
        <AbsoluteFill>
          <StudioBackdrop mode={activeMode.backdrop} accentGlow={activeMode.glow} />
          {(() => {
            const sf = Math.round(activeMode.startSec * fps);
            const lf = Math.max(0, frame - sf);
            const sp = spring({ frame: lf, fps, config: { damping: 11, stiffness: 230, mass: 0.7 } });
            const zPunch = interpolate(lf, [0, 18, 110], [1.14, 1.0, 1.04], { extrapolateRight: 'clamp' });
            return (
              <AbsoluteFill
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 44,
                  paddingBottom: 150,
                  transform: `scale(${zPunch})`,
                }}
              >
                <Sequence from={sf} durationInFrames={Math.round((activeMode.endSec - activeMode.startSec) * fps) + 2}>
                  <KineticHeadline
                    text={activeMode.headline}
                    highlightWords={activeMode.highlight}
                    accentColor="#FACC15"
                    pillBadge={activeMode.topBadge}
                    pillGradient={activeMode.badgeGrad}
                    size={82}
                  />
                </Sequence>
                <div
                  style={{
                    transform: `translateY(${interpolate(sp, [0, 1], [110, 0])}px) scale(${interpolate(sp, [0, 1], [0.82, 1])})`,
                    opacity: sp,
                  }}
                >
                  <RealModeUICard
                    mode={activeMode.mode}
                    title={activeMode.title}
                    subtitle={activeMode.subtitle}
                    ruleBannerTitle={activeMode.ruleBannerTitle}
                    ruleBannerCopy={activeMode.ruleBannerCopy}
                    ctaLabel={activeMode.ctaLabel}
                    accentBg={activeMode.accentBg}
                    accentBorder={activeMode.accentBorder}
                    ctaGradient={activeMode.ctaGradient}
                  />
                </div>
              </AbsoluteFill>
            );
          })()}
        </AbsoluteFill>
      )}

      {isEnd && (
        <AbsoluteFill>
          <StudioBackdrop mode="indigo" accentGlow="rgba(250, 204, 21, 0.45)" />
          <Sequence from={Math.round(9.5 * fps)}>
            <PromoEndCard
              ctaText={ctaText}
              handleText={handleText}
              tagline="Chase · Royale · Draft · 2v2 Team Up · 17 Powers"
              webUrl={LIVE_WEB_URL}
            />
          </Sequence>
        </AbsoluteFill>
      )}

      {flash > 0.01 && (
        <AbsoluteFill style={{ background: '#FFFFFF', opacity: flash, pointerEvents: 'none', zIndex: 900 }} />
      )}

      <SafeZoneOverlay visible={showSafeZones} />
    </AbsoluteFill>
  );
};
