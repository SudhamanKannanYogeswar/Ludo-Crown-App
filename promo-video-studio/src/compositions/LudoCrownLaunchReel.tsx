import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  interpolate,
  OffthreadVideo,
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
import {
  LIVE_WEB_URL,
  RealModeUICard,
  RealPowerIconBadge,
} from '../components/RealGameAssets';
import { FONT_BODY, FONT_DISPLAY, SafeZoneOverlay, StudioBackdrop } from '../components/StudioTheme';
import { buildTrackSteps, sampleHopPath } from '../data/ludoTrack';
import { PowerSuit } from '../data/powers';

export const ludoCrownLaunchReelSchema = z.object({
  gameplayClipPath: z.string().default(''),
  clipStartSeconds: z.number().min(0).default(0),
  keepClipAudio: z.boolean().default(false),
  ctaText: z.string().default('PLAY FREE ON GOOGLE PLAY'),
  handleText: z.string().default('@LudoCrownGame'),
  enableSfx: z.boolean().default(true),
  audioTrackPath: z.string().default(''),
  showSafeZones: z.boolean().default(false),
});

export type LudoCrownLaunchReelProps = z.infer<typeof ludoCrownLaunchReelSchema>;

// Rule-accurate outer-track path: Red hops [6,2] -> [6,3] -> [6,4] to smash the [?] mystery crate!
const RED_CRATE_SMASH_PATH = buildTrackSteps(1, 2);

const FLOATING_POWERS: Array<{
  powerId: string;
  label: string;
  suit: PowerSuit;
  badgeText: string;
  left?: number;
  right?: number;
  top: number;
  rotation: number;
  delaySec: number;
}> = [
  {
    powerId: 'wormhole_portal',
    label: 'Wormhole',
    suit: 'control',
    badgeText: 'WARP',
    left: 26,
    top: 470,
    rotation: -7,
    delaySec: 3.75,
  },
  {
    powerId: 'instant_kill',
    label: 'Orbital Strike',
    suit: 'attack',
    badgeText: 'KO',
    right: 22,
    top: 560,
    rotation: 6,
    delaySec: 4.05,
  },
  {
    powerId: 'cluster_grenade',
    label: 'Grenade',
    suit: 'attack',
    badgeText: 'AOE',
    left: 22,
    top: 1185,
    rotation: 5,
    delaySec: 4.4,
  },
  {
    powerId: 'pin_swap',
    label: 'Swap',
    suit: 'control',
    badgeText: 'SWAP',
    right: 26,
    top: 1255,
    rotation: -6,
    delaySec: 4.75,
  },
  {
    powerId: 'iron_shield',
    label: 'Iron Shield',
    suit: 'defense',
    badgeText: 'DEF',
    left: 34,
    top: 1365,
    rotation: -4,
    delaySec: 5.1,
  },
  {
    powerId: 'lucky_six',
    label: 'Lucky 6',
    suit: 'utility',
    badgeText: '6!',
    right: 34,
    top: 1415,
    rotation: 5,
    delaySec: 5.45,
  },
];

const MODE_CUTS: Array<{
  mode: 'chase' | 'royale' | 'draft' | 'team2v2';
  topBadge: string;
  headline: string;
  highlight: string[];
  badgeGrad: string;
  backdrop: 'cobalt' | 'chaos' | 'indigo' | 'gold';
  glow: string;
  title: string;
  subtitle: string;
  ruleBannerTitle: string;
  ruleBannerCopy: string;
  ctaLabel: string;
  accentBg: string;
  accentBorder: string;
  ctaGradient: string;
  startSec: number;
  endSec: number;
}> = [
  {
    mode: 'chase',
    topBadge: 'MODE 1 OF 4 · FAST ACTION',
    headline: 'CHASE SPRINT',
    highlight: ['CHASE'],
    badgeGrad: 'linear-gradient(180deg, #4ADE80 0%, #15803D 100%)',
    backdrop: 'cobalt',
    glow: 'rgba(34, 197, 94, 0.45)',
    title: 'Chase Mode',
    subtitle: '4m Score Sprint → Crown Hunt',
    ruleBannerTitle: '⚡ 4-MINUTE SPRINT + SUDDEN CROWN HUNT',
    ruleBannerCopy: 'Stack capture combos & crate points fast — then race for the Golden Crown!',
    ctaLabel: 'PLAY CHASE',
    accentBg: '#DCFCE7',
    accentBorder: '#4ADE80',
    ctaGradient: 'linear-gradient(180deg, #22C55E 0%, #15803D 100%)',
    startSec: 7.5,
    endSec: 8.6,
  },
  {
    mode: 'royale',
    topBadge: 'MODE 2 OF 4 · SURVIVAL',
    headline: 'NO MERCY ROYALE',
    highlight: ['ROYALE'],
    badgeGrad: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
    backdrop: 'chaos',
    glow: 'rgba(225, 29, 72, 0.5)',
    title: 'Royale Arena',
    subtitle: 'Last Standing · 4 Lives',
    ruleBannerTitle: '💀 LOSE ALL 4 HEARTS & YOU ARE OUT',
    ruleBannerCopy: 'Every capture or Orbital Strike burns a heart. Outlast every rival on the board!',
    ctaLabel: 'ENTER ROYALE',
    accentBg: '#FFE4E6',
    accentBorder: '#FB7185',
    ctaGradient: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
    startSec: 8.6,
    endSec: 9.7,
  },
  {
    mode: 'draft',
    topBadge: 'MODE 3 OF 4 · STRATEGY',
    headline: 'CUSTOM DRAFT',
    highlight: ['DRAFT'],
    badgeGrad: 'linear-gradient(180deg, #60A5FA 0%, #1D4ED8 100%)',
    backdrop: 'indigo',
    glow: 'rgba(59, 130, 246, 0.48)',
    title: 'Power Draft',
    subtitle: 'Build Your Own 17-Power Deck',
    ruleBannerTitle: '🃏 HAND-PICK YOUR CHAOS LOADOUT',
    ruleBannerCopy: 'Draft Wormhole, Orbital Strike, Grenade & Shield before the first dice roll!',
    ctaLabel: 'DRAFT DECK',
    accentBg: '#DBEAFE',
    accentBorder: '#60A5FA',
    ctaGradient: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
    startSec: 9.7,
    endSec: 10.8,
  },
  {
    mode: 'team2v2',
    topBadge: 'MODE 4 OF 4 · CO-OP CLUTCH',
    headline: '2v2 PARTNER ASSIST',
    highlight: ['2v2', 'ASSIST'],
    badgeGrad: 'linear-gradient(180deg, #FACC15 0%, #D97706 100%)',
    backdrop: 'gold',
    glow: 'rgba(250, 204, 21, 0.48)',
    title: '2v2 Team Up',
    subtitle: 'Team Gold vs Team Blue',
    ruleBannerTitle: '🤝 FINISH EARLY → CONTROL ALLY PINS',
    ruleBannerCopy: 'Once all 4 of your pins hit Home, your rolls drive your partner to victory!',
    ctaLabel: 'TEAM UP 2v2',
    accentBg: '#FEF9C3',
    accentBorder: '#FACC15',
    ctaGradient: 'linear-gradient(180deg, #F59E0B 0%, #B45309 100%)',
    startSec: 10.8,
    endSec: 12.0,
  },
];

export const LudoCrownLaunchReel: React.FC<LudoCrownLaunchReelProps> = ({
  gameplayClipPath,
  clipStartSeconds,
  keepClipAudio,
  ctaText,
  handleText,
  enableSfx,
  audioTrackPath,
  showSafeZones,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const timeSec = frame / fps;
  const hasRealClip = gameplayClipPath.trim() !== '';

  // Frame timestamps (60fps -> 1080 frames total = 18.0s)
  const fHookSlam = Math.round(1.25 * fps); // 75
  const fAct2 = Math.round(2.5 * fps); // 150
  const fCrateSmash = Math.round(3.7 * fps); // 222
  const fStrikeBoom = Math.round(5.05 * fps); // 303
  const fAct3 = Math.round(7.5 * fps); // 450
  const fCut2 = Math.round(8.6 * fps); // 516
  const fCut3 = Math.round(9.7 * fps); // 582
  const fCut4 = Math.round(10.8 * fps); // 648
  const fAct4 = Math.round(12.0 * fps); // 720
  const fEndCard = Math.round(13.7 * fps); // 822

  // Screen shake helper on beat impacts
  const hookShake =
    timeSec >= 1.25 && timeSec <= 1.65
      ? interpolate(timeSec, [1.25, 1.65], [22, 0], { extrapolateRight: 'clamp' })
      : 0;
  const act2CrateShake =
    timeSec >= 3.7 && timeSec <= 4.05
      ? interpolate(timeSec, [3.7, 4.05], [14, 0], { extrapolateRight: 'clamp' })
      : 0;
  const act2StrikeShake =
    timeSec >= 5.05 && timeSec <= 5.55
      ? interpolate(timeSec, [5.05, 5.55], [22, 0], { extrapolateRight: 'clamp' })
      : 0;
  const crownBurstShake =
    timeSec >= 13.0 && timeSec <= 13.45
      ? interpolate(timeSec, [13.0, 13.45], [16, 0], { extrapolateRight: 'clamp' })
      : 0;

  const globalShake = Math.max(hookShake, act2CrateShake, act2StrikeShake, crownBurstShake);
  const shakeX = globalShake > 0 ? Math.sin(frame * 2.9) * globalShake : 0;
  const shakeY = globalShake > 0 ? Math.cos(frame * 3.4) * globalShake * 0.7 : 0;

  // Hard white beat-flash on transitions
  const beatFlashFrames = [fHookSlam, fAct2, fAct3, fCut2, fCut3, fCut4, fAct4, fEndCard];
  let flashOpacity = 0;
  for (const bf of beatFlashFrames) {
    if (frame >= bf && frame <= bf + 9) {
      flashOpacity = Math.max(
        flashOpacity,
        interpolate(frame, [bf, bf + 9], [0.62, 0], { extrapolateRight: 'clamp' })
      );
    }
  }

  // --- ACT 1: 0.0s - 2.5s (Hook) ---
  const hookSecondHalf = timeSec >= 1.25;
  const hookSlamSpring = spring({
    frame: Math.max(0, frame - fHookSlam),
    fps,
    config: { damping: 10, stiffness: 250, mass: 0.7 },
  });
  const bgPanX = Math.sin(timeSec * 4.2) * 55;
  const bgPanY = Math.cos(timeSec * 3.5) * 42;
  const bgZoom = interpolate(timeSec, [0, 1.25, 1.3, 2.5], [1.18, 1.34, 1.42, 1.24], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // --- ACT 2: 2.5s - 7.5s (17 Arena Powers + 1.4x Zoom Punch) ---
  const act2Frame = Math.max(0, frame - fAct2);
  const act2Enter = spring({
    frame: act2Frame,
    fps,
    config: { damping: 13, stiffness: 220, mass: 0.75 },
  });
  const act2CameraZoom = interpolate(
    timeSec,
    [2.5, 3.45, 3.85, 6.2, 7.15, 7.5],
    [0.98, 1.02, 1.4, 1.38, 1.06, 1.02],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    }
  );
  const act2PanY = interpolate(timeSec, [3.45, 3.85, 6.2, 7.15], [0, -28, -28, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Rule-accurate Act 2 fallback board choreography (when gameplay.mp4 isn't supplied yet)
  const crateHopT = interpolate(timeSec, [2.85, 3.7], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const redCratePos = sampleHopPath(RED_CRATE_SMASH_PATH, crateHopT);
  const crateSmashed = timeSec >= 3.7;
  const wormholeActive = timeSec >= 3.85;
  const strikeProgress = interpolate(timeSec, [4.75, 5.65], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const blueStruck = timeSec >= 5.1;
  const grenadeBlastTiles: [number, number][] =
    timeSec >= 5.05 && timeSec <= 6.3 ? [[14, 7], [14, 8], [13, 8], [14, 6]] : [];

  const act2Pins: AnimatedPin[] = [
    {
      color: 'red',
      row: redCratePos.row,
      col: redCratePos.col,
      lift: redCratePos.lift,
      scale: 1.16,
    },
    {
      color: 'blue',
      row: blueStruck ? 10.9 : 14,
      col: blueStruck ? 1.9 : 7,
      scale: 1.15,
    },
    { color: 'green', row: 3, col: 8, scale: 1.06 },
    { color: 'yellow', row: 8, col: 10, scale: 1.06 },
  ];

  // --- ACT 4A: 12.0s - 13.7s (All 4 Pawns Converging into Center Crown) ---
  const crownRaceT = interpolate(timeSec, [12.08, 13.05], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.25, 1, 0.5, 1),
  });
  const crownZoom = interpolate(timeSec, [12.0, 13.15, 13.7], [1.05, 2.25, 2.55], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const crownBurstP = interpolate(timeSec, [12.98, 13.68], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const finalePins: AnimatedPin[] = [
    {
      color: 'red',
      row: 7,
      col: interpolate(crownRaceT, [0, 1], [3.6, 6.65]),
      lift: Math.sin(crownRaceT * Math.PI * 3) * 0.45 * (1 - crownRaceT),
      scale: 1.2,
    },
    {
      color: 'green',
      row: interpolate(crownRaceT, [0, 1], [3.6, 6.65]),
      col: 7,
      lift: Math.sin(crownRaceT * Math.PI * 3) * 0.45 * (1 - crownRaceT),
      scale: 1.2,
    },
    {
      color: 'yellow',
      row: 7,
      col: interpolate(crownRaceT, [0, 1], [10.4, 7.35]),
      lift: Math.sin(crownRaceT * Math.PI * 3) * 0.45 * (1 - crownRaceT),
      scale: 1.2,
    },
    {
      color: 'blue',
      row: interpolate(crownRaceT, [0, 1], [10.4, 7.35]),
      col: 7,
      lift: Math.sin(crownRaceT * Math.PI * 3) * 0.45 * (1 - crownRaceT),
      scale: 1.2,
    },
  ];

  const activeModeCut = MODE_CUTS.find((m) => timeSec >= m.startSec && timeSec < m.endSec);

  return (
    <AbsoluteFill style={{ background: '#0B1120', overflow: 'hidden' }}>
      {/* Optional Background Music Bed */}
      {audioTrackPath.trim() !== '' && (
        <Audio
          src={staticFile(audioTrackPath.trim())}
          volume={(f) =>
            interpolate(f, [0, 18, durationInFrames - 45, durationInFrames], [0, 0.72, 0.72, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          }
        />
      )}

      {/* Real Beat-Synced SFX Layer */}
      {enableSfx && (
        <>
          <Sequence from={6} durationInFrames={54}>
            <Audio src={staticFile('audio/dice-roll.wav')} volume={0.95} />
          </Sequence>
          <Sequence from={fHookSlam} durationInFrames={50}>
            <Audio src={staticFile('audio/impact-boom.wav')} volume={0.95} />
          </Sequence>
          <Sequence from={fAct2} durationInFrames={22}>
            <Audio src={staticFile('audio/whoosh-cut.wav')} volume={0.8} />
          </Sequence>
          <Sequence from={fCrateSmash} durationInFrames={48}>
            <Audio src={staticFile('audio/crate-smash.wav')} volume={0.92} />
          </Sequence>
          <Sequence from={fStrikeBoom} durationInFrames={50}>
            <Audio src={staticFile('audio/impact-boom.wav')} volume={0.95} />
          </Sequence>
          {[fAct3, fCut2, fCut3, fCut4].map((cf) => (
            <Sequence key={`whoosh-${cf}`} from={cf} durationInFrames={22}>
              <Audio src={staticFile('audio/whoosh-cut.wav')} volume={0.85} />
            </Sequence>
          ))}
          <Sequence from={fAct4} durationInFrames={90}>
            <Audio src={staticFile('audio/crown-fanfare.wav')} volume={0.95} />
          </Sequence>
        </>
      )}

      {/* Global Impact Shake Wrapper */}
      <AbsoluteFill style={{ transform: `translate3d(${shakeX}px, ${shakeY}px, 0)` }}>
        {/* ============================================================ */}
        {/* ACT 1: 0.0s - 2.5s · KINETIC HOOK SLAM + REAL GAME BANNER    */}
        {/* ============================================================ */}
        {timeSec < 2.5 && (
          <AbsoluteFill>
            {/* Blurred fast-moving loop of real Ludo Crown tabletop */}
            <AbsoluteFill style={{ overflow: 'hidden' }}>
              <Img
                src={staticFile(hookSecondHalf ? 'brand/hero-banner.jpg' : 'brand/hero-table.jpg')}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  filter: hookSecondHalf ? 'blur(9px) brightness(0.45)' : 'blur(11px) brightness(0.5)',
                  transform: `translate3d(${bgPanX}px, ${bgPanY}px, 0) scale(${bgZoom}) rotate(${Math.sin(timeSec * 3) * 3}deg)`,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: hookSecondHalf
                    ? 'radial-gradient(circle at 50% 48%, rgba(225,29,72,0.42) 0%, rgba(11,17,32,0.82) 78%)'
                    : 'radial-gradient(circle at 50% 48%, rgba(56,189,248,0.28) 0%, rgba(11,17,32,0.8) 78%)',
                }}
              />
            </AbsoluteFill>

            {!hookSecondHalf ? (
              <AbsoluteFill
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 36,
                  paddingBottom: 90,
                }}
              >
                <div style={{ transform: `scale(${interpolate(timeSec, [0, 0.35], [0.4, 1.25], { extrapolateRight: 'clamp' })})` }}>
                  <MiniDie3D value={Math.min(6, Math.max(1, (Math.floor(frame / 4) % 6) + 1))} size={136} goldenSix spinning />
                </div>
                <KineticHeadline
                  text="THINK YOU KNOW LUDO?"
                  highlightWords={['LUDO?']}
                  accentColor="#FACC15"
                  pillBadge="WAIT FOR IT..."
                  pillGradient="linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)"
                  size={104}
                />
              </AbsoluteFill>
            ) : (
              <AbsoluteFill
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 34,
                  paddingBottom: 90,
                }}
              >
                {/* Giant NO MERCY. Kinetic Slam */}
                <div
                  style={{
                    transform: `scale(${interpolate(hookSlamSpring, [0, 1], [1.65, 1])})`,
                    opacity: hookSlamSpring,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  <div
                    style={{
                      padding: '10px 30px',
                      borderRadius: 999,
                      background: 'linear-gradient(180deg, #FEF08A 0%, #F59E0B 100%)',
                      border: '5px solid #111827',
                      boxShadow: '0 7px 0 #111827',
                      fontFamily: FONT_DISPLAY,
                      fontWeight: 900,
                      fontSize: 30,
                      color: '#111827',
                      letterSpacing: 1.4,
                    }}
                  >
                    LUDO CROWN PRESENTS
                  </div>
                  <div
                    style={{
                      fontFamily: FONT_DISPLAY,
                      fontWeight: 900,
                      fontSize: 138,
                      lineHeight: 0.92,
                      color: '#FB7185',
                      WebkitTextStroke: '7px #111827',
                      paintOrder: 'stroke fill',
                      textShadow: '0 14px 0 #111827, 0 24px 60px rgba(225,29,72,0.75)',
                      textAlign: 'center',
                    }}
                  >
                    NO MERCY.
                  </div>
                </div>

                {/* Real Ludo Crown Game Banner Card */}
                <div
                  style={{
                    width: 910,
                    height: 520,
                    borderRadius: 42,
                    overflow: 'hidden',
                    border: '8px solid #111827',
                    boxShadow: '0 18px 0 #111827, 0 36px 80px rgba(225,29,72,0.55)',
                    transform: `scale(${interpolate(hookSlamSpring, [0, 1], [0.76, 1])}) rotate(-1.5deg)`,
                    position: 'relative',
                  }}
                >
                  <Img
                    src={staticFile('brand/hero-banner.jpg')}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      transform: `scale(${interpolate(timeSec, [1.25, 2.5], [1.14, 1.02], { extrapolateRight: 'clamp' })})`,
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 20,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      padding: '10px 28px',
                      borderRadius: 999,
                      background: 'rgba(15,23,42,0.9)',
                      border: '4px solid #FACC15',
                      color: '#FEF08A',
                      fontFamily: FONT_DISPLAY,
                      fontWeight: 900,
                      fontSize: 26,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    17 ARENA POWERS · 4 MODES · 2v2 TEAM UP
                  </div>
                </div>
              </AbsoluteFill>
            )}
          </AbsoluteFill>
        )}

        {/* ============================================================ */}
        {/* ACT 2: 2.5s - 7.5s · 3D MOBILE FRAME + 1.4x ZOOM + POWERS    */}
        {/* ============================================================ */}
        {timeSec >= 2.5 && timeSec < 7.5 && (
          <AbsoluteFill>
            <StudioBackdrop mode="chaos" accentGlow="rgba(225, 29, 72, 0.45)" />

            {/* Top Kinetic Header (Safely below Instagram top notch) */}
            <div style={{ position: 'absolute', top: 185, left: 0, right: 0, zIndex: 45 }}>
              <Sequence from={fAct2} durationInFrames={fAct3 - fAct2}>
                <KineticHeadline
                  text="17 ARENA POWERS"
                  highlightWords={['17', 'POWERS']}
                  accentColor="#FACC15"
                  pillBadge="SMASH [?] CRATES ON THE TRACK"
                  pillGradient="linear-gradient(180deg, #FB7185 0%, #BE123C 100%)"
                  subtitle="Wormhole · Orbital Strike · Cluster Grenade · Swap"
                  size={84}
                />
              </Sequence>
            </div>

            {/* Subtle 3D-Tilted Floating Phone with 1.4x Camera Zoom Punch */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                top: 165,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 25,
                transform: `translateY(${act2PanY}px) scale(${interpolate(act2Enter, [0, 1], [0.85, 1])})`,
              }}
            >
              <PhoneStage3D
                width={610}
                height={960}
                tiltYDeg={interpolate(Math.sin(timeSec * 1.4), [-1, 1], [-8, 8])}
                tiltXDeg={interpolate(Math.cos(timeSec * 1.1), [-1, 1], [-3, 4])}
                shakeIntensity={Math.max(act2CrateShake, act2StrikeShake)}
                zoom={act2CameraZoom}
                glowColor={crateSmashed ? 'rgba(225, 29, 72, 0.65)' : 'rgba(56, 189, 248, 0.45)'}
              >
                {hasRealClip ? (
                  <AbsoluteFill style={{ background: '#0F172A' }}>
                    <OffthreadVideo
                      src={staticFile(gameplayClipPath.trim())}
                      startFrom={Math.round(clipStartSeconds * fps)}
                      muted={!keepClipAudio}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                      }}
                    />
                  </AbsoluteFill>
                ) : (
                  /* Authentic Ludo Crown Dark-Slate Match Screen (Real 3D Avatars + Rule-Accurate Crate Smash) */
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      background: 'linear-gradient(180deg, #0F172A 0%, #1E293B 55%, #0F172A 100%)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '64px 18px 34px',
                    }}
                  >
                    {/* Top Match Avatars Row (Real Ludo Crown 3D Avatars) */}
                    <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Img
                          src={staticFile('brand/avatar-red.jpg')}
                          style={{ width: 62, height: 62, borderRadius: 18, border: '4px solid #FB7185', objectFit: 'cover' }}
                        />
                        <div>
                          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 22, color: '#FFFFFF' }}>YOU</div>
                          <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 15, color: '#FACC15' }}>NO MERCY</div>
                        </div>
                      </div>
                      <div
                        style={{
                          padding: '6px 16px',
                          borderRadius: 999,
                          background: '#E11D48',
                          border: '3px solid #111827',
                          color: '#FFFFFF',
                          fontFamily: FONT_DISPLAY,
                          fontWeight: 900,
                          fontSize: 18,
                        }}
                      >
                        17 POWERS LIVE
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 22, color: '#FFFFFF' }}>VIKRAM</div>
                          <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 15, color: '#60A5FA' }}>EXPOSED</div>
                        </div>
                        <Img
                          src={staticFile('brand/avatar-blue.jpg')}
                          style={{ width: 62, height: 62, borderRadius: 18, border: '4px solid #60A5FA', objectFit: 'cover' }}
                        />
                      </div>
                    </div>

                    {/* Dark-Slate Ludo Board with Real [?] Crate Smash -> Wormhole + Strike + Grenade */}
                    <AnimatedLudoBoard
                      size={530}
                      pins={act2Pins}
                      crates={crateSmashed ? [[3, 6], [8, 10]] : [[6, 4], [3, 6], [8, 10]]}
                      wormholes={wormholeActive ? [[6, 4], [8, 1]] : undefined}
                      blastTiles={grenadeBlastTiles}
                      highlightExposedRing={!blueStruck && crateSmashed ? [14, 7] : undefined}
                      strikeTarget={
                        strikeProgress > 0 && strikeProgress < 1
                          ? { row: 14, col: 7, progress: strikeProgress }
                          : undefined
                      }
                      shockwave={
                        timeSec >= 3.7 && timeSec < 4.55
                          ? {
                              row: 6,
                              col: 4,
                              progress: interpolate(timeSec, [3.7, 4.55], [0, 1]),
                              color: '#FACC15',
                            }
                          : timeSec >= 5.05 && timeSec < 6.1
                            ? {
                                row: 14,
                                col: 7,
                                progress: interpolate(timeSec, [5.05, 6.1], [0, 1]),
                                color: '#E11D48',
                              }
                            : undefined
                      }
                      callout={
                        blueStruck
                          ? { row: 13.2, col: 7, text: 'ORBITAL KO! 💀', bg: '#E11D48', textColor: '#FFFFFF' }
                          : crateSmashed
                            ? { row: 6, col: 4, text: 'CRATE LOOTED! ⚡', bg: '#FEF08A', textColor: '#111827' }
                            : undefined
                      }
                    />

                    {/* Bottom In-Game Power Dock Strip */}
                    <div
                      style={{
                        width: '100%',
                        padding: '12px 16px',
                        borderRadius: 24,
                        background: 'rgba(15,23,42,0.9)',
                        border: '3px solid rgba(250,204,21,0.45)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 10 }}>
                        <Img src={staticFile('brand/avatar-green.jpg')} style={{ width: 46, height: 46, borderRadius: 14, border: '3px solid #4ADE80' }} />
                        <Img src={staticFile('brand/avatar-yellow.jpg')} style={{ width: 46, height: 46, borderRadius: 14, border: '3px solid #FACC15' }} />
                      </div>
                      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 22, color: '#FEF08A' }}>
                        {blueStruck ? '💥 EXPOSED PIN VAPORIZED!' : crateSmashed ? '🌀 WORMHOLE + STRIKE READY!' : '🎲 LAND ON [?] CRATE'}
                      </div>
                      <MiniDie3D value={6} size={52} goldenSix />
                    </div>
                  </div>
                )}
              </PhoneStage3D>
            </div>

            {/* Spring-Popped Real Ludo Crown Power-Up Icons Floating Around the Phone */}
            <AbsoluteFill style={{ zIndex: 50, pointerEvents: 'none' }}>
              {FLOATING_POWERS.map((p) => {
                const startF = Math.round(p.delaySec * fps);
                if (frame < startF) return null;
                const pop = spring({
                  frame: frame - startF,
                  fps,
                  config: { damping: 10, stiffness: 220, mass: 0.7 },
                });
                const floatOffset = Math.sin((timeSec - p.delaySec) * 4.5 + p.top) * 7;
                return (
                  <div
                    key={p.powerId}
                    style={{
                      position: 'absolute',
                      top: p.top + floatOffset,
                      left: p.left,
                      right: p.right,
                      opacity: pop,
                      transform: `scale(${interpolate(pop, [0, 1], [0.35, 1])})`,
                    }}
                  >
                    <RealPowerIconBadge
                      powerId={p.powerId}
                      label={p.label}
                      suit={p.suit}
                      badgeText={p.badgeText}
                      rotation={p.rotation}
                      compact
                    />
                  </div>
                );
              })}
            </AbsoluteFill>
          </AbsoluteFill>
        )}

        {/* ============================================================ */}
        {/* ACT 3: 7.5s - 12.0s · 4 RAPID 1.1s BEAT CUTS (REAL UI CARDS) */}
        {/* ============================================================ */}
        {activeModeCut && (
          <AbsoluteFill>
            <StudioBackdrop mode={activeModeCut.backdrop} accentGlow={activeModeCut.glow} />

            {/* Subtle blurred game artwork depth layer */}
            <Img
              src={staticFile('brand/hero-table.jpg')}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: 0.14,
                filter: 'blur(8px)',
              }}
            />

            {(() => {
              const cutStartFrame = Math.round(activeModeCut.startSec * fps);
              const localF = Math.max(0, frame - cutStartFrame);
              const slamSpring = spring({
                frame: localF,
                fps,
                config: { damping: 11, stiffness: 240, mass: 0.7 },
              });
              const zoomPunch = interpolate(localF, [0, 18, 66], [1.14, 1.0, 1.04], {
                extrapolateRight: 'clamp',
              });

              return (
                <AbsoluteFill
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 44,
                    paddingBottom: 150,
                    transform: `scale(${zoomPunch})`,
                  }}
                >
                  <Sequence from={cutStartFrame} durationInFrames={Math.round((activeModeCut.endSec - activeModeCut.startSec) * fps) + 2}>
                    <KineticHeadline
                      text={activeModeCut.headline}
                      highlightWords={activeModeCut.highlight}
                      accentColor="#FACC15"
                      pillBadge={activeModeCut.topBadge}
                      pillGradient={activeModeCut.badgeGrad}
                      size={88}
                    />
                  </Sequence>

                  <div
                    style={{
                      transform: `translateY(${interpolate(slamSpring, [0, 1], [120, 0])}px) scale(${interpolate(
                        slamSpring,
                        [0, 1],
                        [0.8, 1]
                      )})`,
                      opacity: slamSpring,
                    }}
                  >
                    <RealModeUICard
                      mode={activeModeCut.mode}
                      title={activeModeCut.title}
                      subtitle={activeModeCut.subtitle}
                      ruleBannerTitle={activeModeCut.ruleBannerTitle}
                      ruleBannerCopy={activeModeCut.ruleBannerCopy}
                      ctaLabel={activeModeCut.ctaLabel}
                      accentBg={activeModeCut.accentBg}
                      accentBorder={activeModeCut.accentBorder}
                      ctaGradient={activeModeCut.ctaGradient}
                    />
                  </div>
                </AbsoluteFill>
              );
            })()}
          </AbsoluteFill>
        )}

        {/* ============================================================ */}
        {/* ACT 4A: 12.0s - 13.7s · ALL 4 PAWNS HIT CENTER CROWN ZOOM    */}
        {/* ============================================================ */}
        {timeSec >= 12.0 && timeSec < 13.7 && (
          <AbsoluteFill>
            <StudioBackdrop mode="gold" accentGlow="rgba(250, 204, 21, 0.58)" />

            <div style={{ position: 'absolute', top: 205, left: 0, right: 0, zIndex: 40 }}>
              <Sequence from={fAct4} durationInFrames={fEndCard - fAct4}>
                <KineticHeadline
                  text="CLAIM THE CROWN"
                  highlightWords={['CROWN']}
                  accentColor="#FACC15"
                  pillBadge="FINAL HOME STRETCH"
                  pillGradient="linear-gradient(180deg, #FACC15 0%, #D97706 100%)"
                  pillTextColor="#111827"
                  size={90}
                />
              </Sequence>
            </div>

            <div
              style={{
                position: 'absolute',
                inset: 0,
                top: 120,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 25,
                transform: `scale(${crownZoom})`,
              }}
            >
              <AnimatedLudoBoard
                size={680}
                pins={finalePins}
                shockwave={
                  crownBurstP > 0 && crownBurstP < 1
                    ? { row: 7, col: 7, progress: crownBurstP, color: '#FACC15' }
                    : undefined
                }
                callout={
                  crownRaceT >= 0.85
                    ? { row: 6.2, col: 6.8, text: 'CROWN VICTORY! 👑', bg: '#FACC15', textColor: '#111827' }
                    : undefined
                }
              />
            </div>
          </AbsoluteFill>
        )}

        {/* ============================================================ */}
        {/* ACT 4B: 13.7s - 18.0s · LOGO DROP + GOOGLE PLAY ONLY CTA     */}
        {/* ============================================================ */}
        {timeSec >= 13.7 && (
          <AbsoluteFill>
            <StudioBackdrop mode="indigo" accentGlow="rgba(250, 204, 21, 0.45)" />
            <Sequence from={fEndCard}>
              <PromoEndCard
                ctaText={ctaText}
                handleText={handleText}
                tagline="17 Arena Powers · Chase · Royale · Draft · 2v2 Team Up"
                webUrl={LIVE_WEB_URL}
              />
            </Sequence>
          </AbsoluteFill>
        )}
      </AbsoluteFill>

      {/* Beat-Cut White Impact Flash */}
      {flashOpacity > 0.01 && (
        <AbsoluteFill
          style={{
            background: '#FFFFFF',
            opacity: flashOpacity,
            pointerEvents: 'none',
            zIndex: 900,
          }}
        />
      )}

      <SafeZoneOverlay visible={showSafeZones} />
    </AbsoluteFill>
  );
};
