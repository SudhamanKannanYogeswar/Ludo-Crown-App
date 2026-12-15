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
import {
  AnimatedLudoBoard,
  AnimatedPin,
  BoardCalloutBubble,
  MiniDie3D,
} from '../components/AnimatedLudoBoard';
import { KineticHeadline } from '../components/KineticHeadline';
import { PhoneStage3D } from '../components/PhoneStage3D';
import { PromoEndCard } from '../components/PromoEndCard';
import { RealPowerLucideIcon } from '../components/RealGameAssets';
import { FONT_BODY, FONT_DISPLAY, SafeZoneOverlay, StudioBackdrop } from '../components/StudioTheme';
import { buildTrackSteps, sampleHopPath } from '../data/ludoTrack';
import { getPowerByDay, SUIT_THEME } from '../data/powers';

export const powerSpotlightSchema = z.object({
  powerDay: z.number().int().min(1).max(17).default(1),
  ctaText: z.string().default('PLAY FREE ON GOOGLE PLAY'),
  handleText: z.string().default('@LudoCrownGame'),
  enableSfx: z.boolean().default(true),
  audioTrackPath: z.string().default(''),
  showSafeZones: z.boolean().default(false),
});

export type PowerSpotlightProps = z.infer<typeof powerSpotlightSchema>;

// Precomputed 100% rule-accurate outer-track paths (NEVER hitting Safe Stars or Home Columns!)
const BLUE_KNOCKBACK_PATH = buildTrackSteps(37, -5); // [14,7] (Blue exposed doorstep) -> 5 steps back to [10,8]
const RED_DODGE_PATH = buildTrackSteps(48, 2); // [8,1] -> [8,0] -> [7,0]
const RED_FIRE_PATH = buildTrackSteps(1, 3); // [6,2] -> [6,3] -> [6,4] -> [6,5]
const RED_NITRO_PATH = buildTrackSteps(1, 7); // [6,2] -> blazing 7+ outer-track steps!
const BLUE_MINE_WALK = buildTrackSteps(35, 2); // [13,8] -> [14,8] -> [14,7] (steps onto Plasma Landmine!)

export const PowerSpotlight: React.FC<PowerSpotlightProps> = ({
  powerDay,
  ctaText,
  handleText,
  enableSfx = true,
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
  const fxActive = timeSec >= 3.4;
  const fxProgress = interpolate(timeSec, [3.2, 4.45], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const animT = interpolate(timeSec, [3.4, 4.7], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const shake =
    (power.suit === 'attack' || power.vfxStyle === 'vault') && timeSec >= 3.4 && timeSec <= 4.1
      ? interpolate(timeSec, [3.4, 4.1], [18, 0], { extrapolateRight: 'clamp' })
      : 0;

  const cardPop = spring({
    frame: Math.max(0, frame - Math.round(0.8 * fps)),
    fps,
    config: { damping: 12, stiffness: 200 },
  });

  // Build rule-accurate pin choreography & VFX for EACH of the 17 powers
  let pins: AnimatedPin[] = [];
  let blastTiles: [number, number][] = [];
  let fireTrail: [number, number][] = [];
  let wormholes: [[number, number], [number, number]] | undefined;
  let wall: [number, number] | undefined;
  let landmine: [number, number] | undefined;
  let strikeTarget: { row: number; col: number; progress: number; blocked?: boolean } | undefined;
  let lightningTargets: Array<{ row: number; col: number; progress: number }> = [];
  let swapArc: { from: [number, number]; to: [number, number]; progress: number } | undefined;
  let shockwave: { row: number; col: number; progress: number; color: string } | undefined;
  let reverseRing: { progress: number } | undefined;
  let highlightExposedRing: [number, number] | undefined;
  let callout: BoardCalloutBubble | undefined;

  switch (power.vfxStyle) {
    case 'strike': {
      // Blue is EXPOSED at [14,7] (1 step outside Blue Home!) -> Vaporized to Blue Yard [10.9, 1.9]
      const ko = timeSec >= 3.65;
      pins = [
        { color: 'red', row: 6, col: 3, scale: 1.1 },
        { color: 'blue', row: ko ? 10.9 : 14, col: ko ? 1.9 : 7, scale: 1.15 },
        { color: 'green', row: 3, col: 8, scale: 1.04 },
        { color: 'yellow', row: 8, col: 10, scale: 1.04 },
      ];
      highlightExposedRing = !ko && timeSec >= 1.2 ? [14, 7] : undefined;
      strikeTarget = fxProgress > 0 && fxProgress < 1 ? { row: 14, col: 7, progress: fxProgress } : undefined;
      shockwave = fxProgress > 0.3 && fxProgress < 1 ? { row: 14, col: 7, progress: (fxProgress - 0.3) / 0.7, color: '#E11D48' } : undefined;
      callout = ko
        ? { row: 11.5, col: 2, text: 'VAPORIZED! 💀', bg: '#E11D48', textColor: '#FFFFFF' }
        : timeSec > 1.2
          ? { row: 13.4, col: 7, text: 'EXPOSED! 🎯', bg: '#FEF08A', textColor: '#111827' }
          : undefined;
      break;
    }

    case 'blast': {
      // Cluster Grenade hits exposed [8,10] & [8,11] (neither is a Safe Star!)
      const ko = timeSec >= 3.65;
      blastTiles = timeSec >= 2.3 && timeSec <= 4.8 ? [[8, 9], [8, 10], [8, 11], [8, 12]] : [];
      pins = [
        { color: 'red', row: 6, col: 3, scale: 1.1 },
        { color: 'blue', row: ko ? 10.9 : 8, col: ko ? 1.9 : 10, scale: 1.12 },
        { color: 'green', row: ko ? 1.9 : 8, col: ko ? 10.9 : 11, scale: 1.12 },
        { color: 'yellow', row: 11, col: 8, scale: 1.05 },
      ];
      shockwave = fxProgress > 0.25 && fxProgress < 1 ? { row: 8, col: 10.5, progress: (fxProgress - 0.25) / 0.75, color: '#F97316' } : undefined;
      callout = ko ? { row: 8, col: 10, text: 'DOUBLE KO! 💥', bg: '#E11D48', textColor: '#FFFFFF' } : undefined;
      break;
    }

    case 'push': {
      // Blue at exposed doorstep [14,7] gets shoved 5 legal track steps backward to [10,8]
      const pushed = sampleHopPath(BLUE_KNOCKBACK_PATH, animT);
      pins = [
        { color: 'red', row: 6, col: 3, scale: 1.1 },
        { color: 'blue', row: pushed.row, col: pushed.col, lift: pushed.lift, scale: 1.16 },
        { color: 'green', row: 3, col: 8, scale: 1.04 },
        { color: 'yellow', row: 8, col: 10, scale: 1.04 },
      ];
      shockwave = fxProgress > 0.15 && fxProgress < 1 ? { row: 14, col: 7, progress: (fxProgress - 0.15) / 0.85, color: '#FB7185' } : undefined;
      callout = fxActive ? { row: pushed.row, col: pushed.col, text: '-5 STEPS! 😱', bg: '#E11D48', textColor: '#FFFFFF' } : undefined;
      break;
    }

    case 'lightning': {
      // Twin lightning bolts zap exposed [3,8] (Green) and [11,6] (Blue)
      const ko = timeSec >= 3.7;
      pins = [
        { color: 'red', row: 6, col: 3, scale: 1.1 },
        { color: 'green', row: ko ? 1.9 : 3, col: ko ? 10.9 : 8, scale: 1.12 },
        { color: 'blue', row: ko ? 10.9 : 11, col: ko ? 1.9 : 6, scale: 1.12 },
        { color: 'yellow', row: 8, col: 10, scale: 1.04 },
      ];
      lightningTargets = [
        { row: 3, col: 8, progress: fxProgress },
        { row: 11, col: 6, progress: fxProgress },
      ];
      shockwave = fxProgress > 0.3 && fxProgress < 1 ? { row: 3, col: 8, progress: (fxProgress - 0.3) / 0.7, color: '#FACC15' } : undefined;
      callout = ko ? { row: 5, col: 8, text: 'TWIN ZAP! ⚡', bg: '#FEF08A', textColor: '#111827' } : undefined;
      break;
    }

    case 'mine': {
      // Mine armed on exposed [14,7]; Blue walks from [13,8] -> [14,8] -> [14,7] and detonates it!
      const walkP = interpolate(timeSec, [1.5, 3.45], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
      const bPos = sampleHopPath(BLUE_MINE_WALK, walkP);
      const boom = timeSec >= 3.5;
      landmine = !boom ? [14, 7] : undefined;
      pins = [
        { color: 'red', row: 6, col: 3, scale: 1.1 },
        { color: 'blue', row: boom ? 10.9 : bPos.row, col: boom ? 1.9 : bPos.col, lift: boom ? 0 : bPos.lift, scale: 1.15 },
        { color: 'green', row: 3, col: 8, scale: 1.04 },
        { color: 'yellow', row: 8, col: 10, scale: 1.04 },
      ];
      shockwave = boom && fxProgress < 1 ? { row: 14, col: 7, progress: interpolate(timeSec, [3.5, 4.45], [0, 1], { extrapolateRight: 'clamp' }), color: '#E11D48' } : undefined;
      callout = boom
        ? { row: 13.5, col: 7, text: 'MINE BOOM! 💣', bg: '#E11D48', textColor: '#FFFFFF' }
        : { row: 13.2, col: 7, text: 'ARMED TRAP 😈', bg: '#FEF08A', textColor: '#111827' };
      break;
    }

    case 'shield': {
      // Red exposed at [7,0], activates Iron Shield -> BLOCKS incoming Orbital Strike!
      const shieldOn = timeSec >= 1.8;
      pins = [
        { color: 'red', row: 7, col: 0, shielded: shieldOn, scale: 1.18 },
        { color: 'blue', row: 11, col: 6, scale: 1.05 },
        { color: 'green', row: 3, col: 8, scale: 1.05 },
        { color: 'yellow', row: 8, col: 10, scale: 1.05 },
      ];
      strikeTarget = fxProgress > 0 && fxProgress < 1 ? { row: 7, col: 0, progress: fxProgress, blocked: true } : undefined;
      shockwave = fxProgress > 0.3 && fxProgress < 1 ? { row: 7, col: 0, progress: (fxProgress - 0.3) / 0.7, color: '#38BDF8' } : undefined;
      callout = fxActive
        ? { row: 7, col: 0, text: 'STRIKE BLOCKED! 🛡️', bg: '#2563EB', textColor: '#FFFFFF' }
        : { row: 7, col: 0, text: 'SHIELD READY 🛡️', bg: '#DBEAFE', textColor: '#1E3A8A' };
      break;
    }

    case 'dodge': {
      // Red exposed at [8,1], rival fires strike -> Red ninja-sidesteps +2 squares to [7,0]!
      const dodged = sampleHopPath(RED_DODGE_PATH, animT);
      pins = [
        { color: 'red', row: dodged.row, col: dodged.col, lift: dodged.lift, scale: 1.18 },
        { color: 'blue', row: 11, col: 6, scale: 1.05 },
        { color: 'green', row: 3, col: 8, scale: 1.05 },
        { color: 'yellow', row: 8, col: 10, scale: 1.05 },
      ];
      strikeTarget = fxProgress > 0 && fxProgress < 1 ? { row: 8, col: 1, progress: fxProgress } : undefined;
      shockwave = fxProgress > 0.2 && fxProgress < 1 ? { row: 8, col: 1, progress: (fxProgress - 0.2) / 0.8, color: '#06B6D4' } : undefined;
      callout = fxActive ? { row: 7, col: 0, text: 'DODGED +2! 🥷', bg: '#0284C7', textColor: '#FFFFFF' } : undefined;
      break;
    }

    case 'wall': {
      // Barricade Wall dropped at [14,7] blocking Blue's home entry!
      wall = timeSec >= 2.2 ? [14, 7] : undefined;
      const bounceBack = timeSec >= 3.4 ? Math.sin(animT * Math.PI) * 0.45 : 0;
      pins = [
        { color: 'red', row: 6, col: 3, scale: 1.1 },
        { color: 'blue', row: 14, col: 8 - bounceBack, scale: 1.15 },
        { color: 'green', row: 3, col: 8, scale: 1.04 },
        { color: 'yellow', row: 8, col: 10, scale: 1.04 },
      ];
      callout = wall ? { row: 13.2, col: 7, text: 'LANE LOCKED! 🧱', bg: '#2563EB', textColor: '#FFFFFF' } : undefined;
      break;
    }

    case 'cleanse': {
      // Red starts frozen in ice at [6,3], melts ice & wraps in Iron Shield!
      pins = [
        { color: 'red', row: 6, col: 3, frozen: !fxActive, shielded: fxActive, scale: 1.18 },
        { color: 'blue', row: 11, col: 6, scale: 1.05 },
        { color: 'green', row: 3, col: 8, scale: 1.05 },
        { color: 'yellow', row: 8, col: 10, scale: 1.05 },
      ];
      shockwave = fxProgress > 0.2 && fxProgress < 1 ? { row: 6, col: 3, progress: (fxProgress - 0.2) / 0.8, color: '#38BDF8' } : undefined;
      callout = fxActive
        ? { row: 6, col: 3, text: 'PURGED + SHIELD! ✨', bg: '#0284C7', textColor: '#FFFFFF' }
        : { row: 6, col: 3, text: 'FROZEN! 🧊', bg: '#CFFAFE', textColor: '#0E7490' };
      break;
    }

    case 'fire': {
      // Red hops [6,2] -> [6,5] leaving blazing 3-tile fire wall on [6,2], [6,3], [6,4]!
      const rPos = sampleHopPath(RED_FIRE_PATH, animT);
      fireTrail = animT > 0.2 ? [[6, 2], ...(animT > 0.5 ? [[6, 3] as [number, number]] : []), ...(animT > 0.8 ? [[6, 4] as [number, number]] : [])] : [];
      pins = [
        { color: 'red', row: rPos.row, col: rPos.col, lift: rPos.lift, scale: 1.18 },
        { color: 'blue', row: 6, col: 1, scale: 1.1 },
        { color: 'green', row: 3, col: 8, scale: 1.04 },
        { color: 'yellow', row: 8, col: 10, scale: 1.04 },
      ];
      callout = animT > 0.7 ? { row: 6, col: 3, text: 'CANNOT CROSS! 🔥', bg: '#EA580C', textColor: '#FFFFFF' } : undefined;
      break;
    }

    case 'freeze': {
      // Encases all 3 rivals on outer track in ice!
      pins = [
        { color: 'red', row: 6, col: 3, scale: 1.14 },
        { color: 'blue', row: 11, col: 6, frozen: fxActive, scale: 1.1 },
        { color: 'green', row: 3, col: 8, frozen: fxActive, scale: 1.1 },
        { color: 'yellow', row: 8, col: 10, frozen: fxActive, scale: 1.1 },
      ];
      shockwave = fxProgress > 0.2 && fxProgress < 1 ? { row: 7.5, col: 7.5, progress: (fxProgress - 0.2) / 0.8, color: '#06B6D4' } : undefined;
      callout = fxActive ? { row: 8, col: 10, text: 'ALL FROZEN! ❄️', bg: '#06B6D4', textColor: '#FFFFFF' } : undefined;
      break;
    }

    case 'reverse': {
      reverseRing = { progress: interpolate(timeSec, [1.5, 6.5], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) };
      pins = [
        { color: 'red', row: 6, col: 3, scale: 1.15 },
        { color: 'blue', row: 11, col: 6, scale: 1.06 },
        { color: 'green', row: 3, col: 8, scale: 1.06 },
        { color: 'yellow', row: 8, col: 10, scale: 1.06 },
      ];
      callout = fxActive ? { row: 7.5, col: 6.5, text: 'TURN FLIPPED! 🔄', bg: '#4F46E5', textColor: '#FFFFFF' } : undefined;
      break;
    }

    case 'swap': {
      // Lagging exposed Red [6,2] swaps with leading exposed Blue [14,7]! (Neither on Safe Star!)
      const swapped = timeSec >= 3.85;
      swapArc = fxProgress > 0 && fxProgress < 1 ? { from: [6, 2], to: [14, 7], progress: fxProgress } : undefined;
      pins = [
        { color: 'red', row: swapped ? 14 : 6, col: swapped ? 7 : 2, scale: 1.18 },
        { color: 'blue', row: swapped ? 6 : 14, col: swapped ? 2 : 7, scale: 1.15 },
        { color: 'green', row: 3, col: 8, scale: 1.04 },
        { color: 'yellow', row: 8, col: 10, scale: 1.04 },
      ];
      shockwave = swapped && timeSec < 4.9 ? { row: 14, col: 7, progress: interpolate(timeSec, [3.85, 4.9], [0, 1]), color: '#818CF8' } : undefined;
      callout = swapped
        ? { row: 13.3, col: 7, text: 'LEAD STOLEN! 😈', bg: '#4F46E5', textColor: '#FFFFFF' }
        : { row: 13.3, col: 7, text: '1ST PLACE EXPOSED!', bg: '#FEF08A', textColor: '#111827' };
      break;
    }

    case 'wormhole': {
      // Links [6,4] -> [8,1] (skipping 35+ tiles!) and warps Red straight near Home!
      wormholes = timeSec >= 2.0 ? [[6, 4], [8, 1]] : undefined;
      const warped = timeSec >= 3.85;
      pins = [
        { color: 'red', row: warped ? 8 : 6, col: warped ? 1 : 4, scale: 1.18 },
        { color: 'blue', row: 11, col: 6, scale: 1.05 },
        { color: 'green', row: 3, col: 8, scale: 1.05 },
        { color: 'yellow', row: 8, col: 10, scale: 1.05 },
      ];
      shockwave = warped && timeSec < 4.9 ? { row: 8, col: 1, progress: interpolate(timeSec, [3.85, 4.9], [0, 1]), color: '#818CF8' } : undefined;
      callout = warped ? { row: 8, col: 1, text: 'SKIPPED 35 TILES! 🌀', bg: '#4F46E5', textColor: '#FFFFFF' } : undefined;
      break;
    }

    case 'nitro': {
      // Red blasts along 7+ outer-track squares with Nitro +4!
      const nPos = sampleHopPath(RED_NITRO_PATH, animT);
      pins = [
        { color: 'red', row: nPos.row, col: nPos.col, lift: nPos.lift, scale: 1.18 },
        { color: 'blue', row: 11, col: 6, scale: 1.05 },
        { color: 'green', row: 3, col: 8, scale: 1.05 },
        { color: 'yellow', row: 8, col: 10, scale: 1.05 },
      ];
      callout = fxActive ? { row: nPos.row, col: nPos.col, text: '6 + 4 = 10 STEPS! 🚀', bg: '#F59E0B', textColor: '#111827' } : undefined;
      break;
    }

    case 'lucky6': {
      // Red exits Yard onto Start [6,1] with guaranteed Golden 6!
      const out = timeSec >= 3.6;
      pins = [
        { color: 'red', row: out ? 6 : 1.9, col: out ? 1 : 1.9, scale: 1.18 },
        { color: 'blue', row: 11, col: 6, scale: 1.05 },
        { color: 'green', row: 3, col: 8, scale: 1.05 },
        { color: 'yellow', row: 8, col: 10, scale: 1.05 },
      ];
      shockwave = out && timeSec < 4.7 ? { row: 6, col: 1, progress: interpolate(timeSec, [3.6, 4.7], [0, 1]), color: '#FACC15' } : undefined;
      callout = out ? { row: 6, col: 1, text: 'GUARANTEED 6! 🎲', bg: '#FEF08A', textColor: '#111827' } : undefined;
      break;
    }

    default: {
      // Pick Your Power (Day 17): opens Vault & strikes exposed Blue at [14,7]!
      const ko = timeSec >= 3.8;
      pins = [
        { color: 'red', row: 6, col: 3, scale: 1.12 },
        { color: 'blue', row: ko ? 10.9 : 14, col: ko ? 1.9 : 7, scale: 1.15 },
        { color: 'green', row: 3, col: 8, scale: 1.05 },
        { color: 'yellow', row: 8, col: 10, scale: 1.05 },
      ];
      strikeTarget = fxProgress > 0.1 && fxProgress < 1 ? { row: 14, col: 7, progress: (fxProgress - 0.1) / 0.9 } : undefined;
      shockwave = ko && timeSec < 4.9 ? { row: 14, col: 7, progress: interpolate(timeSec, [3.8, 4.9], [0, 1]), color: '#F59E0B' } : undefined;
      callout = ko ? { row: 13.4, col: 7, text: 'VAULT PICK KO! 👑', bg: '#FEF08A', textColor: '#111827' } : undefined;
      break;
    }
  }

  return (
    <AbsoluteFill>
      <StudioBackdrop mode={backdropMode} accentGlow={suit.glow} />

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
          <Sequence from={6} durationInFrames={54}>
            <Audio src={staticFile('audio/dice-roll.wav')} volume={0.88} />
          </Sequence>
          <Sequence from={Math.round(3.45 * fps)} durationInFrames={50}>
            <Audio
              src={staticFile(power.suit === 'attack' ? 'audio/impact-boom.wav' : 'audio/crate-smash.wav')}
              volume={0.94}
            />
          </Sequence>
          <Sequence from={Math.round(8.8 * fps)} durationInFrames={85}>
            <Audio src={staticFile('audio/crown-fanfare.wav')} volume={0.9} />
          </Sequence>
        </>
      )}

      {!isEndCard ? (
        <AbsoluteFill>
          {/* Top Series Header */}
          <div style={{ position: 'absolute', top: 205, left: 0, right: 0, zIndex: 30 }}>
            <KineticHeadline
              text={power.name.toUpperCase()}
              highlightWords={power.name.toUpperCase().split(' ')}
              accentColor="#FEF08A"
              subtitle={power.hookLine}
              pillBadge={`DAY ${power.day}/17 · ${suit.label}`}
              pillGradient={`linear-gradient(180deg, ${suit.top} 0%, ${suit.bottom} 100%)`}
              pillTextColor={suit.textColor}
              size={82}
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
                  position: 'relative',
                }}
              >
                <AnimatedLudoBoard
                  size={520}
                  pins={pins}
                  crates={[
                    [6, 4],
                    [8, 10],
                    [3, 6],
                  ]}
                  blastTiles={blastTiles}
                  wormholes={wormholes}
                  wall={wall}
                  landmine={landmine}
                  fireTrail={fireTrail}
                  strikeTarget={strikeTarget}
                  lightningTargets={lightningTargets}
                  swapArc={swapArc}
                  shockwave={shockwave}
                  reverseRing={reverseRing}
                  highlightExposedRing={highlightExposedRing}
                  callout={callout}
                />

                {/* Golden 6 Overlay Die for Lucky 6 & Nitro */}
                {(power.vfxStyle === 'lucky6' || power.vfxStyle === 'nitro') && fxActive && (
                  <div style={{ position: 'absolute', bottom: 48, right: 48, zIndex: 45 }}>
                    <MiniDie3D value={6} size={88} goldenSix />
                  </div>
                )}
              </div>
            </PhoneStage3D>
          </div>

          {/* Bottom Tactile Power Card Callout (Safely Above Reels Caption Bar) */}
          <div
            style={{
              position: 'absolute',
              bottom: 365,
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
                padding: '24px 32px',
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
                  minWidth: 112,
                  height: 112,
                  borderRadius: 26,
                  background: power.suit === 'utility' ? 'rgba(255,255,255,0.45)' : 'rgba(15,23,42,0.28)',
                  border: '4px solid #111827',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                }}
              >
                <RealPowerLucideIcon powerId={power.id} size={46} color={suit.textColor} />
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontWeight: 900,
                    fontSize: 18,
                    letterSpacing: 0.8,
                  }}
                >
                  {power.badge}
                </span>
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
                    fontSize: 24,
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
