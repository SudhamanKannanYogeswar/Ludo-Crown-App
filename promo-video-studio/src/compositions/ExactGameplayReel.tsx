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
import { AnimatedPin, PinColor } from '../components/AnimatedLudoBoard';
import {
  ExactLobbyScreen,
  ExactPowerVaultScreen,
  ExactWaitingRoomScreen,
} from '../components/ExactGameScreens';
import { ExactMatchArena, ExactMatchArenaProps, ExactSeatHudState } from '../components/ExactMatchArena';
import { KineticHeadline } from '../components/KineticHeadline';
import { PhoneStage3D } from '../components/PhoneStage3D';
import { PromoEndCard } from '../components/PromoEndCard';
import { SafeZoneOverlay, StudioBackdrop } from '../components/StudioTheme';
import { buildTrackSteps, GridCoord, RED_HOME_RUN, sampleHopPath } from '../data/ludoTrack';
import { PowerSuit } from '../data/powers';

export const exactGameplayReelSchema = z.object({
  scenario: z.number().min(1).max(8).default(1),
  ctaText: z.string().default('PLAY FREE ON GOOGLE PLAY'),
  handleText: z.string().default('@LudoCrownGame'),
  enableSfx: z.boolean().default(true),
  audioTrackPath: z.string().default(''),
  showSafeZones: z.boolean().default(false),
});

export type ExactGameplayReelProps = z.infer<typeof exactGameplayReelSchema>;

export interface ExactGameplayScenarioMeta {
  scenario: number;
  compositionId: string;
  fileName: string;
  title: string;
  backdropMode: 'sunlit' | 'chaos' | 'cobalt' | 'indigo' | 'gold';
  accentGlow: string;
  phoneGlow: string;
  endTagline: string;
}

export const EXACT_GAMEPLAY_SCENARIOS: ExactGameplayScenarioMeta[] = [
  {
    scenario: 1,
    compositionId: 'ExactGameplay01-LobbyToOrbitalKO',
    fileName: '01-exact-lobby-to-orbital-ko.mp4',
    title: 'Lobby -> Match -> Orbital Strike KO',
    backdropMode: 'chaos',
    accentGlow: 'rgba(225, 29, 72, 0.36)',
    phoneGlow: 'rgba(250, 204, 21, 0.38)',
    endTagline: 'Classic Ludo + 17 No Mercy Powers. Real-Time 4P Online.',
  },
  {
    scenario: 2,
    compositionId: 'ExactGameplay02-PowerVaultDraftMatch',
    fileName: '02-exact-power-vault-draft.mp4',
    title: 'Power Vault Draft -> Lucky 6 + Iron Shield',
    backdropMode: 'cobalt',
    accentGlow: 'rgba(59, 130, 246, 0.38)',
    phoneGlow: 'rgba(56, 189, 248, 0.4)',
    endTagline: 'Build Your Deck in the Power Vault. Outplay Every Turn.',
  },
  {
    scenario: 3,
    compositionId: 'ExactGameplay03-TurnLoopWormholeWarp',
    fileName: '03-exact-turn-loop-wormhole.mp4',
    title: 'Real Dice Rolls -> Crate Smash -> Wormhole Warp',
    backdropMode: 'indigo',
    accentGlow: 'rgba(99, 102, 241, 0.42)',
    phoneGlow: 'rgba(129, 140, 248, 0.42)',
    endTagline: 'Smash [?] Mystery Crates & Warp 44 Tiles With Wormhole Rift.',
  },
  {
    scenario: 4,
    compositionId: 'ExactGameplay04-ClusterGrenadeDoubleKO',
    fileName: '04-exact-cluster-grenade-double-ko.mp4',
    title: 'Cluster Grenade +/-2 AOE Double KO',
    backdropMode: 'chaos',
    accentGlow: 'rgba(244, 63, 94, 0.42)',
    phoneGlow: 'rgba(251, 113, 133, 0.42)',
    endTagline: 'Wipe Out Rival Squads With Cluster Grenade AOE.',
  },
  {
    scenario: 5,
    compositionId: 'ExactGameplay05-ShieldAndShadowDodge',
    fileName: '05-exact-shield-shadow-dodge.mp4',
    title: 'Iron Shield Block + Shadow Dodge +2 Evade',
    backdropMode: 'cobalt',
    accentGlow: 'rgba(14, 165, 233, 0.4)',
    phoneGlow: 'rgba(56, 189, 248, 0.42)',
    endTagline: 'Block Strikes With Iron Shield & Sidestep With Shadow Dodge.',
  },
  {
    scenario: 6,
    compositionId: 'ExactGameplay06-QuantumSwapMineTrap',
    fileName: '06-exact-quantum-swap-landmine.mp4',
    title: 'Quantum Swap Steal + Plasma Landmine Boom',
    backdropMode: 'indigo',
    accentGlow: 'rgba(124, 58, 237, 0.42)',
    phoneGlow: 'rgba(167, 139, 250, 0.42)',
    endTagline: 'Steal 1st Place With Quantum Swap. Trap Rivals With Landmines.',
  },
  {
    scenario: 7,
    compositionId: 'ExactGameplay07-BattleRoyaleVictory',
    fileName: '07-exact-battle-royale-victory.mp4',
    title: 'Battle Royale 4 Lives: Cryo Freeze + Sky Lightning Win',
    backdropMode: 'gold',
    accentGlow: 'rgba(245, 158, 11, 0.4)',
    phoneGlow: 'rgba(250, 204, 21, 0.44)',
    endTagline: '4 Lives. Last Player Standing Wins Battle Royale.',
  },
  {
    scenario: 8,
    compositionId: 'ExactGameplay08-2v2PartnerAssistClutch',
    fileName: '08-exact-2v2-partner-assist.mp4',
    title: '2v2 Team Up -> Finish Home -> Partner Assist Clutch KO',
    backdropMode: 'gold',
    accentGlow: 'rgba(234, 179, 8, 0.38)',
    phoneGlow: 'rgba(250, 204, 21, 0.42)',
    endTagline: 'Finish Your Tokens & Roll For Your Ally in 2v2 Partner Assist.',
  },
];

// Helpers for clean deterministic animations
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const range01 = (frame: number, start: number, end: number) =>
  end <= start ? 1 : clamp01((frame - start) / (end - start));

function baseSeats(overrides?: Partial<Record<PinColor, Partial<ExactSeatHudState>>>): Record<PinColor, ExactSeatHudState> {
  const defaults: Record<PinColor, ExactSeatHudState> = {
    red: { color: 'red', name: 'YOU', avatar: 'brand/avatar-red.jpg', statusTag: 'WAIT TURN' },
    green: { color: 'green', name: 'Elena', avatar: 'brand/avatar-green.jpg', statusTag: 'WAIT TURN' },
    yellow: { color: 'yellow', name: 'Aarav', avatar: 'brand/avatar-yellow.jpg', statusTag: 'WAIT TURN' },
    blue: { color: 'blue', name: 'Vikram', avatar: 'brand/avatar-blue.jpg', statusTag: 'WAIT TURN' },
  };
  if (!overrides) return defaults;
  return {
    red: { ...defaults.red, ...overrides.red },
    green: { ...defaults.green, ...overrides.green },
    yellow: { ...defaults.yellow, ...overrides.yellow },
    blue: { ...defaults.blue, ...overrides.blue },
  };
}

function diceFaceDuringRoll(frame: number, rollStart: number, rollEnd: number, finalValue: number): {
  value: number;
  rolling: boolean;
} {
  if (frame >= rollStart && frame < rollEnd) {
    const face = ((Math.floor((frame - rollStart) / 3) * 5 + 2) % 6) + 1;
    return { value: face, rolling: true };
  }
  return { value: finalValue, rolling: false };
}

// Yard slot coords are cell-indexed (renderer adds +0.5), so 1.4/3.6 lands dead-center on yard circles at 1.9/4.1!
const YARD_BASES: Record<PinColor, [number, number]> = {
  red: [0, 0],
  green: [0, 9],
  yellow: [9, 9],
  blue: [9, 0],
};

const YARD_SLOT_OFFSETS: [number, number][] = [
  [1.4, 1.4], // slot 0 (top-left — active/KO return slot)
  [1.4, 3.6], // slot 1 (top-right)
  [3.6, 1.4], // slot 2 (bottom-left)
  [3.6, 3.6], // slot 3 (bottom-right)
];

function yardSlotCoord(color: PinColor, slotIndex = 0): { row: number; col: number } {
  const [br, bc] = YARD_BASES[color];
  const [sr, sc] = YARD_SLOT_OFFSETS[slotIndex % 4];
  return { row: br + sr, col: bc + sc };
}

function yardPins(color: PinColor, count: number): Array<AnimatedPin & { movable?: boolean }> {
  // Fill slots 1, 2, 3 first (leaving slot 0 cleanly for the active/returning pin!)
  const order = [1, 2, 3, 0];
  return order.slice(0, count).map((slotIdx) => ({
    color,
    ...yardSlotCoord(color, slotIdx),
  }));
}

/**
 * Smooth unmistakable high-arc knockout retreat: launches a struck/captured pin off its board
 * square and flies it cleanly back into its corner yard (slot 0), shrinking slightly on impact
 * before settling back onto its home circle.
 */
function retreatToYard(
  from: GridCoord,
  color: PinColor,
  progress01: number
): { row: number; col: number; lift: number; scale: number } {
  const p = clamp01(progress01);
  const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  const dest = yardSlotCoord(color, 0);
  return {
    row: from[0] + (dest.row - from[0]) * eased,
    col: from[1] + (dest.col - from[1]) * eased,
    lift: Math.sin(p * Math.PI) * 2.15,
    scale: 1 + Math.sin(p * Math.PI) * 0.22,
  };
}

interface TopOverlaySpec {
  pillBadge: string;
  pillGradient: string;
  pillTextColor?: string;
  headline: string;
  highlightWords: string[];
  accentColor: string;
  subtitle?: string;
}

interface SfxCue {
  from: number;
  file: string;
  volume?: number;
}

interface FrameState {
  topOverlay: TopOverlaySpec;
  screen: React.ReactNode;
  phoneZoom?: number;
  phoneShake?: number;
  tiltYDeg?: number;
}

// Precomputed legal outer-track hop paths
const PATH_RED_START_TO_CRATE = buildTrackSteps(0, 3); // [6,1] -> [6,2] -> [6,3] -> [6,4]
const PATH_GREEN_START_5 = buildTrackSteps(13, 5); // [1,8] -> [6,9]
const PATH_RED_START_6 = buildTrackSteps(0, 6); // [6,1] -> [4,6]
const PATH_RED_6_TO_10 = buildTrackSteps(6, 4); // [4,6] -> [0,6]
const PATH_BLUE_32_TO_37 = buildTrackSteps(32, 5); // [10,8] -> [14,7]
const PATH_GREEN_25_TO_29 = buildTrackSteps(25, 4); // [8,14] -> [8,10]
const PATH_YELLOW_26_TO_28 = buildTrackSteps(26, 2); // [8,13] -> [8,11]
const PATH_RED_44_TO_49 = buildTrackSteps(44, 5); // [8,5] -> [8,0]
const PATH_RED_1_TO_3 = buildTrackSteps(1, 2); // [6,2] -> [6,4]
const PATH_RED_46_TO_48 = buildTrackSteps(46, 2); // [8,3] -> [8,2] -> [8,1] (legal +2 Shadow Dodge, zero overlap!)
const PATH_RED_HOME_0_TO_4: GridCoord[] = [[7, 0], [7, 1], [7, 2], [7, 3], [7, 4]];
const PATH_BLUE_1_TO_4 = buildTrackSteps(1, 3); // [6,2] -> [6,3] -> [6,4] -> [6,5] (exact 3-step roll onto landmine!)
const PATH_RED_37_TO_43 = buildTrackSteps(37, 6); // [14,7] -> [9,6]
const PATH_RED_FINISH_3: GridCoord[] = [[7, 3], [7, 4], [7, 5], RED_HOME_RUN[5]];
const PATH_BLUE_35_TO_37 = buildTrackSteps(35, 2); // [13,8] -> [14,8] -> [14,7]
const PATH_YELLOW_33_TO_37 = buildTrackSteps(33, 4); // [11,8] -> [12,8] -> [13,8] -> [14,8] -> [14,7]

function getSfxCues(scenario: number): SfxCue[] {
  switch (scenario) {
    case 1:
      return [
        { from: 132, file: 'audio/whoosh-cut.wav', volume: 0.45 },
        { from: 228, file: 'audio/whoosh-cut.wav', volume: 0.45 },
        { from: 336, file: 'audio/whoosh-cut.wav', volume: 0.5 },
        { from: 360, file: 'audio/dice-roll.wav', volume: 0.72 },
        { from: 478, file: 'audio/dice-roll.wav', volume: 0.72 },
        { from: 562, file: 'audio/crate-smash.wav', volume: 0.8 },
        { from: 616, file: 'audio/dice-roll.wav', volume: 0.65 },
        { from: 748, file: 'audio/whoosh-cut.wav', volume: 0.62 },
        { from: 780, file: 'audio/impact-boom.wav', volume: 0.92 },
        { from: 852, file: 'audio/crown-fanfare.wav', volume: 0.75 },
      ];
    case 2:
      return [
        { from: 85, file: 'audio/whoosh-cut.wav', volume: 0.4 },
        { from: 170, file: 'audio/whoosh-cut.wav', volume: 0.4 },
        { from: 255, file: 'audio/whoosh-cut.wav', volume: 0.4 },
        { from: 348, file: 'audio/whoosh-cut.wav', volume: 0.5 },
        { from: 382, file: 'audio/dice-roll.wav', volume: 0.75 },
        { from: 508, file: 'audio/crate-smash.wav', volume: 0.65 },
        { from: 606, file: 'audio/whoosh-cut.wav', volume: 0.55 },
        { from: 642, file: 'audio/impact-boom.wav', volume: 0.78 },
        { from: 730, file: 'audio/dice-roll.wav', volume: 0.75 },
        { from: 814, file: 'audio/impact-boom.wav', volume: 0.86 },
        { from: 852, file: 'audio/crown-fanfare.wav', volume: 0.75 },
      ];
    case 3:
      return [
        { from: 30, file: 'audio/dice-roll.wav', volume: 0.75 },
        { from: 158, file: 'audio/crate-smash.wav', volume: 0.82 },
        { from: 252, file: 'audio/dice-roll.wav', volume: 0.68 },
        { from: 530, file: 'audio/whoosh-cut.wav', volume: 0.62 },
        { from: 642, file: 'audio/dice-roll.wav', volume: 0.75 },
        { from: 730, file: 'audio/impact-boom.wav', volume: 0.8 },
        { from: 852, file: 'audio/crown-fanfare.wav', volume: 0.75 },
      ];
    case 4:
      return [
        { from: 24, file: 'audio/dice-roll.wav', volume: 0.68 },
        { from: 205, file: 'audio/dice-roll.wav', volume: 0.68 },
        { from: 438, file: 'audio/whoosh-cut.wav', volume: 0.62 },
        { from: 480, file: 'audio/impact-boom.wav', volume: 0.94 },
        { from: 632, file: 'audio/dice-roll.wav', volume: 0.75 },
        { from: 852, file: 'audio/crown-fanfare.wav', volume: 0.75 },
      ];
    case 5:
      return [
        { from: 22, file: 'audio/crate-smash.wav', volume: 0.6 },
        { from: 64, file: 'audio/dice-roll.wav', volume: 0.72 },
        { from: 158, file: 'audio/crate-smash.wav', volume: 0.78 },
        { from: 280, file: 'audio/whoosh-cut.wav', volume: 0.55 },
        { from: 318, file: 'audio/impact-boom.wav', volume: 0.8 },
        { from: 494, file: 'audio/whoosh-cut.wav', volume: 0.55 },
        { from: 532, file: 'audio/whoosh-cut.wav', volume: 0.82 },
        { from: 696, file: 'audio/dice-roll.wav', volume: 0.72 },
        { from: 852, file: 'audio/crown-fanfare.wav', volume: 0.75 },
      ];
    case 6:
      return [
        { from: 112, file: 'audio/whoosh-cut.wav', volume: 0.76 },
        { from: 184, file: 'audio/crate-smash.wav', volume: 0.68 },
        { from: 372, file: 'audio/crate-smash.wav', volume: 0.65 },
        { from: 492, file: 'audio/dice-roll.wav', volume: 0.72 },
        { from: 608, file: 'audio/impact-boom.wav', volume: 0.94 },
        { from: 718, file: 'audio/dice-roll.wav', volume: 0.74 },
        { from: 852, file: 'audio/crown-fanfare.wav', volume: 0.75 },
      ];
    case 7:
      return [
        { from: 138, file: 'audio/whoosh-cut.wav', volume: 0.45 },
        { from: 240, file: 'audio/whoosh-cut.wav', volume: 0.5 },
        { from: 320, file: 'audio/crate-smash.wav', volume: 0.74 },
        { from: 494, file: 'audio/impact-boom.wav', volume: 0.92 },
        { from: 656, file: 'audio/dice-roll.wav', volume: 0.75 },
        { from: 770, file: 'audio/crown-fanfare.wav', volume: 0.85 },
      ];
    default:
      return [
        { from: 168, file: 'audio/whoosh-cut.wav', volume: 0.5 },
        { from: 200, file: 'audio/dice-roll.wav', volume: 0.75 },
        { from: 382, file: 'audio/crate-smash.wav', volume: 0.78 },
        { from: 522, file: 'audio/dice-roll.wav', volume: 0.66 },
        { from: 658, file: 'audio/dice-roll.wav', volume: 0.76 },
        { from: 794, file: 'audio/impact-boom.wav', volume: 0.92 },
        { from: 852, file: 'audio/crown-fanfare.wav', volume: 0.8 },
      ];
  }
}

function buildScenarioFrame(scenario: number, frame: number): FrameState {
  // ---------------------------------------------------------------------------
  // SCENARIO 1: Active Match Rejoin -> Lobby -> Waiting Room -> Match + Orbital KO
  // ---------------------------------------------------------------------------
  if (scenario === 1) {
    if (frame < 132) {
      return {
        topOverlay: {
          pillBadge: 'REAL GAMEPLAY · REJOIN FLOW',
          pillGradient: 'linear-gradient(180deg, #FACC15 0%, #D97706 100%)',
          pillTextColor: '#111827',
          headline: 'NEVER LOSE A MATCH',
          highlightWords: ['NEVER', 'MATCH'],
          accentColor: '#FACC15',
          subtitle: 'Instant Rejoin, Stay on Home, or Exit',
        },
        screen: (
          <ExactLobbyScreen
            arenaTab="no_mercy"
            selectedVariant="classic_chaos"
            showRejoinModal={true}
            rejoinPressedBtn={frame >= 96 ? 'stay' : null}
          />
        ),
        tiltYDeg: interpolate(frame, [0, 132], [-3, 1.5]),
      };
    }

    if (frame < 228) {
      return {
        topOverlay: {
          pillBadge: 'CLASSIC LUDO + NO MERCY',
          pillGradient: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
          headline: 'PICK YOUR ARENA',
          highlightWords: ['ARENA'],
          accentColor: '#FACC15',
          subtitle: 'All 17 Powers · Mystery Crates Every Turn',
        },
        screen: (
          <ExactLobbyScreen
            arenaTab="no_mercy"
            selectedVariant="classic_chaos"
            showRejoinModal={false}
            ctaPressed={frame >= 196}
          />
        ),
        tiltYDeg: interpolate(frame, [132, 228], [2, -2]),
      };
    }

    if (frame < 336) {
      const filledCount = frame < 252 ? 2 : frame < 282 ? 3 : 4;
      return {
        topOverlay: {
          pillBadge: 'LIVE 4P MATCHMAKING',
          pillGradient: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
          headline: 'ROOM #NM84K2 READY',
          highlightWords: ['#NM84K2'],
          accentColor: '#FACC15',
          subtitle: filledCount < 4 ? 'Matching real opponents...' : '4/4 Players Locked · Launching!',
        },
        screen: (
          <ExactWaitingRoomScreen
            modeTitle="Classic No Mercy"
            modeSubtitle="All 17 powers · Mystery crates"
            roomCode="NM84K2"
            filledCount={filledCount}
            startPressed={frame >= 306}
            statusText={filledCount < 4 ? `Finding players (${filledCount}/4)...` : 'All 4 players ready · Starting!'}
          />
        ),
        tiltYDeg: interpolate(frame, [228, 336], [-2, 2]),
      };
    }

    // Live Match Arena (f336..852)
    // Turn 1: f336..460 (Red rolls 6 -> exits yard to [6,1])
    // Bonus Turn: f460..600 (Red rolls 3 -> hops [6,1]->[6,4] smashes crate -> Orbital Strike Equipped!)
    // Turn 2: f600..710 (Elena Green rolls 5 -> hops [1,8]->[6,9])
    // Turn 3: f710..852 (Red casts authentic Orbital Strike Rocket onto prominent exposed Blue [10,6] -> visible arc KO back to yard!)
    const redExitP = range01(frame, 404, 444);
    const redHopP = range01(frame, 514, 566);
    const greenHopP = range01(frame, 646, 696);
    const orbitalP = range01(frame, 738, 826); // impact at progress 0.48 -> f780!
    const crateSmashed = frame >= 564;
    const blueKO = frame >= 780;
    const blueRetreatP = range01(frame, 780, 834);

    let redPin1: AnimatedPin & { movable?: boolean };
    const redSlot0 = yardSlotCoord('red', 0);
    if (frame < 404) {
      redPin1 = { color: 'red', ...redSlot0, movable: frame >= 390 };
    } else if (frame < 514) {
      redPin1 = {
        color: 'red',
        row: interpolate(redExitP, [0, 1], [redSlot0.row, 6]),
        col: interpolate(redExitP, [0, 1], [redSlot0.col, 1]),
        lift: Math.sin(redExitP * Math.PI) * 1.15,
        movable: frame >= 502 && frame < 514,
      };
    } else {
      const h = sampleHopPath(PATH_RED_START_TO_CRATE, redHopP);
      redPin1 = { color: 'red', ...h };
    }

    const greenPos = sampleHopPath(PATH_GREEN_START_5, greenHopP);
    const bluePin: AnimatedPin = blueKO
      ? { color: 'blue', ...retreatToYard([10, 6], 'blue', blueRetreatP) }
      : { color: 'blue', row: 10, col: 6 };

    const cleanPins: Array<AnimatedPin & { movable?: boolean }> = [
      ...yardPins('red', 3),
      redPin1,
      ...yardPins('green', 3),
      { color: 'green', ...greenPos },
      ...yardPins('yellow', 3),
      { color: 'yellow', row: 8, col: 12 },
      ...yardPins('blue', 3),
      bluePin,
    ];

    let activeTurnColor: PinColor = 'red';
    let diceVal = 6;
    let diceRolling = false;
    let canRoll = true;
    let rollPressed = false;
    let dicePrimaryLabel = 'ROLL DICE';
    let diceSubtext = 'Your Turn · Tap to Roll!';
    let seats = baseSeats();

    if (frame < 460) {
      const d = diceFaceDuringRoll(frame, 360, 392, 6);
      diceVal = d.value;
      diceRolling = d.rolling;
      rollPressed = frame >= 352 && frame < 366;
      canRoll = frame < 392;
      dicePrimaryLabel = frame < 392 ? 'ROLL DICE' : 'ROLLED 6';
      diceSubtext = frame < 392 ? 'Your Turn · Tap to Roll!' : 'Rolled 6 · Tap Highlighted Pawn!';
      seats = baseSeats({ red: { statusTag: frame < 392 ? 'YOUR TURN' : 'ROLLED 6' } });
    } else if (frame < 600) {
      const d = diceFaceDuringRoll(frame, 478, 504, 3);
      diceVal = d.value;
      diceRolling = d.rolling;
      rollPressed = frame >= 470 && frame < 482;
      canRoll = frame < 504;
      dicePrimaryLabel = frame < 504 ? 'ROLL DICE' : 'ROLLED 3';
      diceSubtext = frame < 504 ? 'Bonus Roll (6!) · Tap to Roll' : 'Rolled 3 · Moving 3 Squares!';
      seats = baseSeats({ red: { statusTag: frame < 504 ? 'BONUS 6!' : 'ROLLED 3' } });
    } else if (frame < 710) {
      activeTurnColor = 'green';
      const d = diceFaceDuringRoll(frame, 616, 642, 5);
      diceVal = d.value;
      diceRolling = d.rolling;
      canRoll = false;
      dicePrimaryLabel = frame < 642 ? 'WAIT TURN' : 'ROLLED 5';
      diceSubtext = frame < 642 ? 'Elena is rolling...' : 'Elena rolled 5 · Moving 5 squares';
      seats = baseSeats({
        red: { statusTag: 'WAIT TURN' },
        green: { statusTag: frame < 642 ? 'ROLLING...' : 'ROLLED 5' },
      });
    } else {
      activeTurnColor = 'red';
      diceVal = 5;
      canRoll = frame < 720;
      dicePrimaryLabel = frame < 780 ? 'ORBITAL STRIKE' : 'K.O. BONUS!';
      diceSubtext = frame < 780 ? 'Rocket Locked on Vikram at [10,6]!' : 'Vikram blasted back to Blue yard!';
      seats = baseSeats({
        red: { statusTag: 'YOUR TURN' },
        blue: { statusTag: blueKO ? 'KNOCKED OUT!' : 'WAIT TURN' },
      });
    }

    const arenaProps: ExactMatchArenaProps = {
      modeLabel: 'Classic No Mercy',
      activeTurnColor,
      turnTimerProgress: frame < 460 ? 1 - range01(frame, 336, 460) * 0.45 : frame < 600 ? 1 - range01(frame, 460, 600) * 0.4 : frame < 710 ? 1 - range01(frame, 600, 710) * 0.5 : 1 - range01(frame, 710, 852) * 0.35,
      seats,
      pins: cleanPins,
      crates: crateSmashed ? [[3, 6]] : [[6, 4], [3, 6]],
      heldPowerIds: crateSmashed && frame < 742 ? ['instant_kill'] : [],
      highlightedPowerId: frame >= 716 && frame < 742 ? 'instant_kill' : undefined,
      canCastPower: activeTurnColor === 'red',
      targetingPrompt:
        frame >= 718 && frame < 744
          ? { powerName: 'Orbital Strike', text: 'Tap exposed Blue pin at [10,6]' }
          : null,
      equippedFlourishPowerId: frame >= 564 && frame < 626 ? 'instant_kill' : null,
      highlightExposedRing: frame >= 720 && frame < 748 ? [10, 6] : undefined,
      orbitalStrikeFx:
        orbitalP > 0 && orbitalP < 1
          ? { actorColor: 'red', target: [10, 6], progress: orbitalP }
          : undefined,
      shockwave:
        frame >= 564 && frame < 598
          ? { row: 6, col: 4, progress: range01(frame, 564, 598), color: '#FACC15' }
          : undefined,
      callout:
        frame >= 780
          ? { row: 9.8, col: 6, text: 'ORBITAL KO! 🚀', bg: '#E11D48', textColor: '#FFFFFF' }
          : frame >= 564 && frame < 612
            ? { row: 6, col: 4, text: 'CRATE LOOT! ⚡', bg: '#FEF08A', textColor: '#111827' }
            : undefined,
      diceValue: diceVal,
      diceRolling,
      canRoll,
      rollPressed,
      dicePrimaryLabel,
      diceSubtext,
    };

    const topOverlay: TopOverlaySpec =
      frame < 564
        ? {
            pillBadge: 'REAL DICE · EXACT MOVEMENT',
            pillGradient: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
            headline: frame < 460 ? 'ROLL 6 TO EXIT' : 'ROLLED 3 -> CRATE!',
            highlightWords: ['6', '3', 'CRATE!'],
            accentColor: '#FACC15',
            subtitle: 'Every roll controls exact cell-by-cell movement',
          }
        : frame < 710
          ? {
              pillBadge: 'POWER LOOTED FROM [?] CRATE',
              pillGradient: 'linear-gradient(180deg, #FACC15 0%, #D97706 100%)',
              pillTextColor: '#111827',
              headline: 'ORBITAL STRIKE EQUIPPED',
              highlightWords: ['ORBITAL', 'STRIKE'],
              accentColor: '#FB7185',
              subtitle: 'Wait Turn -> Elena Rolled 5',
            }
          : {
              pillBadge: 'NO MERCY · ORBITAL STRIKE',
              pillGradient: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
              headline: 'EXPOSED PIN? ORBITAL KO!',
              highlightWords: ['ORBITAL', 'KO!'],
              accentColor: '#FACC15',
              subtitle: 'Rocket locks on & blasts rival back to yard',
            };

    return {
      topOverlay,
      screen: <ExactMatchArena {...arenaProps} />,
      phoneZoom: frame >= 764 && frame < 842 ? interpolate(frame, [764, 784, 842], [1, 1.06, 1.01]) : 1,
      phoneShake: frame >= 780 && frame < 804 ? 15 : frame >= 564 && frame < 578 ? 6 : 0,
    };
  }

  // ---------------------------------------------------------------------------
  // SCENARIO 2: Power Vault Draft -> Lucky 6 + Iron Shield Block + Capture
  // ---------------------------------------------------------------------------
  if (scenario === 2) {
    if (frame < 348) {
      let activeCategory: PowerSuit = 'attack';
      let selected = ['instant_kill'];
      let highlighted = 'instant_kill';
      if (frame < 85) {
        activeCategory = 'attack';
        selected = frame < 45 ? ['instant_kill'] : ['instant_kill', 'cluster_grenade'];
        highlighted = frame < 45 ? 'instant_kill' : 'cluster_grenade';
      } else if (frame < 170) {
        activeCategory = 'defense';
        selected =
          frame < 128
            ? ['instant_kill', 'cluster_grenade', 'iron_shield']
            : ['instant_kill', 'cluster_grenade', 'iron_shield', 'dodge_evade'];
        highlighted = frame < 128 ? 'iron_shield' : 'dodge_evade';
      } else if (frame < 255) {
        activeCategory = 'control';
        selected = ['instant_kill', 'cluster_grenade', 'iron_shield', 'dodge_evade', 'wormhole_portal'];
        highlighted = 'wormhole_portal';
      } else {
        activeCategory = 'utility';
        selected = ['instant_kill', 'cluster_grenade', 'iron_shield', 'dodge_evade', 'wormhole_portal', 'lucky_six'];
        highlighted = 'lucky_six';
      }
      return {
        topOverlay: {
          pillBadge: 'POWER VAULT · 4 SUITS',
          pillGradient: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
          headline: 'BUILD YOUR NO MERCY DECK',
          highlightWords: ['DECK'],
          accentColor: '#FACC15',
          subtitle: 'Attack · Defense · Control · Special',
        },
        screen: (
          <ExactPowerVaultScreen
            activeCategory={activeCategory}
            selectedPowerIds={selected}
            highlightedPowerId={highlighted}
            confirmPressed={frame >= 314}
          />
        ),
        tiltYDeg: interpolate(frame, [0, 348], [-2.5, 2.5]),
      };
    }

    // Live Match Arena (f348..852)
    const hop1P = range01(frame, 424, 488);
    const shieldCastP = range01(frame, 504, 584);
    const orbitalBlockP = range01(frame, 594, 694); // impact right at f642!
    const hop2P = range01(frame, 766, 816);
    const greenCaptured = frame >= 814;
    const greenRetreatP = range01(frame, 814, 848);
    const redShielded = frame >= 518 && frame < 686;

    const redPos = frame < 766 ? sampleHopPath(PATH_RED_START_6, hop1P) : sampleHopPath(PATH_RED_6_TO_10, hop2P);
    const greenPin: AnimatedPin = greenCaptured
      ? { color: 'green', ...retreatToYard([0, 6], 'green', greenRetreatP) }
      : { color: 'green', row: 0, col: 6 };

    const pins: Array<AnimatedPin & { movable?: boolean }> = [
      ...yardPins('red', 3),
      { color: 'red', ...redPos, shielded: redShielded, movable: (frame >= 412 && frame < 424) || (frame >= 756 && frame < 766) },
      ...yardPins('green', 3),
      greenPin,
      ...yardPins('yellow', 3),
      { color: 'yellow', row: 8, col: 11 },
      ...yardPins('blue', 3),
      { color: 'blue', row: 13, col: 6 },
    ];

    let activeTurnColor: PinColor = 'red';
    let diceVal = 6;
    let diceRolling = false;
    let canRoll = true;
    let rollPressed = false;
    let luckySixPrimed = false;
    let dicePrimaryLabel = 'ROLL DICE';
    let diceSubtext = 'Your Turn · Lucky 6 Primed!';
    let seats = baseSeats();

    if (frame < 500) {
      const d = diceFaceDuringRoll(frame, 382, 412, 6);
      diceVal = d.value;
      diceRolling = d.rolling;
      luckySixPrimed = frame >= 354 && frame < 424;
      rollPressed = frame >= 374 && frame < 386;
      canRoll = frame < 412;
      dicePrimaryLabel = frame < 412 ? 'LUCKY 6 ROLL' : 'ROLLED 6';
      diceSubtext = frame < 412 ? 'Guaranteed 6 · Zero Penalty!' : 'Rolled 6 · Advancing 6 squares!';
      seats = baseSeats({ red: { statusTag: frame < 412 ? 'LUCKY 6!' : 'ROLLED 6' } });
    } else if (frame < 590) {
      diceVal = 6;
      canRoll = false;
      dicePrimaryLabel = 'IRON SHIELD';
      diceSubtext = 'Shield Activated on Red Pawn!';
      seats = baseSeats({ red: { statusTag: 'SHIELDED', shielded: true } });
    } else if (frame < 712) {
      activeTurnColor = 'blue';
      diceVal = 4;
      canRoll = false;
      dicePrimaryLabel = 'WAIT TURN';
      diceSubtext = frame < 642 ? 'Vikram fires Orbital Strike!' : 'IRON SHIELD DEFLECTED ROCKET!';
      seats = baseSeats({
        red: { statusTag: 'WAIT TURN', shielded: redShielded },
        blue: { statusTag: 'STRIKE!' },
      });
    } else {
      activeTurnColor = 'red';
      const d = diceFaceDuringRoll(frame, 730, 756, 4);
      diceVal = d.value;
      diceRolling = d.rolling;
      rollPressed = frame >= 722 && frame < 734;
      canRoll = frame < 756;
      dicePrimaryLabel = frame < 756 ? 'ROLL DICE' : 'ROLLED 4';
      diceSubtext = greenCaptured ? 'CAPTURED Elena! +Bonus Roll' : 'Rolled 4 · Capture Green at [0,6]!';
      seats = baseSeats({
        red: { statusTag: frame < 756 ? 'YOUR TURN' : 'ROLLED 4' },
        green: { statusTag: greenCaptured ? 'CAPTURED!' : 'WAIT TURN' },
      });
    }

    return {
      topOverlay:
        frame < 590
          ? {
              pillBadge: 'LUCKY 6 + IRON SHIELD',
              pillGradient: 'linear-gradient(180deg, #FACC15 0%, #D97706 100%)',
              pillTextColor: '#111827',
              headline: frame < 500 ? 'GUARANTEED 6 ROLL' : 'SHIELD ACTIVATED',
              highlightWords: ['6', 'SHIELD'],
              accentColor: '#38BDF8',
              subtitle: 'Real Power Vault deck in live match',
            }
          : frame < 712
            ? {
                pillBadge: 'DEFENSE COUNTERPLAY',
                pillGradient: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
                headline: 'ROCKET DEFLECTED!',
                highlightWords: ['DEFLECTED!'],
                accentColor: '#38BDF8',
                subtitle: 'Iron Shield ricochets Orbital Strike cleanly',
              }
            : {
                pillBadge: 'COUNTER CAPTURE',
                pillGradient: 'linear-gradient(180deg, #22C55E 0%, #15803D 100%)',
                headline: 'ROLLED 4 -> CAPTURE!',
                highlightWords: ['CAPTURE!'],
                accentColor: '#FACC15',
                subtitle: 'Legal dice move sends rival back to yard',
              },
      screen: (
        <ExactMatchArena
          modeLabel="Custom Powers"
          activeTurnColor={activeTurnColor}
          turnTimerProgress={0.72}
          seats={seats}
          pins={pins}
          crates={[[6, 10], [11, 8]]}
          heldPowerIds={frame < 382 ? ['lucky_six', 'iron_shield'] : frame < 514 ? ['iron_shield'] : []}
          highlightedPowerId={frame < 382 ? 'lucky_six' : frame >= 500 && frame < 514 ? 'iron_shield' : undefined}
          ironShieldCastFx={
            shieldCastP > 0 && shieldCastP < 1
              ? { actorColor: 'red', progress: shieldCastP }
              : undefined
          }
          orbitalStrikeFx={
            orbitalBlockP > 0 && orbitalBlockP < 1
              ? { actorColor: 'blue', target: [4, 6], progress: orbitalBlockP, blocked: true }
              : undefined
          }
          shockwave={
            frame >= 814 && frame < 850
              ? { row: 0, col: 6, progress: range01(frame, 814, 850), color: '#E11D48' }
              : undefined
          }
          callout={
            frame >= 642 && frame < 710
              ? { row: 4, col: 6, text: 'BLOCKED! 🛡️', bg: '#38BDF8', textColor: '#0F172A' }
              : greenCaptured
                ? { row: 1.4, col: 6, text: 'CAPTURE! +1', bg: '#22C55E', textColor: '#FFFFFF' }
                : undefined
          }
          diceValue={diceVal}
          diceRolling={diceRolling}
          canRoll={canRoll}
          rollPressed={rollPressed}
          luckySixPrimed={luckySixPrimed}
          dicePrimaryLabel={dicePrimaryLabel}
          diceSubtext={diceSubtext}
        />
      ),
      phoneZoom: frame >= 632 && frame < 702 ? 1.05 : 1,
      phoneShake: (frame >= 642 && frame < 658) || (frame >= 814 && frame < 832) ? 12 : 0,
    };
  }

  // ---------------------------------------------------------------------------
  // SCENARIO 3: Full Turn Loop (YOUR TURN -> ROLLED 3 -> Crate -> WAIT TURN ROLLED 5 -> Wormhole Warp)
  // ---------------------------------------------------------------------------
  if (scenario === 3) {
    const redHop1P = range01(frame, 92, 160);
    const blueHopP = range01(frame, 296, 386);
    const portalOpen = frame >= 530;
    const redIntoPortalP = range01(frame, 694, 728);
    const redAfterWarpP = range01(frame, 738, 774);
    const crateLooted = frame >= 158;

    let redPos: { row: number; col: number; lift: number };
    if (frame < 694) {
      redPos = sampleHopPath(PATH_RED_START_TO_CRATE, redHop1P);
    } else if (frame < 732) {
      redPos = sampleHopPath([[6, 4], [6, 5]], redIntoPortalP);
    } else {
      redPos = sampleHopPath([[8, 1], [8, 0]], redAfterWarpP);
    }

    const bluePos = sampleHopPath(PATH_BLUE_32_TO_37, blueHopP);

    const warpScale =
      frame >= 724 && frame < 732
        ? interpolate(frame, [724, 732], [1, 0.2], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
        : frame >= 732 && frame < 742
          ? interpolate(frame, [732, 742], [0.2, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
          : 1;

    const pins: Array<AnimatedPin & { movable?: boolean }> = [
      ...yardPins('red', 3),
      { color: 'red', ...redPos, scale: warpScale, movable: (frame >= 64 && frame < 92) || (frame >= 672 && frame < 694) },
      ...yardPins('green', 3),
      { color: 'green', row: 2, col: 6 },
      ...yardPins('yellow', 3),
      { color: 'yellow', row: 8, col: 13 },
      ...yardPins('blue', 3),
      { color: 'blue', ...bluePos },
    ];

    let activeTurnColor: PinColor = 'red';
    let diceVal = 3;
    let diceRolling = false;
    let canRoll = true;
    let rollPressed = false;
    let dicePrimaryLabel = 'ROLL DICE';
    let diceSubtext = 'Your Turn · Tap to Roll!';
    let seats = baseSeats();

    if (frame < 230) {
      const d = diceFaceDuringRoll(frame, 30, 62, 3);
      diceVal = d.value;
      diceRolling = d.rolling;
      rollPressed = frame >= 20 && frame < 34;
      canRoll = frame < 62;
      dicePrimaryLabel = frame < 62 ? 'ROLL DICE' : 'ROLLED 3';
      diceSubtext = frame < 62 ? 'Your Turn · Tap to Roll!' : 'Rolled 3 · Moving cell by cell!';
      seats = baseSeats({ red: { statusTag: frame < 62 ? 'YOUR TURN' : 'ROLLED 3' } });
    } else if (frame < 420) {
      activeTurnColor = 'blue';
      const d = diceFaceDuringRoll(frame, 252, 286, 5);
      diceVal = d.value;
      diceRolling = d.rolling;
      canRoll = false;
      dicePrimaryLabel = frame < 286 ? 'WAIT TURN' : 'ROLLED 5';
      diceSubtext = frame < 286 ? 'Vikram is rolling...' : 'Vikram rolled 5 · Moving 5 cells';
      seats = baseSeats({
        red: { statusTag: 'WAIT TURN' },
        blue: { statusTag: frame < 286 ? 'ROLLING...' : 'ROLLED 5' },
      });
    } else if (frame < 620) {
      activeTurnColor = 'red';
      diceVal = 5;
      canRoll = false;
      dicePrimaryLabel = 'WORMHOLE RIFT';
      diceSubtext = portalOpen ? 'Portals A <-> B Linked for 9 Turns!' : 'Linking Start & End Portals...';
      seats = baseSeats({ red: { statusTag: 'YOUR TURN' } });
    } else {
      activeTurnColor = 'red';
      const d = diceFaceDuringRoll(frame, 642, 670, 2);
      diceVal = d.value;
      diceRolling = d.rolling;
      rollPressed = frame >= 632 && frame < 646;
      canRoll = frame < 670;
      dicePrimaryLabel = frame < 670 ? 'ROLL DICE' : 'ROLLED 2';
      diceSubtext = frame < 732 ? 'Rolled 2 · Entering Portal A!' : 'WARPED 44 TILES TO HOME STRETCH!';
      seats = baseSeats({ red: { statusTag: frame < 670 ? 'YOUR TURN' : 'ROLLED 2' } });
    }

    return {
      topOverlay:
        frame < 230
          ? {
              pillBadge: 'TURN 1 · YOUR TURN',
              pillGradient: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
              headline: 'ROLLED 3 -> CRATE LOOT',
              highlightWords: ['3', 'LOOT'],
              accentColor: '#FACC15',
              subtitle: 'Cell-by-cell legal Ludo track movement',
            }
          : frame < 420
            ? {
                pillBadge: 'TURN 2 · WAIT TURN',
                pillGradient: 'linear-gradient(180deg, #64748B 0%, #334155 100%)',
                headline: 'VIKRAM ROLLED 5',
                highlightWords: ['5'],
                accentColor: '#60A5FA',
                subtitle: 'Live turn rotation & opponent steps',
              }
            : {
                pillBadge: 'WORMHOLE RIFT WARP',
                pillGradient: 'linear-gradient(180deg, #818CF8 0%, #4F46E5 100%)',
                headline: frame < 732 ? 'LINK TWO PORTALS' : '44-TILE INSTANT WARP!',
                highlightWords: ['PORTALS', 'WARP!'],
                accentColor: '#FACC15',
                subtitle: 'Rolled 2 -> Warp right beside Home Stretch!',
              },
      screen: (
        <ExactMatchArena
          modeLabel="Classic No Mercy"
          activeTurnColor={activeTurnColor}
          turnTimerProgress={0.68}
          seats={seats}
          pins={pins}
          crates={crateLooted ? [[6, 11]] : [[6, 4], [6, 11]]}
          wormholes={portalOpen ? [[6, 5], [8, 1]] : undefined}
          heldPowerIds={crateLooted && !portalOpen ? ['wormhole_portal'] : []}
          highlightedPowerId={frame >= 438 && !portalOpen ? 'wormhole_portal' : undefined}
          targetingPrompt={
            frame >= 448 && frame < 490
              ? { powerName: 'Wormhole', text: 'Step 1/2: Tap Entry Portal tile' }
              : frame >= 490 && frame < 530
                ? { powerName: 'Wormhole', text: 'Step 2/2: Tap Exit Portal tile' }
                : null
          }
          equippedFlourishPowerId={frame >= 158 && frame < 224 ? 'wormhole_portal' : null}
          shockwave={
            frame >= 728 && frame < 776
              ? { row: 8, col: 1, progress: range01(frame, 728, 776), color: '#818CF8' }
              : undefined
          }
          callout={
            frame >= 736
              ? { row: 8, col: 1.5, text: 'WARPED +44! 🌀', bg: '#4F46E5', textColor: '#FFFFFF' }
              : undefined
          }
          tauntPopup={frame >= 776 ? { emoji: '😎', label: 'See ya at Home!', from: 'YOU' } : null}
          diceValue={diceVal}
          diceRolling={diceRolling}
          canRoll={canRoll}
          rollPressed={rollPressed}
          dicePrimaryLabel={dicePrimaryLabel}
          diceSubtext={diceSubtext}
        />
      ),
      phoneZoom: frame >= 724 && frame < 810 ? interpolate(frame, [724, 745, 810], [1, 1.07, 1.02]) : 1,
      phoneShake: frame >= 728 && frame < 744 ? 10 : 0,
    };
  }

  // ---------------------------------------------------------------------------
  // SCENARIO 4: Cluster Grenade +/-2 AOE Double KO + 5-Step Advance
  // ---------------------------------------------------------------------------
  if (scenario === 4) {
    const greenHopP = range01(frame, 64, 152);
    const yellowHopP = range01(frame, 240, 316);
    const grenadeP = range01(frame, 424, 540); // tumbling bomb lands & detonates at f480!
    const blastArmed = frame >= 412 && frame < 516;
    const koTriggered = frame >= 480;
    const koRetreatP = range01(frame, 480, 536);
    const redHopP = range01(frame, 672, 774);

    const greenPos = koTriggered
      ? retreatToYard([8, 10], 'green', koRetreatP)
      : sampleHopPath(PATH_GREEN_25_TO_29, greenHopP);
    const yellowPos = koTriggered
      ? retreatToYard([8, 11], 'yellow', koRetreatP)
      : sampleHopPath(PATH_YELLOW_26_TO_28, yellowHopP);
    const redPos = sampleHopPath(PATH_RED_44_TO_49, redHopP);

    const pins: Array<AnimatedPin & { movable?: boolean }> = [
      ...yardPins('red', 3),
      { color: 'red', ...redPos, movable: frame >= 660 && frame < 672 },
      ...yardPins('green', 3),
      { color: 'green', ...greenPos },
      ...yardPins('yellow', 3),
      { color: 'yellow', ...yellowPos },
      ...yardPins('blue', 3),
      { color: 'blue', row: 12, col: 8 }, // Safe Star! Untouched!
    ];

    let activeTurnColor: PinColor = 'green';
    let diceVal = 4;
    let diceRolling = false;
    let canRoll = false;
    let rollPressed = false;
    let dicePrimaryLabel = 'WAIT TURN';
    let diceSubtext = 'Elena rolled 4';
    let seats = baseSeats();

    if (frame < 185) {
      activeTurnColor = 'green';
      const d = diceFaceDuringRoll(frame, 24, 54, 4);
      diceVal = d.value;
      diceRolling = d.rolling;
      dicePrimaryLabel = frame < 54 ? 'WAIT TURN' : 'ROLLED 4';
      diceSubtext = frame < 54 ? 'Elena is rolling...' : 'Elena moved to exposed [8,10]!';
      seats = baseSeats({ green: { statusTag: frame < 54 ? 'ROLLING...' : 'ROLLED 4' } });
    } else if (frame < 360) {
      activeTurnColor = 'yellow';
      const d = diceFaceDuringRoll(frame, 205, 232, 2);
      diceVal = d.value;
      diceRolling = d.rolling;
      dicePrimaryLabel = frame < 232 ? 'WAIT TURN' : 'ROLLED 2';
      diceSubtext = frame < 232 ? 'Aarav is rolling...' : 'Aarav moved right beside Elena!';
      seats = baseSeats({ yellow: { statusTag: frame < 232 ? 'ROLLING...' : 'ROLLED 2' } });
    } else if (frame < 610) {
      activeTurnColor = 'red';
      diceVal = 2;
      dicePrimaryLabel = koTriggered ? 'DOUBLE KO!' : 'GRENADE AOE';
      diceSubtext = koTriggered ? 'Elena & Aarav blown back to yards!' : 'Bomb locked on exposed [8,10] (±2 blast)';
      seats = baseSeats({
        red: { statusTag: 'YOUR TURN' },
        green: { statusTag: koTriggered ? 'KNOCKED OUT!' : 'WAIT TURN' },
        yellow: { statusTag: koTriggered ? 'KNOCKED OUT!' : 'WAIT TURN' },
      });
    } else {
      activeTurnColor = 'red';
      const d = diceFaceDuringRoll(frame, 632, 660, 5);
      diceVal = d.value;
      diceRolling = d.rolling;
      rollPressed = frame >= 624 && frame < 636;
      canRoll = frame < 660;
      dicePrimaryLabel = frame < 660 ? 'ROLL DICE' : 'ROLLED 5';
      diceSubtext = frame < 660 ? 'Your Turn · Tap to Roll!' : 'Rolled 5 · Racing to Home Stretch!';
      seats = baseSeats({ red: { statusTag: frame < 660 ? 'YOUR TURN' : 'ROLLED 5' } });
    }

    const grenadeTiles: [number, number][] = [[8, 12], [8, 11], [8, 10], [8, 9], [9, 8]];

    return {
      topOverlay:
        frame < 360
          ? {
              pillBadge: 'RIVALS GROUPING UP',
              pillGradient: 'linear-gradient(180deg, #F59E0B 0%, #B45309 100%)',
              headline: 'BIG MISTAKE...',
              highlightWords: ['MISTAKE...'],
              accentColor: '#FB7185',
              subtitle: 'Two exposed rivals within ±2 squares',
            }
          : frame < 610
            ? {
                pillBadge: 'CLUSTER GRENADE · AOE',
                pillGradient: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
                headline: 'INSTANT DOUBLE KO!',
                highlightWords: ['DOUBLE', 'KO!'],
                accentColor: '#FACC15',
                subtitle: 'Blasts both exposed rivals back to their yards',
              }
            : {
                pillBadge: 'BOARD CLEARED',
                pillGradient: 'linear-gradient(180deg, #22C55E 0%, #15803D 100%)',
                headline: 'ROLLED 5 -> WIDE OPEN',
                highlightWords: ['5', 'OPEN'],
                accentColor: '#FACC15',
                subtitle: 'Clear path straight to Red Home Run',
              },
      screen: (
        <ExactMatchArena
          modeLabel="Classic No Mercy"
          activeTurnColor={activeTurnColor}
          turnTimerProgress={0.75}
          seats={seats}
          pins={pins}
          crates={[[6, 3], [3, 6]]}
          blastTiles={blastArmed ? grenadeTiles : []}
          heldPowerIds={frame < 428 ? ['cluster_grenade'] : []}
          highlightedPowerId={frame >= 384 && frame < 428 ? 'cluster_grenade' : undefined}
          targetingPrompt={
            frame >= 394 && frame < 428
              ? { powerName: 'Cluster Grenade', text: 'Tap exposed square for ±2 AOE blast' }
              : null
          }
          clusterGrenadeFx={
            grenadeP > 0 && grenadeP < 1
              ? { actorColor: 'red', target: [8, 10], blastTiles: grenadeTiles, progress: grenadeP }
              : undefined
          }
          callout={
            frame >= 482 && frame < 618
              ? { row: 8, col: 10, text: 'DOUBLE KO! 💣', bg: '#E11D48', textColor: '#FFFFFF' }
              : undefined
          }
          diceValue={diceVal}
          diceRolling={diceRolling}
          canRoll={canRoll}
          rollPressed={rollPressed}
          dicePrimaryLabel={dicePrimaryLabel}
          diceSubtext={diceSubtext}
        />
      ),
      phoneZoom: frame >= 474 && frame < 580 ? interpolate(frame, [474, 494, 580], [1, 1.07, 1.01]) : 1,
      phoneShake: frame >= 480 && frame < 506 ? 16 : 0,
    };
  }

  // ---------------------------------------------------------------------------
  // SCENARIO 5: Iron Shield Block + Shadow Dodge +2 Evade + Safe Home Column
  // ---------------------------------------------------------------------------
  if (scenario === 5) {
    const shieldCastP = range01(frame, 16, 74);
    const pinCHopP = range01(frame, 104, 160);
    const shieldActive = frame >= 30 && frame < 368;
    const orbitalBlockP = range01(frame, 268, 372); // Vikram rocket hits & ricochets at f318!
    const orbitalDodgeP = range01(frame, 482, 586); // Elena rocket hits [8,3] at f532 -> Teal Ghost Crest pops & Pin B hops +2!
    const dodgeHopP = range01(frame, 532, 576);
    const homeRunP = range01(frame, 738, 826);

    const pinAPos = frame < 738 ? { row: 7, col: 0, lift: 0 } : sampleHopPath(PATH_RED_HOME_0_TO_4, homeRunP);
    const pinBPos = sampleHopPath(PATH_RED_46_TO_48, dodgeHopP);
    const pinCPos = sampleHopPath(PATH_RED_1_TO_3, pinCHopP);

    const pins: Array<AnimatedPin & { movable?: boolean }> = [
      { color: 'red', ...yardSlotCoord('red', 0) },
      { color: 'red', ...pinAPos, shielded: shieldActive, movable: frame >= 724 && frame < 738 },
      { color: 'red', ...pinBPos },
      { color: 'red', ...pinCPos, movable: frame >= 92 && frame < 104 },
      ...yardPins('green', 3),
      { color: 'green', row: 3, col: 8 },
      ...yardPins('yellow', 3),
      { color: 'yellow', row: 8, col: 12 },
      ...yardPins('blue', 3),
      { color: 'blue', row: 11, col: 6 },
    ];

    let activeTurnColor: PinColor = 'red';
    let diceVal = 2;
    let diceRolling = false;
    let canRoll = true;
    let rollPressed = false;
    let dicePrimaryLabel = 'ROLL DICE';
    let diceSubtext = 'Your Turn · Iron Shield Ready!';
    let seats = baseSeats();

    if (frame < 220) {
      const d = diceFaceDuringRoll(frame, 64, 92, 2);
      diceVal = d.value;
      diceRolling = d.rolling;
      rollPressed = frame >= 54 && frame < 68;
      canRoll = frame < 92;
      dicePrimaryLabel = frame < 92 ? 'ROLL DICE' : 'ROLLED 2';
      diceSubtext = frame < 92 ? 'Shielded [7,0] · Tap to Roll!' : 'Rolled 2 · Smashed [?] Crate!';
      seats = baseSeats({ red: { statusTag: frame < 92 ? 'YOUR TURN' : 'ROLLED 2', shielded: shieldActive } });
    } else if (frame < 450) {
      activeTurnColor = 'blue';
      diceVal = 2;
      canRoll = false;
      dicePrimaryLabel = 'WAIT TURN';
      diceSubtext = frame < 318 ? 'Vikram fires Orbital Strike at [7,0]!' : 'IRON SHIELD DEFLECTED ROCKET!';
      seats = baseSeats({
        red: { statusTag: 'SHIELDED', shielded: shieldActive },
        blue: { statusTag: 'STRIKE!' },
      });
    } else if (frame < 675) {
      activeTurnColor = 'green';
      diceVal = 3;
      canRoll = false;
      dicePrimaryLabel = 'WAIT TURN';
      diceSubtext = frame < 532 ? 'Elena fires Orbital Strike at [8,3]!' : 'SHADOW DODGE! Sidestepped +2 tiles!';
      seats = baseSeats({
        red: { statusTag: frame >= 532 ? 'EVADED +2!' : 'WAIT TURN' },
        green: { statusTag: 'STRIKE!' },
      });
    } else {
      activeTurnColor = 'red';
      const d = diceFaceDuringRoll(frame, 696, 724, 4);
      diceVal = d.value;
      diceRolling = d.rolling;
      rollPressed = frame >= 686 && frame < 700;
      canRoll = frame < 724;
      dicePrimaryLabel = frame < 724 ? 'ROLL DICE' : 'ROLLED 4';
      diceSubtext = frame < 724 ? 'Your Turn · Enter Safe Home Run!' : 'Safe inside Red Home Column!';
      seats = baseSeats({ red: { statusTag: frame < 724 ? 'YOUR TURN' : 'ROLLED 4' } });
    }

    return {
      topOverlay:
        frame < 450
          ? {
              pillBadge: 'DEFENSE SUIT · IRON SHIELD',
              pillGradient: 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)',
              headline: frame < 318 ? 'SHIELD AT HOME DOOR' : 'ROCKET BLOCKED!',
              highlightWords: ['SHIELD', 'BLOCKED!'],
              accentColor: '#38BDF8',
              subtitle: 'Zero damage · Shield deflects the Orbital Rocket',
            }
          : frame < 675
            ? {
                pillBadge: 'DEFENSE SUIT · SHADOW DODGE',
                pillGradient: 'linear-gradient(180deg, #0EA5E9 0%, #0369A1 100%)',
                headline: 'NINJA SIDESTEP +2!',
                highlightWords: ['+2!'],
                accentColor: '#FACC15',
                subtitle: 'Ghost Crest deflects strike & hops +2 forward',
              }
            : {
                pillBadge: 'UNTOUCHABLE HOME RUN',
                pillGradient: 'linear-gradient(180deg, #22C55E 0%, #15803D 100%)',
                headline: 'ROLLED 4 -> SAFE HOME',
                highlightWords: ['SAFE', 'HOME'],
                accentColor: '#FACC15',
                subtitle: 'Colored Home Column is 100% immune',
              },
      screen: (
        <ExactMatchArena
          modeLabel="Classic No Mercy"
          activeTurnColor={activeTurnColor}
          turnTimerProgress={0.7}
          seats={seats}
          pins={pins}
          crates={frame >= 158 ? [] : [[6, 4]]}
          heldPowerIds={frame < 24 ? ['iron_shield'] : frame >= 158 && frame < 532 ? ['dodge_evade'] : []}
          equippedFlourishPowerId={frame >= 158 && frame < 224 ? 'dodge_evade' : null}
          ironShieldCastFx={
            shieldCastP > 0 && shieldCastP < 1
              ? { actorColor: 'red', progress: shieldCastP }
              : undefined
          }
          orbitalStrikeFx={
            orbitalBlockP > 0 && orbitalBlockP < 1
              ? { actorColor: 'blue', target: [7, 0], progress: orbitalBlockP, blocked: true }
              : orbitalDodgeP > 0 && orbitalDodgeP < 1
                ? { actorColor: 'green', target: [8, 3], progress: orbitalDodgeP, dodged: true }
                : undefined
          }
          callout={
            frame >= 318 && frame < 432
              ? { row: 7, col: 0.5, text: 'BLOCKED! 🛡️', bg: '#38BDF8', textColor: '#0F172A' }
              : frame >= 534 && frame < 660
                ? { row: 8, col: 2.2, text: 'DODGED +2! 👻', bg: '#14B8A6', textColor: '#FFFFFF' }
                : undefined
          }
          diceValue={diceVal}
          diceRolling={diceRolling}
          canRoll={canRoll}
          rollPressed={rollPressed}
          dicePrimaryLabel={dicePrimaryLabel}
          diceSubtext={diceSubtext}
        />
      ),
      phoneZoom: (frame >= 306 && frame < 388) || (frame >= 522 && frame < 608) ? 1.06 : 1,
      phoneShake: frame >= 318 && frame < 336 ? 12 : 0,
    };
  }

  // ---------------------------------------------------------------------------
  // SCENARIO 6: Quantum Swap Steal + Plasma Landmine Trap Boom
  // ---------------------------------------------------------------------------
  if (scenario === 6) {
    const swapFxP = range01(frame, 100, 226); // twin beams -> vortex -> cross-flying orbs land around f184!
    const swapped = frame >= 184;
    const swapPopScale =
      frame >= 176 && frame < 184
        ? interpolate(frame, [176, 184], [1, 0.35], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
        : frame >= 184 && frame < 194
          ? interpolate(frame, [184, 194], [0.35, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
          : 1;
    const mineArmed = frame >= 372 && frame < 610;
    const blueStepP = range01(frame, 532, 608); // exact 3 steps: [6,2]->[6,3]->[6,4]->[6,5]!
    const blueBlown = frame >= 608;
    const mineBlastP = range01(frame, 608, 678);
    const blueRetreatP = range01(frame, 610, 668);
    const redSprintP = range01(frame, 756, 838);

    const redPos = !swapped
      ? { row: 6, col: 2, lift: 0, scale: swapPopScale }
      : frame < 756
        ? { row: 14, col: 7, lift: 0, scale: swapPopScale }
        : { ...sampleHopPath(PATH_RED_37_TO_43, redSprintP), scale: 1 };

    const bluePos = !swapped
      ? { row: 14, col: 7, lift: 0, scale: swapPopScale }
      : blueBlown
        ? retreatToYard([6, 5], 'blue', blueRetreatP)
        : { ...sampleHopPath(PATH_BLUE_1_TO_4, blueStepP), scale: swapPopScale };

    const pins: Array<AnimatedPin & { movable?: boolean }> = [
      ...yardPins('red', 3),
      { color: 'red', ...redPos, movable: frame >= 744 && frame < 756 },
      ...yardPins('green', 3),
      { color: 'green', row: 1, col: 8 },
      ...yardPins('yellow', 3),
      { color: 'yellow', row: 8, col: 13 },
      ...yardPins('blue', 3),
      { color: 'blue', ...bluePos },
    ];

    let activeTurnColor: PinColor = 'red';
    let diceVal = 3;
    let diceRolling = false;
    let canRoll = false;
    let rollPressed = false;
    let dicePrimaryLabel = 'QUANTUM SWAP';
    let diceSubtext = 'Steal Vikram’s 1st Place Spot!';
    let seats = baseSeats();

    if (frame < 270) {
      activeTurnColor = 'red';
      dicePrimaryLabel = swapped ? 'SWAPPED! 🔀' : 'QUANTUM SWAP';
      diceSubtext = swapped ? 'Red jumped +36 tiles! Blue sent back!' : 'Locking twin tractor beams on Blue!';
      seats = baseSeats({ red: { statusTag: 'YOUR TURN' } });
    } else if (frame < 470) {
      activeTurnColor = 'red';
      dicePrimaryLabel = mineArmed ? 'MINE ARMED!' : 'LANDMINE';
      diceSubtext = mineArmed ? 'Trap armed on [6,5] right ahead of Blue!' : 'Arming Plasma Landmine...';
      seats = baseSeats({ red: { statusTag: 'TRAP SET!' } });
    } else if (frame < 700) {
      activeTurnColor = 'blue';
      const d = diceFaceDuringRoll(frame, 492, 524, 3);
      diceVal = d.value;
      diceRolling = d.rolling;
      dicePrimaryLabel = frame < 524 ? 'WAIT TURN' : 'ROLLED 3';
      diceSubtext = blueBlown ? 'BOOM! Vikram stepped on your Landmine!' : 'Vikram rolled 3 -> walking into trap!';
      seats = baseSeats({
        red: { statusTag: 'WAIT TURN' },
        blue: { statusTag: blueBlown ? 'MINE KO!' : frame < 524 ? 'ROLLING...' : 'ROLLED 3' },
      });
    } else {
      activeTurnColor = 'red';
      const d = diceFaceDuringRoll(frame, 718, 744, 6);
      diceVal = d.value;
      diceRolling = d.rolling;
      rollPressed = frame >= 710 && frame < 722;
      canRoll = frame < 744;
      dicePrimaryLabel = frame < 744 ? 'ROLL DICE' : 'ROLLED 6';
      diceSubtext = frame < 744 ? 'Your Turn · Tap to Roll!' : 'Rolled 6 · Sprinting for the Crown!';
      seats = baseSeats({ red: { statusTag: frame < 744 ? 'YOUR TURN' : 'ROLLED 6' } });
    }

    return {
      topOverlay:
        frame < 270
          ? {
              pillBadge: 'CONTROL SUIT · QUANTUM SWAP',
              pillGradient: 'linear-gradient(180deg, #818CF8 0%, #4F46E5 100%)',
              headline: 'LAST TO 1ST IN 1 TAP!',
              highlightWords: ['1ST', 'TAP!'],
              accentColor: '#FACC15',
              subtitle: 'Swap with any exposed outer-track rival',
            }
          : frame < 700
            ? {
                pillBadge: 'ATTACK SUIT · PLASMA LANDMINE',
                pillGradient: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
                headline: blueBlown ? 'LANDMINE BOOM!' : 'WAIT FOR IT...',
                highlightWords: ['BOOM!', 'WAIT'],
                accentColor: '#FACC15',
                subtitle: blueBlown ? 'Vikram rolled 3 right into your mine!' : 'Armed 3 tiles ahead of rival pin',
              }
            : {
                pillBadge: 'UNSTOPPABLE LEAD',
                pillGradient: 'linear-gradient(180deg, #22C55E 0%, #15803D 100%)',
                headline: 'ROLLED 6 -> BREAKAWAY!',
                highlightWords: ['6', 'BREAKAWAY!'],
                accentColor: '#FACC15',
                subtitle: 'Swap + Trap = Total Arena Domination',
              },
      screen: (
        <ExactMatchArena
          modeLabel="Classic No Mercy"
          activeTurnColor={activeTurnColor}
          turnTimerProgress={0.74}
          seats={seats}
          pins={pins}
          landmine={mineArmed ? [6, 5] : undefined}
          heldPowerIds={frame < 104 ? ['pin_swap', 'landmine_trap'] : !mineArmed && !blueBlown ? ['landmine_trap'] : []}
          highlightedPowerId={frame >= 40 && frame < 104 ? 'pin_swap' : frame >= 300 && !mineArmed && !blueBlown ? 'landmine_trap' : undefined}
          targetingPrompt={
            frame >= 54 && frame < 104
              ? { powerName: 'Quantum Swap', text: 'Step 2/2: Tap exposed Blue pin' }
              : frame >= 316 && frame < 372
                ? { powerName: 'Landmine', text: 'Tap track square [6,5] to arm' }
                : null
          }
          quantumSwapFx={
            swapFxP > 0 && swapFxP < 1
              ? { actorColor: 'red', targetColor: 'blue', from: [6, 2], to: [14, 7], progress: swapFxP }
              : undefined
          }
          landmineDetonateFx={
            mineBlastP > 0 && mineBlastP < 1
              ? { coord: [6, 5], progress: mineBlastP }
              : undefined
          }
          callout={
            frame >= 186 && frame < 268
              ? { row: 13.5, col: 7, text: 'SWAPPED! 🔀', bg: '#7C3AED', textColor: '#FFFFFF' }
              : frame >= 612 && frame < 700
                ? { row: 6, col: 5, text: 'MINE KO! 💥', bg: '#E11D48', textColor: '#FFFFFF' }
                : undefined
          }
          diceValue={diceVal}
          diceRolling={diceRolling}
          canRoll={canRoll}
          rollPressed={rollPressed}
          dicePrimaryLabel={dicePrimaryLabel}
          diceSubtext={diceSubtext}
        />
      ),
      phoneZoom: frame >= 606 && frame < 686 ? 1.07 : 1,
      phoneShake: frame >= 608 && frame < 632 ? 16 : 0,
    };
  }

  // ---------------------------------------------------------------------------
  // SCENARIO 7: Battle Royale 4 Lives -> Cryo Freeze + Sky Lightning Double Elim -> Victory
  // ---------------------------------------------------------------------------
  if (scenario === 7) {
    if (frame < 138) {
      return {
        topOverlay: {
          pillBadge: 'BATTLE ROYALE · 4 LIVES',
          pillGradient: 'linear-gradient(180deg, #FB7185 0%, #BE123C 100%)',
          headline: 'LAST STANDING WINS',
          highlightWords: ['WINS'],
          accentColor: '#FACC15',
          subtitle: 'Lose all 4 hearts and you are ELIMINATED',
        },
        screen: (
          <ExactLobbyScreen
            arenaTab="no_mercy"
            selectedVariant="battle_royale"
            ctaPressed={frame >= 106}
          />
        ),
      };
    }

    if (frame < 240) {
      return {
        topOverlay: {
          pillBadge: 'ROYALE LOBBY · 4P',
          pillGradient: 'linear-gradient(180deg, #F59E0B 0%, #B45309 100%)',
          headline: '4 PLAYERS · 4 HEARTS',
          highlightWords: ['4', 'HEARTS'],
          accentColor: '#FACC15',
          subtitle: 'Room #BR91X4 · Launching Battle Royale',
        },
        screen: (
          <ExactWaitingRoomScreen
            modeTitle="Battle Royale"
            modeSubtitle="4 Lives · Last survivor takes the Crown"
            roomCode="BR91X4"
            filledCount={4}
            startPressed={frame >= 208}
            statusText="All 4 survivors locked in!"
          />
        ),
      };
    }

    const freezeFxP = range01(frame, 272, 392); // frost comets freeze rival houses around f322!
    const frozen = frame >= 322 && frame < 516;
    const lightningFxP = range01(frame, 446, 568); // storm clouds + forked golden bolts slam right at f492!
    const elimTriggered = frame >= 494;
    const elimBlastP = range01(frame, 494, 538);
    const redFinishP = range01(frame, 696, 768);
    const won = frame >= 768;

    const redPos = sampleHopPath(PATH_RED_FINISH_3, redFinishP);
    const elimOpacity = 1 - elimBlastP;
    const elimScale = 1 + Math.sin(elimBlastP * Math.PI) * 0.35 - elimBlastP * 0.65;
    const pins: Array<AnimatedPin & { movable?: boolean }> = [
      { color: 'red', ...redPos, movable: frame >= 682 && frame < 696 },
      ...(elimBlastP < 0.98
        ? [
            {
              color: 'green' as PinColor,
              row: 3 - elimBlastP * 0.6,
              col: 8,
              lift: Math.sin(elimBlastP * Math.PI) * 1.6,
              scale: Math.max(0.15, elimScale),
              opacity: elimOpacity,
              frozen,
            },
          ]
        : []),
      { color: 'yellow', row: 8, col: 11, frozen },
      ...(elimBlastP < 0.98
        ? [
            {
              color: 'blue' as PinColor,
              row: 11 - elimBlastP * 0.6,
              col: 6,
              lift: Math.sin(elimBlastP * Math.PI) * 1.6,
              scale: Math.max(0.15, elimScale),
              opacity: elimOpacity,
              frozen,
            },
          ]
        : []),
    ];

    const d = diceFaceDuringRoll(frame, 656, 682, 3);
    const seats = baseSeats({
      red: { statusTag: won ? 'WINNER 👑' : frame >= 682 ? 'ROLLED 3' : 'YOUR TURN', lives: 3 },
      green: { lives: elimTriggered ? 0 : 1, frozen, eliminated: elimTriggered },
      yellow: { lives: 2, frozen, statusTag: 'WAIT TURN' },
      blue: { lives: elimTriggered ? 0 : 1, frozen, eliminated: elimTriggered },
    });

    return {
      topOverlay:
        frame < 420
          ? {
              pillBadge: 'CRYO FREEZE · CONTROL',
              pillGradient: 'linear-gradient(180deg, #38BDF8 0%, #0284C7 100%)',
              headline: 'FREEZE EVERY RIVAL!',
              highlightWords: ['FREEZE'],
              accentColor: '#A5F3FC',
              subtitle: 'Frost comets lock every opponent house',
            }
          : frame < 635
            ? {
                pillBadge: 'SKY LIGHTNING · DOUBLE ELIM',
                pillGradient: 'linear-gradient(180deg, #FACC15 0%, #D97706 100%)',
                pillTextColor: '#111827',
                headline: '2 RIVALS ELIMINATED!',
                highlightWords: ['ELIMINATED!'],
                accentColor: '#FB7185',
                subtitle: 'Storm clouds drop twin bolts for 0 hearts!',
              }
            : {
                pillBadge: 'BATTLE ROYALE FINALE',
                pillGradient: 'linear-gradient(180deg, #22C55E 0%, #15803D 100%)',
                headline: won ? 'CROWN VICTORY!' : 'ROLLED 3 -> HOME!',
                highlightWords: ['CROWN', 'VICTORY!'],
                accentColor: '#FACC15',
                subtitle: 'Final pawn enters Center Crown triangle',
              },
      screen: (
        <ExactMatchArena
          modeLabel="Battle Royale"
          royaleAliveText={elimTriggered ? '2/4 Alive' : '4/4 Alive'}
          activeTurnColor="red"
          turnTimerProgress={0.82}
          seats={seats}
          pins={pins}
          heldPowerIds={frame < 276 ? ['freeze_all', 'lightning_strike'] : frame < 450 ? ['lightning_strike'] : []}
          highlightedPowerId={frame >= 252 && frame < 276 ? 'freeze_all' : frame >= 426 && frame < 450 ? 'lightning_strike' : undefined}
          cryoFreezeFx={
            freezeFxP > 0 && freezeFxP < 1
              ? { actorColor: 'red', progress: freezeFxP }
              : undefined
          }
          skyLightningFx={
            lightningFxP > 0 && lightningFxP < 1
              ? { actorColor: 'red', targets: [[3, 8], [11, 6]], progress: lightningFxP }
              : undefined
          }
          callout={
            frame >= 496 && frame < 626
              ? { row: 3.5, col: 8, text: 'ELIMINATED! ⚡', bg: '#FACC15', textColor: '#111827' }
              : undefined
          }
          flashBanner={
            won
              ? {
                  title: '👑 VICTORY!',
                  subtitle: 'Battle Royale Champion · +400 Coins',
                  accentBg: 'linear-gradient(180deg, #FACC15 0%, #D97706 100%)',
                  textColor: '#111827',
                }
              : null
          }
          diceValue={frame < 656 ? 6 : d.value}
          diceRolling={frame >= 656 && d.rolling}
          canRoll={frame >= 635 && frame < 682}
          rollPressed={frame >= 648 && frame < 660}
          dicePrimaryLabel={won ? 'VICTORY!' : frame < 635 ? 'CAST POWER' : frame < 682 ? 'ROLL DICE' : 'ROLLED 3'}
          diceSubtext={won ? 'You won Battle Royale!' : frame < 635 ? 'Chain Freeze + Sky Lightning!' : 'Rolled 3 -> Entering Crown!'}
        />
      ),
      phoneZoom: frame >= 488 && frame < 576 ? 1.06 : 1,
      phoneShake: frame >= 494 && frame < 518 ? 15 : 0,
    };
  }

  // ---------------------------------------------------------------------------
  // SCENARIO 8: 2v2 Team Up -> Finish Home -> Partner Assist Clutch Capture Win
  // ---------------------------------------------------------------------------
  if (frame < 168) {
    return {
      topOverlay: {
        pillBadge: '2v2 TEAM UP · PARTNER ASSIST',
        pillGradient: 'linear-gradient(180deg, #FACC15 0%, #D97706 100%)',
        pillTextColor: '#111827',
        headline: 'TEAM UP & DOMINATE',
        highlightWords: ['TEAM', 'DOMINATE'],
        accentColor: '#FACC15',
        subtitle: 'TEAM GOLD (Red + Yellow) vs TEAM BLUE',
      },
      screen: (
        <ExactWaitingRoomScreen
          modeTitle="2v2 Partner Assist"
          modeSubtitle="Finish your pawns -> roll for your ally!"
          roomCode="TM2V2K"
          filledCount={4}
          teamMode={true}
          startPressed={frame >= 136}
          statusText="Team Gold vs Team Blue · Ready!"
        />
      ),
    };
  }

  const redFinishP = range01(frame, 248, 344);
  const assistUnlocked = frame >= 344;
  const blueStepP = range01(frame, 558, 614);
  const yellowAssistHopP = range01(frame, 704, 796);
  const clutchKO = frame >= 794;
  const blueRetreatP = range01(frame, 794, 842);

  const redPos = sampleHopPath(PATH_RED_FINISH_3, redFinishP);
  const bluePos = clutchKO
    ? retreatToYard([14, 7], 'blue', blueRetreatP)
    : sampleHopPath(PATH_BLUE_35_TO_37, blueStepP);
  const yellowPos = sampleHopPath(PATH_YELLOW_33_TO_37, yellowAssistHopP);

  const pins: Array<AnimatedPin & { movable?: boolean }> = [
    { color: 'red', ...redPos, movable: frame >= 230 && frame < 248 },
    { color: 'yellow', ...yellowPos, movable: frame >= 686 && frame < 704 },
    { color: 'green', row: 2, col: 8 },
    { color: 'blue', ...bluePos },
  ];

  let activeTurnColor: PinColor = 'red';
  let diceVal = 3;
  let diceRolling = false;
  let canRoll = true;
  let rollPressed = false;
  let dicePrimaryLabel = 'ROLL DICE';
  let diceSubtext = 'Last Red Pawn -> Roll 3 to Finish!';
  let seats = baseSeats();

  if (frame < 505) {
    const d = diceFaceDuringRoll(frame, 200, 230, 3);
    diceVal = d.value;
    diceRolling = d.rolling;
    rollPressed = frame >= 190 && frame < 204;
    canRoll = frame < 230;
    dicePrimaryLabel = assistUnlocked ? 'ASSIST ACTIVE!' : frame < 230 ? 'ROLL DICE' : 'ROLLED 3';
    diceSubtext = assistUnlocked ? 'You now roll for Yellow Ally!' : 'Rolled 3 -> Red Finishes Home!';
    seats = baseSeats({
      red: { statusTag: assistUnlocked ? 'FINISHED 👑' : frame < 230 ? 'YOUR TURN' : 'ROLLED 3', teamLabel: 'GOLD' },
      yellow: { name: 'Aarav (Ally)', statusTag: assistUnlocked ? 'ASSISTED!' : 'WAIT TURN', teamLabel: 'GOLD' },
      green: { teamLabel: 'BLUE' },
      blue: { teamLabel: 'BLUE' },
    });
  } else if (frame < 635) {
    activeTurnColor = 'blue';
    const d = diceFaceDuringRoll(frame, 522, 550, 2);
    diceVal = d.value;
    diceRolling = d.rolling;
    canRoll = false;
    dicePrimaryLabel = frame < 550 ? 'WAIT TURN' : 'ROLLED 2';
    diceSubtext = 'Vikram stepped onto Blue doorstep [14,7]!';
    seats = baseSeats({
      red: { statusTag: 'FINISHED 👑', teamLabel: 'GOLD' },
      yellow: { name: 'Aarav (Ally)', statusTag: 'WAIT TURN', teamLabel: 'GOLD' },
      green: { teamLabel: 'BLUE' },
      blue: { statusTag: frame < 550 ? 'ROLLING...' : 'ROLLED 2', teamLabel: 'BLUE' },
    });
  } else {
    activeTurnColor = 'red';
    const d = diceFaceDuringRoll(frame, 658, 686, 4);
    diceVal = d.value;
    diceRolling = d.rolling;
    rollPressed = frame >= 648 && frame < 662;
    canRoll = frame < 686;
    dicePrimaryLabel = clutchKO ? 'TEAM GOLD WINS!' : frame < 686 ? 'ASSIST ROLL' : 'ROLLED 4';
    diceSubtext = clutchKO ? 'Yellow Ally captured Vikram at [14,7]!' : 'Rolling for Ally Aarav -> Capture Blue!';
    seats = baseSeats({
      red: { statusTag: 'ASSISTING 🤝', teamLabel: 'GOLD' },
      yellow: { name: 'Aarav (Ally)', statusTag: frame < 686 ? 'ALLY TURN' : 'ROLLED 4', teamLabel: 'GOLD' },
      green: { teamLabel: 'BLUE' },
      blue: { statusTag: clutchKO ? 'CAPTURED!' : 'WAIT TURN', teamLabel: 'BLUE' },
    });
  }

  const secsLeft = Math.max(4, 18 - Math.floor((frame - 168) / 50));

  return {
    topOverlay:
      frame < 505
        ? {
            pillBadge: '2v2 PARTNER ASSIST',
            pillGradient: 'linear-gradient(180deg, #FACC15 0%, #D97706 100%)',
            pillTextColor: '#111827',
            headline: assistUnlocked ? 'PARTNER ASSIST ON!' : 'FINISH YOUR PAWNS',
            highlightWords: ['ASSIST', 'PAWNS'],
            accentColor: '#FACC15',
            subtitle: 'Finished first? Now you control your ally!',
          }
        : {
            pillBadge: 'CLUTCH 2v2 COMEBACK',
            pillGradient: 'linear-gradient(180deg, #22C55E 0%, #15803D 100%)',
            headline: clutchKO ? 'CLUTCH ASSIST KO!' : 'ROLLED 4 FOR ALLY!',
            highlightWords: ['CLUTCH', 'KO!'],
            accentColor: '#FACC15',
            subtitle: 'Tag the Ludo partner you trust most',
          },
    screen: (
      <ExactMatchArena
        modeLabel="2v2 Team Up"
        chaseTimerText={`0:${String(secsLeft).padStart(2, '0')}`}
        activeTurnColor={activeTurnColor}
        turnTimerProgress={0.78}
        seats={seats}
        pins={pins}
        teamLinkOpacity={assistUnlocked ? 0.85 : 0.35}
        heldPowerIds={['nitro_boost']}
        shockwave={
          frame >= 792 && frame < 845
            ? { row: 14, col: 7, progress: range01(frame, 792, 845), color: '#FACC15' }
            : undefined
        }
        callout={
          clutchKO
            ? { row: 13.5, col: 7, text: 'ASSIST KO! 🤝', bg: '#FACC15', textColor: '#111827' }
            : undefined
        }
        flashBanner={
          frame >= 352 && frame < 485
            ? {
                title: '🤝 PARTNER ASSIST!',
                subtitle: 'Red finished! Now rolling for Yellow Ally!',
                accentBg: 'linear-gradient(180deg, #FACC15 0%, #D97706 100%)',
                textColor: '#111827',
              }
            : frame >= 816
              ? {
                  title: '👑 TEAM GOLD WINS!',
                  subtitle: '2v2 Partner Assist Clutch Victory',
                  accentBg: 'linear-gradient(180deg, #22C55E 0%, #15803D 100%)',
                  textColor: '#FFFFFF',
                }
              : null
        }
        diceValue={diceVal}
        diceRolling={diceRolling}
        canRoll={canRoll}
        rollPressed={rollPressed}
        dicePrimaryLabel={dicePrimaryLabel}
        diceSubtext={diceSubtext}
      />
    ),
    phoneZoom: frame >= 790 && frame < 852 ? 1.06 : 1,
    phoneShake: frame >= 794 && frame < 814 ? 14 : 0,
  };
}

export const ExactGameplayReel: React.FC<ExactGameplayReelProps> = ({
  scenario,
  ctaText,
  handleText,
  enableSfx,
  audioTrackPath,
  showSafeZones,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const meta =
    EXACT_GAMEPLAY_SCENARIOS.find((s) => s.scenario === scenario) || EXACT_GAMEPLAY_SCENARIOS[0];
  const sfxCues = getSfxCues(meta.scenario);
  const END_CARD_START = 852; // 14.2s -> 18.0s (3.8s tactile Google Play End Card)

  const state = frame < END_CARD_START ? buildScenarioFrame(meta.scenario, frame) : null;

  const phoneExitOpacity =
    frame >= END_CARD_START - 12
      ? interpolate(frame, [END_CARD_START - 12, END_CARD_START], [1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 1;

  const headlineSpring = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 200 },
  });

  return (
    <AbsoluteFill>
      <StudioBackdrop mode={meta.backdropMode} accentGlow={meta.accentGlow} />

      {/* Optional background music track */}
      {audioTrackPath.trim() && (
        <Audio src={staticFile(audioTrackPath.trim())} volume={0.28} />
      )}

      {/* Beat-synced authentic SFX */}
      {enableSfx &&
        sfxCues.map((cue, idx) => (
          <Sequence key={`${cue.file}-${idx}`} from={cue.from} durationInFrames={140}>
            <Audio src={staticFile(cue.file)} volume={cue.volume ?? 0.72} />
          </Sequence>
        ))}

      {/* Main Exact-Gameplay Mobile Stage (0.0s -> 14.2s) */}
      {state && (
        <AbsoluteFill
          style={{
            opacity: phoneExitOpacity,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'flex-start',
            paddingTop: 120,
            gap: 18,
          }}
        >
          <div style={{ width: '100%', transform: `scale(${interpolate(headlineSpring, [0, 1], [0.92, 1])})` }}>
            <KineticHeadline
              pillBadge={state.topOverlay.pillBadge}
              pillGradient={state.topOverlay.pillGradient}
              pillTextColor={state.topOverlay.pillTextColor}
              text={state.topOverlay.headline}
              highlightWords={state.topOverlay.highlightWords}
              accentColor={state.topOverlay.accentColor}
              subtitle={state.topOverlay.subtitle}
              size={54}
            />
          </div>

          <PhoneStage3D
            width={684}
            height={1196}
            tiltYDeg={0}
            zoom={state.phoneZoom ?? 1}
            shakeIntensity={state.phoneShake ?? 0}
            glowColor={meta.phoneGlow}
          >
            {state.screen}
          </PhoneStage3D>
        </AbsoluteFill>
      )}

      {/* Tactile Google Play Store End Card (14.2s -> 18.0s) — Google Play ONLY, NO web URL */}
      <Sequence from={END_CARD_START} durationInFrames={18 * 60 - END_CARD_START}>
        <PromoEndCard
          ctaText={ctaText}
          handleText={handleText}
          tagline={meta.endTagline}
        />
      </Sequence>

      <SafeZoneOverlay visible={showSafeZones} />
    </AbsoluteFill>
  );
};
