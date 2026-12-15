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
import { FONT_BODY, FONT_DISPLAY, SafeZoneOverlay, StudioBackdrop } from '../components/StudioTheme';
import { getPowerByDay, SUIT_THEME } from '../data/powers';

export const powerSpotlightSchema = z.object({
  powerDay: z.number().int().min(1).max(17).default(1),
  ctaText: z.string().default('COMMENT WHICH POWER NEXT!'),
  handleText: z.string().default('@LudoCrownGame'),
  audioTrackPath: z.string().default(''),
  showSafeZones: z.boolean().default(false),
});

export type PowerSpotlightProps = z.infer<typeof powerSpotlightSchema>;

export const PowerSpotlight: React.FC<PowerSpotlightProps> = ({
  powerDay,
  ctaText,
  handleText,
  audioTrackPath,
  showSafeZones,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const timeSec = frame / fps;

  const power = getPowerByDay(powerDay);
  const suit = SUIT_THEME[power.suit];
  const backdropMode =
    power.suit === 'attack'
      ? 'chaos'
      : power.suit === 'defense'
        ? 'cobalt'
        : power.suit === 'control'
          ? 'indigo'
          : 'gold';

  const isEndCard = timeSec >= 8.8;
  const fxActive = timeSec >= 3.6;
  const fxProgress = interpolate(timeSec, [3.55, 4.75], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const shake =
    power.suit === 'attack' && timeSec >= 3.6 && timeSec <= 4.25
      ? interpolate(timeSec, [3.6, 4.25], [18, 0], { extrapolateRight: 'clamp' })
      : 0;

  const cardPop = spring({
    frame: Math.max(0, frame - Math.round(0.9 * fps)),
    fps,
    config: { damping: 12, stiffness: 200 },
  });

  const demoPins: AnimatedPin[] = [
    {
      color: 'red',
      row: 6,
      col:
        power.vfxStyle === 'nitro' && fxActive
          ? interpolate(timeSec, [3.6, 4.5], [2, 5], { extrapolateRight: 'clamp' })
          : power.vfxStyle === 'dodge' && fxActive
            ? interpolate(timeSec, [3.6, 4.2], [2, 4], { extrapolateRight: 'clamp' })
            : 2,
      shielded: (power.vfxStyle === 'shield' || power.vfxStyle === 'cleanse') && fxActive,
      scale: 1.15,
    },
    {
      color: 'blue',
      row:
        power.vfxStyle === 'swap' && fxActive
          ? 6
          : power.suit === 'attack' && fxActive
            ? 10.9
            : 8,
      col:
        power.vfxStyle === 'swap' && fxActive
          ? 2
          : power.suit === 'attack' && fxActive
            ? 1.9
            : 11,
      frozen: power.vfxStyle === 'freeze' && fxActive,
      scale: 1.12,
    },
    {
      color: 'green',
      row: 3,
      col: 8,
      frozen: power.vfxStyle === 'freeze' && fxActive,
      scale: 1.05,
    },
    {
      color: 'yellow',
      row: 12,
      col: 8,
      scale: 1.05,
    },
  ];

  return (
    <AbsoluteFill>
      <StudioBackdrop mode={backdropMode} accentGlow={suit.glow} />

      {audioTrackPath.trim() !== '' && (
        <Audio
          src={staticFile(audioTrackPath.trim())}
          volume={(f) =>
            interpolate(f, [0, 15, durationInFrames - 40, durationInFrames], [0, 0.85, 0.85, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          }
        />
      )}

      {!isEndCard ? (
        <AbsoluteFill>
          {/* Top Series Header */}
          <div style={{ position: 'absolute', top: 210, left: 0, right: 0, zIndex: 30 }}>
            <KineticHeadline
              text={power.name.toUpperCase()}
              highlightWords={power.name.toUpperCase().split(' ')}
              accentColor="#FEF08A"
              subtitle={power.hookLine}
              pillBadge={`DAY ${power.day}/17 · ${suit.label}`}
              pillGradient={`linear-gradient(180deg, ${suit.top} 0%, ${suit.bottom} 100%)`}
              pillTextColor={suit.textColor}
              size={84}
            />
          </div>

          {/* Center 3D Board Showcase */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              top: 120,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 20,
            }}
          >
            <PhoneStage3D
              width={610}
              height={760}
              tiltYDeg={interpolate(Math.sin(timeSec * 1.1), [-1, 1], [-4, 4])}
              shakeIntensity={shake}
              glowColor={suit.glow}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  background: 'linear-gradient(180deg, #0F172A 0%, #1E293B 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingTop: 28,
                }}
              >
                <AnimatedLudoBoard
                  size={520}
                  pins={demoPins}
                  crates={[
                    [6, 4],
                    [8, 10],
                    [3, 6],
                  ]}
                  wormholes={power.vfxStyle === 'wormhole' && fxActive ? [[3, 8], [11, 6]] : undefined}
                  wall={power.vfxStyle === 'wall' && fxActive ? [8, 10] : undefined}
                  landmine={power.vfxStyle === 'mine' ? [8, 11] : undefined}
                  fireTrail={power.vfxStyle === 'fire' && fxActive ? [[6, 1], [6, 2], [6, 3]] : []}
                  strikeTarget={
                    (power.vfxStyle === 'strike' || power.vfxStyle === 'lightning') &&
                    fxProgress > 0 &&
                    fxProgress < 1
                      ? { row: 8, col: 11, progress: fxProgress }
                      : undefined
                  }
                  shockwave={
                    fxProgress > 0 && fxProgress < 1
                      ? {
                          row: power.suit === 'defense' || power.suit === 'utility' ? 6 : 8,
                          col: power.suit === 'defense' || power.suit === 'utility' ? 2 : 11,
                          progress: fxProgress,
                          color: suit.mid,
                        }
                      : undefined
                  }
                />
              </div>
            </PhoneStage3D>
          </div>

          {/* Bottom Tactile Power Card Callout (Safely Above Reels Caption Bar) */}
          <div
            style={{
              position: 'absolute',
              bottom: 370,
              left: 0,
              right: 0,
              display: 'flex',
              justifyContent: 'center',
              zIndex: 40,
            }}
          >
            <div
              style={{
                width: 860,
                borderRadius: 34,
                padding: '26px 34px',
                background: `linear-gradient(180deg, ${suit.top} 0%, ${suit.bottom} 100%)`,
                border: '6px solid #111827',
                boxShadow: '0 12px 0 #111827, inset 0 4px 0 rgba(255,255,255,0.35)',
                color: suit.textColor,
                transform: `scale(${cardPop})`,
                display: 'flex',
                alignItems: 'center',
                gap: 24,
              }}
            >
              <div
                style={{
                  minWidth: 118,
                  height: 100,
                  borderRadius: 24,
                  background: 'rgba(15,23,42,0.22)',
                  border: '4px solid #111827',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 900,
                  fontSize: 38,
                }}
              >
                {power.badge}
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontWeight: 900,
                    fontSize: 34,
                    lineHeight: 1.1,
                  }}
                >
                  {power.name}
                </div>
                <div
                  style={{
                    fontFamily: FONT_BODY,
                    fontWeight: 700,
                    fontSize: 25,
                    marginTop: 6,
                    lineHeight: 1.25,
                    opacity: 0.95,
                  }}
                >
                  {power.description}
                </div>
              </div>
            </div>
          </div>
        </AbsoluteFill>
      ) : (
        <Sequence from={Math.round(8.8 * fps)}>
          <PromoEndCard
            ctaText={ctaText}
            handleText={handleText}
            tagline={`Episode ${power.day}/17 · ${power.name}`}
          />
        </Sequence>
      )}

      <SafeZoneOverlay visible={showSafeZones} />
    </AbsoluteFill>
  );
};
