import {
  ALL_NO_MERCY_POWER_IDS,
  getNoMercyPowerDef,
  HUNTER_ATTACK_POOL,
  LEADER_DEFENSE_POOL,
} from '../data/noMercyCatalog';
import {
  NoMercyConfig,
  NoMercyFxEvent,
  NoMercyPowerId,
  NoMercyRoomState,
  NoMercyWall,
  PlayerColor,
  RoomSeat,
  TokenPositions,
} from '../types';
import {
  applyTokenMove,
  getGlobalTrackIndex,
  getMovableTokenIndices,
  isColorFinished,
  isSeatFinished,
  SAFE_TRACK_INDICES,
  START_TRACK_INDEX,
} from './ludoEngine';

const ALL_COLORS: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];
const MAX_HELD_POWERS = 3;
const MYSTERY_CRATE_TARGET_COUNT = 6;
const WALL_DEFAULT_TURNS = 4;
const BATTLE_ROYALE_STARTING_LIVES = 4;

function emptyNumberRecord(defaultVal = 0): Record<PlayerColor, number> {
  return {
    red: defaultVal,
    green: defaultVal,
    yellow: defaultVal,
    blue: defaultVal,
  };
}

function emptyBoolRecord(defaultVal = false): Record<PlayerColor, boolean> {
  return {
    red: defaultVal,
    green: defaultVal,
    yellow: defaultVal,
    blue: defaultVal,
  };
}

export function cloneNoMercyState(state: NoMercyRoomState): NoMercyRoomState {
  const held = state?.heldPowers || ({} as Partial<Record<PlayerColor, NoMercyPowerId[]>>);
  return {
    ...state,
    variant: state?.variant || 'classic_chaos',
    turnDirection: state?.turnDirection === -1 ? -1 : 1,
    mysteryTiles: Array.isArray(state?.mysteryTiles) ? [...state.mysteryTiles] : [],
    walls: Array.isArray(state?.walls) ? state.walls.map((w) => ({ ...w })) : [],
    heldPowers: {
      red: Array.isArray(held.red) ? [...held.red] : [],
      green: Array.isArray(held.green) ? [...held.green] : [],
      yellow: Array.isArray(held.yellow) ? [...held.yellow] : [],
      blue: Array.isArray(held.blue) ? [...held.blue] : [],
    },
    shields: { ...emptyNumberRecord(0), ...(state?.shields || {}) },
    dodges: { ...emptyNumberRecord(0), ...(state?.dodges || {}) },
    frozenTurns: { ...emptyNumberRecord(0), ...(state?.frozenTurns || {}) },
    scores: { ...emptyNumberRecord(0), ...(state?.scores || {}) },
    lives: { ...emptyNumberRecord(0), ...(state?.lives || {}) },
    eliminated: { ...emptyBoolRecord(false), ...(state?.eliminated || {}) },
    nitroBonus: { ...emptyNumberRecord(0), ...(state?.nitroBonus || {}) },
    lastFx: state?.lastFx
      ? {
          ...state.lastFx,
          trackIndices: Array.isArray(state.lastFx.trackIndices)
            ? [...state.lastFx.trackIndices]
            : [],
        }
      : undefined,
  };
}

function getAllValidMysteryTrackIndices(
  tokens: TokenPositions,
  walls: NoMercyWall[],
  existingBoxes: number[]
): number[] {
  const occupied = new Set<number>(existingBoxes);
  walls.forEach((w) => occupied.add(w.trackIdx));
  ALL_COLORS.forEach((c) => {
    (tokens[c] || []).forEach((pos) => {
      const g = getGlobalTrackIndex(c, pos);
      if (g !== null) occupied.add(g);
    });
  });

  const candidates: number[] = [];
  for (let idx = 0; idx < 52; idx++) {
    if (SAFE_TRACK_INDICES.has(idx)) continue;
    if (occupied.has(idx)) continue;
    candidates.push(idx);
  }
  return candidates;
}

export function replenishMysteryBoxes(
  tokens: TokenPositions,
  walls: NoMercyWall[],
  currentBoxes: number[],
  targetCount = MYSTERY_CRATE_TARGET_COUNT
): number[] {
  const next = [...currentBoxes].slice(0, targetCount);
  if (next.length >= targetCount) return next;
  const pool = getAllValidMysteryTrackIndices(tokens, walls, next);
  while (next.length < targetCount && pool.length > 0) {
    const pickIdx = Math.floor(Math.random() * pool.length);
    const chosen = pool.splice(pickIdx, 1)[0];
    next.push(chosen);
  }
  return next;
}

export function getPowerPoolForSeat(
  config: NoMercyConfig,
  state: NoMercyRoomState,
  color: PlayerColor
): NoMercyPowerId[] {
  if (state.variant === 'chase_leader' && state.leaderPhaseActive && state.leaderColor) {
    if (color === state.leaderColor) {
      return LEADER_DEFENSE_POOL;
    }
    return HUNTER_ATTACK_POOL;
  }
  if (
    (state.variant === 'custom_draft' || state.variant === 'classic_chaos') &&
    config.enabledPowers.length > 0
  ) {
    return config.enabledPowers;
  }
  return ALL_NO_MERCY_POWER_IDS;
}

export function pickRandomPowerForSeat(
  config: NoMercyConfig,
  state: NoMercyRoomState,
  color: PlayerColor
): NoMercyPowerId {
  const pool = getPowerPoolForSeat(config, state, color);
  const held = new Set(state.heldPowers[color] || []);
  const unheld = pool.filter((id) => !held.has(id));
  const source = unheld.length > 0 ? unheld : pool;
  return source[Math.floor(Math.random() * source.length)];
}

export function createInitialNoMercyState(
  config: NoMercyConfig,
  seats: RoomSeat[],
  tokens: TokenPositions,
  nowMs = Date.now()
): NoMercyRoomState {
  const base: NoMercyRoomState = {
    variant: config.variant,
    turnDirection: 1,
    mysteryTiles: [],
    walls: [],
    heldPowers: { red: [], green: [], yellow: [], blue: [] },
    shields: emptyNumberRecord(0),
    dodges: emptyNumberRecord(0),
    frozenTurns: emptyNumberRecord(0),
    scores: emptyNumberRecord(0),
    lives: emptyNumberRecord(config.variant === 'battle_royale' ? BATTLE_ROYALE_STARTING_LIVES : 0),
    eliminated: emptyBoolRecord(false),
    nitroBonus: emptyNumberRecord(0),
    startedAtMs: nowMs,
    chaseDurationMs: Math.max(180_000, Math.min(300_000, config.chaseDurationMs || 240_000)),
    leaderPhaseActive: false,
    leaderColor: '',
  };

  base.mysteryTiles = replenishMysteryBoxes(tokens, [], []);

  // Give each seated player a starting power pack so action starts Turn 1!
  const allowedPool =
    config.variant === 'custom_draft' && config.enabledPowers.length > 0
      ? config.enabledPowers
      : ALL_NO_MERCY_POWER_IDS;

  seats.forEach((seat, idx) => {
    const c = seat.color;
    if (config.variant === 'battle_royale') {
      base.shields[c] = 1;
      const starter: NoMercyPowerId = idx % 2 === 0 ? 'cluster_grenade' : 'instant_kill';
      base.heldPowers[c] = [starter, 'dodge_evade'];
    } else if (config.variant === 'chase_leader') {
      base.heldPowers[c] = ['nitro_boost', 'knockback_5'];
    } else if (config.variant === 'custom_draft') {
      const p1 = allowedPool[idx % allowedPool.length];
      const p2 = allowedPool[(idx + 1) % allowedPool.length];
      base.heldPowers[c] = p1 === p2 ? [p1] : [p1, p2];
    } else {
      // Classic No Mercy: balanced randomized starter (1 Offense/Utility + 1 Defense) so every seat starts fair!
      const offensePool = allowedPool.filter((id) => {
        const cat = getNoMercyPowerDef(id).category;
        return cat === 'attack' || cat === 'utility' || cat === 'control';
      });
      const defensePool = allowedPool.filter((id) => getNoMercyPowerDef(id).category === 'defense');
      const p1 =
        offensePool.length > 0
          ? offensePool[Math.floor(Math.random() * offensePool.length)]
          : allowedPool[idx % allowedPool.length];
      const p2 =
        defensePool.length > 0
          ? defensePool[Math.floor(Math.random() * defensePool.length)]
          : allowedPool[(idx + 1) % allowedPool.length];
      base.heldPowers[c] = p1 === p2 ? [p1] : [p1, p2];
    }

    // Optional pre-match rewarded ad bonus power-up (fills Slot 3/3 cleanly)
    if (
      seat.bonusPowerId &&
      ALL_NO_MERCY_POWER_IDS.includes(seat.bonusPowerId) &&
      base.heldPowers[c].length < MAX_HELD_POWERS
    ) {
      let granted: NoMercyPowerId = seat.bonusPowerId;
      if (base.heldPowers[c].includes(granted)) {
        const distinctPool = allowedPool.filter((id) => !base.heldPowers[c].includes(id));
        if (distinctPool.length > 0) {
          granted = distinctPool[Math.floor(Math.random() * distinctPool.length)];
        }
      }
      base.heldPowers[c] = [...base.heldPowers[c], granted].slice(0, MAX_HELD_POWERS);
    }
  });

  return base;
}

export function isNoMercySeatActive(
  seat: RoomSeat,
  tokens: TokenPositions,
  noMercyState?: NoMercyRoomState
): boolean {
  if (seat.forfeited) return false;
  if (noMercyState?.eliminated?.[seat.color]) return false;
  if (isSeatFinished(seat, tokens)) return false;
  return true;
}

export function findNextNoMercyTurnIndex(
  seats: RoomSeat[],
  tokens: TokenPositions,
  noMercyState: NoMercyRoomState | undefined,
  fromIndex: number
): number {
  if (seats.length === 0) return 0;
  const dir = noMercyState?.turnDirection === -1 ? -1 : 1;
  for (let offset = 1; offset <= seats.length; offset++) {
    const candidate = (fromIndex + dir * offset + seats.length * 4) % seats.length;
    if (isNoMercySeatActive(seats[candidate], tokens, noMercyState)) {
      return candidate;
    }
  }
  return (fromIndex + dir + seats.length) % seats.length;
}

export function isStepBlockedByOpponentWall(
  color: PlayerColor,
  fromStep: number,
  diceValue: number,
  walls: NoMercyWall[]
): boolean {
  if (!walls || walls.length === 0) return false;
  const enemyWalls = new Set(
    walls.filter((w) => w.ownerColor !== color && w.turnsRemaining > 0).map((w) => w.trackIdx)
  );
  if (enemyWalls.size === 0) return false;

  if (fromStep === -1) {
    return enemyWalls.has(START_TRACK_INDEX[color]);
  }
  const targetStep = fromStep + diceValue;
  for (let step = fromStep + 1; step <= Math.min(targetStep, 50); step++) {
    const g = getGlobalTrackIndex(color, step);
    if (g !== null && enemyWalls.has(g)) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true ONLY if the pin is on the outer 52-tile track AND NOT standing on any of the
 * 8 Safe Zones (4 colored start squares + 4 star safe tiles). Pins in Yard (-1), Safe Zones,
 * Home Column (51..55), or Home Finish (56) are strictly protected.
 */
export function isPinExposedOnOuterTrack(color: PlayerColor, step: number): boolean {
  const gIdx = getGlobalTrackIndex(color, step);
  return gIdx !== null && !SAFE_TRACK_INDICES.has(gIdx);
}

export function getNoMercyMovableTokenIndices(
  tokens: TokenPositions,
  color: PlayerColor,
  diceValue: number,
  walls: NoMercyWall[] = [],
  rawDiceValue?: number
): number[] {
  const positions = tokens[color] || [-1, -1, -1, -1];
  const effectiveRawDice = rawDiceValue ?? diceValue;
  const movable: number[] = [];

  for (let i = 0; i < 4; i++) {
    const step = positions[i];
    if (step === -1) {
      if (effectiveRawDice === 6 && !isStepBlockedByOpponentWall(color, step, diceValue, walls)) {
        movable.push(i);
      }
    } else if (
      step < 56 &&
      step + diceValue <= 56 &&
      !isStepBlockedByOpponentWall(color, step, diceValue, walls)
    ) {
      movable.push(i);
    }
  }
  return movable;
}

export function decrementWallsOnTurnEnd(state: NoMercyRoomState): void {
  state.walls = state.walls
    .map((w) => ({ ...w, turnsRemaining: w.turnsRemaining - 1 }))
    .filter((w) => w.turnsRemaining > 0);
}

export function getGlobalStepFromTrack(color: PlayerColor, targetGlobalIdx: number): number {
  const start = START_TRACK_INDEX[color];
  return (targetGlobalIdx - start + 52) % 52;
}

export function getBattleRoyaleSurvivors(
  seats: RoomSeat[],
  state: NoMercyRoomState
): RoomSeat[] {
  return seats.filter((s) => !s.forfeited && !state.eliminated[s.color]);
}

export function maybeTriggerChaseLeaderPhase(
  seats: RoomSeat[],
  tokens: TokenPositions,
  state: NoMercyRoomState,
  nowMs = Date.now()
): { triggered: boolean; leaderSeat?: RoomSeat } {
  if (state.variant !== 'chase_leader' || state.leaderPhaseActive) {
    return { triggered: false };
  }
  if (nowMs < state.startedAtMs + state.chaseDurationMs) {
    return { triggered: false };
  }

  const activeSeats = seats.filter((s) => isNoMercySeatActive(s, tokens, state));
  if (activeSeats.length === 0) return { triggered: false };

  let bestSeat = activeSeats[0];
  let bestScore = state.scores[bestSeat.color] ?? 0;
  for (let i = 1; i < activeSeats.length; i++) {
    const sc = state.scores[activeSeats[i].color] ?? 0;
    if (sc > bestScore) {
      bestScore = sc;
      bestSeat = activeSeats[i];
    }
  }

  state.leaderPhaseActive = true;
  state.leaderColor = bestSeat.color;
  // Leader switches to strict Defense loadout (only defense & 1 shield boost), challengers switch to Attack-only!
  seats.forEach((s) => {
    const c = s.color;
    if (c === bestSeat.color) {
      state.shields[c] = Math.max(1, state.shields[c] || 0);
      state.heldPowers[c] = ['iron_shield', 'dodge_evade', 'blocker_wall'];
    } else {
      state.heldPowers[c] = ['instant_kill', 'cluster_grenade', 'knockback_5'];
    }
  });

  state.lastFx = {
    id: nowMs,
    powerId: 'leader_crown',
    actorColor: bestSeat.color,
    targetColor: bestSeat.color,
    trackIndices: [],
    outcomeTag: `${bestSeat.name} CROWNED!`,
  };

  return { triggered: true, leaderSeat: bestSeat };
}

export interface NoMercyMoveResolution {
  nextTokens: TokenPositions;
  nextNoMercy: NoMercyRoomState;
  captured: boolean;
  blockedByDefense?: 'dodge' | 'shield';
  reachedHome: boolean;
  earnedBonusTurn: boolean;
  pickedMysteryPower?: NoMercyPowerId;
  knockedOutColors: PlayerColor[];
  survivorWinner?: RoomSeat;
  message: string;
}

export function resolveNoMercyTokenMove(params: {
  tokens: TokenPositions;
  seats: RoomSeat[];
  config: NoMercyConfig;
  noMercyState: NoMercyRoomState;
  actorColor: PlayerColor;
  actorName: string;
  tokenIndex: number;
  effectiveSteps: number;
  diceRolled: number;
  nowMs?: number;
}): NoMercyMoveResolution {
  const {
    tokens,
    seats,
    config,
    noMercyState,
    actorColor,
    actorName,
    tokenIndex,
    effectiveSteps,
    diceRolled,
    nowMs = Date.now(),
  } = params;

  const nextNoMercy = cloneNoMercyState(noMercyState);
  nextNoMercy.nitroBonus[actorColor] = 0;

  const activeColors = seats.map((s) => s.color);
  const baseMove = applyTokenMove(
    tokens,
    actorColor,
    tokenIndex,
    effectiveSteps,
    actorName,
    activeColors
  );
  const nextTokens = baseMove.nextTokens;
  let capturedCountTotal = 0;
  let blockedByDefense: 'dodge' | 'shield' | undefined;
  const knockedOutColors: PlayerColor[] = [];
  let pickedMysteryPower: NoMercyPowerId | undefined;
  let extraMessage = '';

  const movedPos = nextTokens[actorColor][tokenIndex];
  const landedGlobal = getGlobalTrackIndex(actorColor, movedPos);

  // Check if capture happened against players holding Dodge or Iron Shield
  if (baseMove.capturedColors.length > 0) {
    const uniqueTargets = Array.from(new Set(baseMove.capturedColors));
    for (const targetColor of uniqueTargets) {
      const targetHitCount = baseMove.capturedColors.filter((c) => c === targetColor).length;
      if ((nextNoMercy.dodges[targetColor] || 0) > 0) {
        nextNoMercy.dodges[targetColor] -= 1;
        for (let t = 0; t < 4; t++) {
          if (tokens[targetColor][t] !== nextTokens[targetColor][t]) {
            nextTokens[targetColor][t] = tokens[targetColor][t];
          }
        }
        blockedByDefense = 'dodge';
        nextNoMercy.lastFx = {
          id: nowMs,
          powerId: 'defense_block',
          actorColor: targetColor,
          targetColor,
          trackIndices: landedGlobal !== null ? [landedGlobal] : [],
          outcomeTag: 'DODGED!',
        };
        extraMessage += ` ${targetColor.toUpperCase()} Shadow-Dodged the capture!`;
      } else if ((nextNoMercy.shields[targetColor] || 0) > 0) {
        nextNoMercy.shields[targetColor] -= 1;
        for (let t = 0; t < 4; t++) {
          if (tokens[targetColor][t] !== nextTokens[targetColor][t]) {
            nextTokens[targetColor][t] = tokens[targetColor][t];
          }
        }
        blockedByDefense = 'shield';
        nextNoMercy.lastFx = {
          id: nowMs,
          powerId: 'defense_block',
          actorColor: targetColor,
          targetColor,
          trackIndices: landedGlobal !== null ? [landedGlobal] : [],
          outcomeTag: 'SHIELDED!',
        };
        extraMessage += ` ${targetColor.toUpperCase()}'s Iron Shield blocked the hit!`;
      } else {
        // Capture succeeded!
        capturedCountTotal += targetHitCount;
        nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + 15 * targetHitCount;
        if (nextNoMercy.variant === 'battle_royale') {
          nextNoMercy.lives[targetColor] = Math.max(
            0,
            (nextNoMercy.lives[targetColor] || 0) - targetHitCount
          );
          if (nextNoMercy.lives[targetColor] <= 0) {
            nextNoMercy.eliminated[targetColor] = true;
            nextTokens[targetColor] = [-1, -1, -1, -1];
            knockedOutColors.push(targetColor);
            extraMessage += ` ${targetColor.toUpperCase()} ELIMINATED!`;
          }
        }
        if (
          nextNoMercy.variant === 'chase_leader' &&
          nextNoMercy.leaderPhaseActive &&
          targetColor === nextNoMercy.leaderColor
        ) {
          nextNoMercy.scores[actorColor] += 25;
          extraMessage += ` LEADER HIT! +25 Hunter Bonus!`;
        }
      }
    }
  }

  const captured = capturedCountTotal > 0;

  // Score for movement & Home Finish
  nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + effectiveSteps;
  if (baseMove.reachedHome) {
    nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + 40;
  }

  // Mystery Box pickup on landed track square
  if (landedGlobal !== null) {
    const boxIdx = nextNoMercy.mysteryTiles.indexOf(landedGlobal);
    if (boxIdx !== -1) {
      nextNoMercy.mysteryTiles.splice(boxIdx, 1);
      nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + 6;
      const granted = pickRandomPowerForSeat(config, nextNoMercy, actorColor);
      const currentHeld = nextNoMercy.heldPowers[actorColor] || [];
      if (currentHeld.length < MAX_HELD_POWERS) {
        currentHeld.push(granted);
      } else {
        // Replace oldest power so crate pickups always feel rewarding
        currentHeld.shift();
        currentHeld.push(granted);
      }
      nextNoMercy.heldPowers[actorColor] = currentHeld;
      pickedMysteryPower = granted;
      nextNoMercy.lastFx = {
        id: nowMs + 1,
        powerId: 'mystery_pickup',
        actorColor,
        trackIndices: [landedGlobal],
        outcomeTag: `+${getNoMercyPowerDef(granted).shortName.toUpperCase()}`,
      };
      nextNoMercy.mysteryTiles = replenishMysteryBoxes(
        nextTokens,
        nextNoMercy.walls,
        nextNoMercy.mysteryTiles
      );
      extraMessage += ` Looted ? Box: ${getNoMercyPowerDef(granted).name}!`;
    }
  }

  // Check Battle Royale survivor winner
  let survivorWinner: RoomSeat | undefined;
  if (nextNoMercy.variant === 'battle_royale') {
    const alive = getBattleRoyaleSurvivors(seats, nextNoMercy);
    if (alive.length === 1) {
      survivorWinner = alive[0];
    }
  }

  const actorWonNow = isColorFinished(nextTokens, actorColor);
  const bonusRollReason =
    !actorWonNow && (diceRolled === 6 || captured || baseMove.reachedHome);
  const moveLabel =
    effectiveSteps > diceRolled
      ? `${actorName} surged ${diceRolled}+${effectiveSteps - diceRolled} steps!`
      : `${actorName} moved with ${diceRolled}.`;

  return {
    nextTokens,
    nextNoMercy,
    captured,
    blockedByDefense,
    reachedHome: baseMove.reachedHome,
    earnedBonusTurn: bonusRollReason,
    pickedMysteryPower,
    knockedOutColors,
    survivorWinner,
    message: `${moveLabel}${extraMessage}`.trim(),
  };
}

export interface ActivatePowerParams {
  tokens: TokenPositions;
  seats: RoomSeat[];
  config: NoMercyConfig;
  noMercyState: NoMercyRoomState;
  actorColor: PlayerColor;
  actorName: string;
  powerId: NoMercyPowerId;
  targetColor?: PlayerColor;
  targetTokenIdx?: number;
  ownTokenIdx?: number;
  targetTrackIdx?: number;
  nowMs?: number;
}

export interface ActivatePowerResult {
  applied: boolean;
  nextTokens: TokenPositions;
  nextNoMercy: NoMercyRoomState;
  fxEvent?: NoMercyFxEvent;
  survivorWinner?: RoomSeat;
  message: string;
}

function tryAbsorbPowerHit(
  state: NoMercyRoomState,
  targetColor: PlayerColor
): 'dodge' | 'shield' | null {
  if ((state.dodges[targetColor] || 0) > 0) {
    state.dodges[targetColor] -= 1;
    return 'dodge';
  }
  if ((state.shields[targetColor] || 0) > 0) {
    state.shields[targetColor] -= 1;
    return 'shield';
  }
  return null;
}

function applyPinStrikeToYard(
  nextTokens: TokenPositions,
  nextNoMercy: NoMercyRoomState,
  actorColor: PlayerColor,
  targetColor: PlayerColor,
  tokenIdx: number
): { hit: boolean; blockedBy?: 'dodge' | 'shield'; eliminated: boolean } {
  // Unconditional Safe Zone & Home Column immunity guard — no power or strike may ever KO a protected pin!
  const targetStep = nextTokens[targetColor]?.[tokenIdx];
  if (targetStep === undefined || !isPinExposedOnOuterTrack(targetColor, targetStep)) {
    return { hit: false, eliminated: false };
  }
  const blocked = tryAbsorbPowerHit(nextNoMercy, targetColor);
  if (blocked) {
    return { hit: false, blockedBy: blocked, eliminated: false };
  }
  nextTokens[targetColor][tokenIdx] = -1;
  nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + 15;
  if (
    nextNoMercy.variant === 'chase_leader' &&
    nextNoMercy.leaderPhaseActive &&
    targetColor === nextNoMercy.leaderColor
  ) {
    nextNoMercy.scores[actorColor] += 20;
  }

  let eliminated = false;
  if (nextNoMercy.variant === 'battle_royale') {
    nextNoMercy.lives[targetColor] = Math.max(0, (nextNoMercy.lives[targetColor] || 0) - 1);
    if (nextNoMercy.lives[targetColor] <= 0) {
      nextNoMercy.eliminated[targetColor] = true;
      nextTokens[targetColor] = [-1, -1, -1, -1];
      eliminated = true;
    }
  }
  return { hit: true, eliminated };
}

export function activateNoMercyPower(params: ActivatePowerParams): ActivatePowerResult {
  const {
    tokens,
    seats,
    noMercyState,
    actorColor,
    actorName,
    powerId,
    targetColor,
    targetTokenIdx,
    ownTokenIdx,
    targetTrackIdx,
    nowMs = Date.now(),
  } = params;

  const held = [...(noMercyState.heldPowers[actorColor] || [])];
  const slotIdx = held.indexOf(powerId);
  if (slotIdx === -1) {
    return {
      applied: false,
      nextTokens: tokens,
      nextNoMercy: noMercyState,
      message: 'Power not available.',
    };
  }

  const nextTokens: TokenPositions = {
    red: [...tokens.red],
    green: [...tokens.green],
    yellow: [...tokens.yellow],
    blue: [...tokens.blue],
  };
  const nextNoMercy = cloneNoMercyState(noMercyState);
  nextNoMercy.heldPowers[actorColor].splice(slotIdx, 1);

  let fxEvent: NoMercyFxEvent | undefined;
  let message = `${actorName} activated ${getNoMercyPowerDef(powerId).name}!`;

  if (powerId === 'instant_kill') {
    if (!targetColor || targetTokenIdx === undefined) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Pick an enemy pin!' };
    }
    const pos = nextTokens[targetColor][targetTokenIdx];
    const gIdx = getGlobalTrackIndex(targetColor, pos);
    if (gIdx === null) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Target must be on outer track!' };
    }
    if (SAFE_TRACK_INDICES.has(gIdx)) {
      return {
        applied: false,
        nextTokens: tokens,
        nextNoMercy: noMercyState,
        message: 'Safe Zone pins are immune to Orbital Strike!',
      };
    }
    const res = applyPinStrikeToYard(nextTokens, nextNoMercy, actorColor, targetColor, targetTokenIdx);
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      targetColor,
      targetTokenIdx,
      trackIndices: [gIdx],
      outcomeTag: res.blockedBy === 'dodge' ? 'DODGED!' : res.blockedBy === 'shield' ? 'SHIELDED!' : 'VAPORIZED!',
    };
    message = res.blockedBy
      ? `${actorName} fired Orbital Strike, but ${targetColor.toUpperCase()} ${res.blockedBy === 'dodge' ? 'dodged' : 'shielded'} it!`
      : `${actorName} vaporized ${targetColor.toUpperCase()}'s pin!${res.eliminated ? ` ${targetColor.toUpperCase()} KNOCKED OUT!` : ''}`;
  } else if (powerId === 'cluster_grenade') {
    if (targetTrackIdx === undefined || targetTrackIdx < 0 || targetTrackIdx >= 52) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Pick a track tile!' };
    }
    const blastSet = new Set<number>();
    for (let d = -2; d <= 2; d++) {
      blastSet.add((targetTrackIdx + d + 52) % 52);
    }
    const blastTiles = Array.from(blastSet);
    let hits = 0;
    let blockedCount = 0;
    ALL_COLORS.forEach((c) => {
      if (c === actorColor) return;
      (nextTokens[c] || []).forEach((pos, tIdx) => {
        const g = getGlobalTrackIndex(c, pos);
        if (g !== null && blastSet.has(g) && !SAFE_TRACK_INDICES.has(g)) {
          const res = applyPinStrikeToYard(nextTokens, nextNoMercy, actorColor, c, tIdx);
          if (res.hit) hits += 1;
          else blockedCount += 1;
        }
      });
    });
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      trackIndices: [targetTrackIdx, ...blastTiles.filter((t) => t !== targetTrackIdx)],
      outcomeTag: hits > 0 ? `BOOM x${hits}` : blockedCount > 0 ? 'BLOCKED!' : 'BLAST!',
    };
    message =
      hits > 0
        ? `${actorName} blasted ${hits} enemy pin${hits > 1 ? 's' : ''} with Cluster Grenade!`
        : blockedCount > 0
          ? `${actorName}'s Grenade was absorbed by enemy defenses!`
          : `${actorName} detonated a Cluster Grenade!`;
  } else if (powerId === 'knockback_5') {
    if (!targetColor || targetTokenIdx === undefined) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Pick an enemy pin!' };
    }
    const pos = nextTokens[targetColor][targetTokenIdx];
    const gIdx = getGlobalTrackIndex(targetColor, pos);
    if (gIdx === null) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Target must be on outer track!' };
    }
    if (SAFE_TRACK_INDICES.has(gIdx)) {
      return {
        applied: false,
        nextTokens: tokens,
        nextNoMercy: noMercyState,
        message: 'Safe Zone pins are immune to Shockwave -5!',
      };
    }
    const blocked = tryAbsorbPowerHit(nextNoMercy, targetColor);
    if (blocked) {
      fxEvent = {
        id: nowMs,
        powerId,
        actorColor,
        targetColor,
        targetTokenIdx,
        trackIndices: [gIdx],
        outcomeTag: blocked === 'dodge' ? 'DODGED!' : 'SHIELDED!',
      };
      message = `${targetColor.toUpperCase()} ${blocked === 'dodge' ? 'dodged' : 'shielded'} ${actorName}'s Shockwave -5!`;
    } else {
      const pushedPos = Math.max(0, pos - 5);
      nextTokens[targetColor][targetTokenIdx] = pushedPos;
      const newG = getGlobalTrackIndex(targetColor, pushedPos);
      nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + 8;
      fxEvent = {
        id: nowMs,
        powerId,
        actorColor,
        targetColor,
        targetTokenIdx,
        trackIndices: newG !== null ? [gIdx, newG] : [gIdx],
        outcomeTag: '-5 STEPS!',
      };
      message = `${actorName} shoved ${targetColor.toUpperCase()}'s pin back 5 steps!`;
    }
  } else if (powerId === 'lightning_strike') {
    const enemyTrackSpots: Array<{ color: PlayerColor; tokenIdx: number; gIdx: number }> = [];
    ALL_COLORS.forEach((c) => {
      if (c === actorColor) return;
      (nextTokens[c] || []).forEach((pos, idx) => {
        const g = getGlobalTrackIndex(c, pos);
        if (g !== null && !SAFE_TRACK_INDICES.has(g)) {
          enemyTrackSpots.push({ color: c, tokenIdx: idx, gIdx: g });
        }
      });
    });

    const chosenTiles: number[] = [];
    // Bias 1 strike near exposed pins if present for excitement, plus 1 pure random tile!
    if (enemyTrackSpots.length > 0 && Math.random() < 0.72) {
      const pick = enemyTrackSpots[Math.floor(Math.random() * enemyTrackSpots.length)];
      chosenTiles.push(pick.gIdx);
    }
    while (chosenTiles.length < 2) {
      const r = Math.floor(Math.random() * 52);
      if (!SAFE_TRACK_INDICES.has(r) && !chosenTiles.includes(r)) {
        chosenTiles.push(r);
      }
    }

    let zapped = 0;
    chosenTiles.forEach((strikeG) => {
      ALL_COLORS.forEach((c) => {
        if (c === actorColor) return;
        (nextTokens[c] || []).forEach((pos, idx) => {
          const g = getGlobalTrackIndex(c, pos);
          if (g === strikeG) {
            const res = applyPinStrikeToYard(nextTokens, nextNoMercy, actorColor, c, idx);
            if (res.hit) zapped += 1;
          }
        });
      });
    });

    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      trackIndices: chosenTiles,
      outcomeTag: zapped > 0 ? `ZAPPED x${zapped}!` : 'STRIKE!',
    };
    message =
      zapped > 0
        ? `${actorName}'s Sky Lightning zapped ${zapped} enemy pin${zapped > 1 ? 's' : ''}!`
        : `${actorName} called Sky Lightning onto the board!`;
  } else if (powerId === 'iron_shield') {
    nextNoMercy.shields[actorColor] = Math.min(3, (nextNoMercy.shields[actorColor] || 0) + 1);
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      targetColor: actorColor,
      trackIndices: [],
      outcomeTag: 'SHIELD +1',
    };
    message = `${actorName} raised an Iron Shield!`;
  } else if (powerId === 'dodge_evade') {
    nextNoMercy.dodges[actorColor] = Math.min(3, (nextNoMercy.dodges[actorColor] || 0) + 1);
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      targetColor: actorColor,
      trackIndices: [],
      outcomeTag: 'DODGE +1',
    };
    message = `${actorName} activated Shadow Dodge!`;
  } else if (powerId === 'cleanse_purge') {
    nextNoMercy.frozenTurns[actorColor] = 0;
    nextNoMercy.shields[actorColor] = Math.min(3, (nextNoMercy.shields[actorColor] || 0) + 1);
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      targetColor: actorColor,
      trackIndices: [],
      outcomeTag: 'CLEANSED +1',
    };
    message = `${actorName} purged ice & gained an Iron Shield!`;
  } else if (powerId === 'blocker_wall') {
    if (targetTrackIdx === undefined || targetTrackIdx < 0 || targetTrackIdx >= 52 || SAFE_TRACK_INDICES.has(targetTrackIdx)) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Choose a non-safe track square!' };
    }
    const existingIdx = nextNoMercy.walls.findIndex((w) => w.trackIdx === targetTrackIdx);
    const newWall: NoMercyWall = {
      id: `wall_${targetTrackIdx}_${nowMs}`,
      trackIdx: targetTrackIdx,
      ownerColor: actorColor,
      turnsRemaining: WALL_DEFAULT_TURNS,
    };
    if (existingIdx !== -1) {
      nextNoMercy.walls[existingIdx] = newWall;
    } else {
      if (nextNoMercy.walls.length >= 6) {
        nextNoMercy.walls.shift();
      }
      nextNoMercy.walls.push(newWall);
    }
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      trackIndices: [targetTrackIdx],
      outcomeTag: 'BARRICADE!',
    };
    message = `${actorName} built a Barricade Wall (4 turns)!`;
  } else if (powerId === 'freeze_all') {
    let frozenCount = 0;
    let resistedCount = 0;
    seats.forEach((s) => {
      if (s.color !== actorColor && isNoMercySeatActive(s, nextTokens, nextNoMercy)) {
        const blocked = tryAbsorbPowerHit(nextNoMercy, s.color);
        if (blocked) {
          resistedCount += 1;
        } else {
          // Cap at 1 turn to prevent frustrating multi-turn freeze locks
          nextNoMercy.frozenTurns[s.color] = 1;
          frozenCount += 1;
        }
      }
    });
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      trackIndices: [],
      outcomeTag: frozenCount > 0 ? 'CRYO FREEZE!' : 'RESISTED!',
    };
    message =
      frozenCount > 0
        ? `${actorName} froze ${frozenCount} opponent${frozenCount === 1 ? '' : 's'} for 1 turn${resistedCount > 0 ? ` (${resistedCount} resisted)` : ''}!`
        : `${actorName}'s Cryo Freeze was resisted by enemy defenses!`;
  } else if (powerId === 'reverse_turn') {
    const activeCount = seats.filter((s) => isNoMercySeatActive(s, nextTokens, nextNoMercy)).length;
    if (activeCount <= 2) {
      // In 2-player matches, Reverse freezes/skips the lone opponent once just like UNO Reverse!
      seats.forEach((s) => {
        if (s.color !== actorColor && isNoMercySeatActive(s, nextTokens, nextNoMercy)) {
          nextNoMercy.frozenTurns[s.color] = Math.min(2, (nextNoMercy.frozenTurns[s.color] || 0) + 1);
        }
      });
      nextNoMercy.turnDirection = nextNoMercy.turnDirection === 1 ? -1 : 1;
      fxEvent = {
        id: nowMs,
        powerId,
        actorColor,
        trackIndices: [],
        outcomeTag: 'REVERSE SKIP!',
      };
      message = `${actorName} played Uno Reverse (Opponent Skipped)!`;
    } else {
      nextNoMercy.turnDirection = nextNoMercy.turnDirection === 1 ? -1 : 1;
      fxEvent = {
        id: nowMs,
        powerId,
        actorColor,
        trackIndices: [],
        outcomeTag: nextNoMercy.turnDirection === -1 ? 'CCW ↺' : 'CW ↻',
      };
      message = `${actorName} reversed turn order ${nextNoMercy.turnDirection === -1 ? 'Counter-Clockwise' : 'Clockwise'}!`;
    }
  } else if (powerId === 'pin_swap') {
    if (ownTokenIdx === undefined || !targetColor || targetTokenIdx === undefined) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Select your pin & an opponent pin!' };
    }
    const ownPos = nextTokens[actorColor][ownTokenIdx];
    const enemyPos = nextTokens[targetColor][targetTokenIdx];
    const ownG = getGlobalTrackIndex(actorColor, ownPos);
    const enemyG = getGlobalTrackIndex(targetColor, enemyPos);
    if (ownG === null || enemyG === null) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Both pins must be on the outer track!' };
    }
    if (SAFE_TRACK_INDICES.has(enemyG)) {
      return {
        applied: false,
        nextTokens: tokens,
        nextNoMercy: noMercyState,
        message: 'Opponent pins on a Safe Zone cannot be swapped!',
      };
    }
    const blocked = tryAbsorbPowerHit(nextNoMercy, targetColor);
    if (blocked) {
      fxEvent = {
        id: nowMs,
        powerId,
        actorColor,
        targetColor,
        targetTokenIdx,
        trackIndices: [ownG, enemyG],
        outcomeTag: blocked === 'dodge' ? 'DODGED!' : 'SHIELDED!',
      };
      message = `${targetColor.toUpperCase()} ${blocked === 'dodge' ? 'dodged' : 'shielded'} ${actorName}'s Quantum Swap!`;
    } else {
      nextTokens[actorColor][ownTokenIdx] = getGlobalStepFromTrack(actorColor, enemyG);
      nextTokens[targetColor][targetTokenIdx] = getGlobalStepFromTrack(targetColor, ownG);
      nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + 12;
      fxEvent = {
        id: nowMs,
        powerId,
        actorColor,
        targetColor,
        targetTokenIdx,
        secondaryTokenIdx: ownTokenIdx,
        trackIndices: [ownG, enemyG],
        outcomeTag: 'SWAPPED!',
      };
      message = `${actorName} swapped positions with ${targetColor.toUpperCase()}!`;
    }
  } else if (powerId === 'nitro_boost') {
    nextNoMercy.nitroBonus[actorColor] = 4;
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      targetColor: actorColor,
      trackIndices: [],
      outcomeTag: 'NITRO +4!',
    };
    message = `${actorName} primed Nitro Overdrive (+4 steps on next roll)!`;
  }

  nextNoMercy.lastFx = fxEvent;

  let survivorWinner: RoomSeat | undefined;
  if (nextNoMercy.variant === 'battle_royale') {
    const alive = getBattleRoyaleSurvivors(seats, nextNoMercy);
    if (alive.length === 1) {
      survivorWinner = alive[0];
    }
  }

  return {
    applied: true,
    nextTokens,
    nextNoMercy,
    fxEvent,
    survivorWinner,
    message,
  };
}

export function maybeTriggerSuddenDeathStorm(
  seats: RoomSeat[],
  tokens: TokenPositions,
  noMercyState: NoMercyRoomState,
  turnCount: number,
  nowMs = Date.now()
): {
  triggered: boolean;
  nextTokens: TokenPositions;
  nextNoMercy: NoMercyRoomState;
  survivorWinner?: RoomSeat;
  message?: string;
} {
  if (noMercyState.variant !== 'battle_royale' || turnCount < 16 || turnCount % 8 !== 0) {
    return { triggered: false, nextTokens: tokens, nextNoMercy: noMercyState };
  }
  const nextTokens: TokenPositions = {
    red: [...tokens.red],
    green: [...tokens.green],
    yellow: [...tokens.yellow],
    blue: [...tokens.blue],
  };
  const nextNoMercy = cloneNoMercyState(noMercyState);
  const strikeTiles: number[] = [];
  while (strikeTiles.length < 2) {
    const r = Math.floor(Math.random() * 52);
    if (!SAFE_TRACK_INDICES.has(r) && !strikeTiles.includes(r)) strikeTiles.push(r);
  }
  let hits = 0;
  strikeTiles.forEach((tile) => {
    seats.forEach((s) => {
      if (nextNoMercy.eliminated[s.color]) return;
      (nextTokens[s.color] || []).forEach((pos, idx) => {
        const g = getGlobalTrackIndex(s.color, pos);
        if (g === tile && !SAFE_TRACK_INDICES.has(g)) {
          const blocked = tryAbsorbPowerHit(nextNoMercy, s.color);
          if (!blocked) {
            nextTokens[s.color][idx] = -1;
            nextNoMercy.lives[s.color] = Math.max(0, (nextNoMercy.lives[s.color] || 0) - 1);
            if (nextNoMercy.lives[s.color] <= 0) {
              nextNoMercy.eliminated[s.color] = true;
              nextTokens[s.color] = [-1, -1, -1, -1];
            }
            hits += 1;
          }
        }
      });
    });
  });

  nextNoMercy.lastFx = {
    id: nowMs,
    powerId: 'storm_strike',
    actorColor: seats[0]?.color || 'red',
    trackIndices: strikeTiles,
    outcomeTag: hits > 0 ? `STORM HIT x${hits}` : 'STORM!',
  };

  const alive = getBattleRoyaleSurvivors(seats, nextNoMercy);
  const survivorWinner = alive.length === 1 ? alive[0] : undefined;

  return {
    triggered: true,
    nextTokens,
    nextNoMercy,
    survivorWinner,
    message:
      hits > 0
        ? `Sudden Death Storm struck ${hits} pin${hits > 1 ? 's' : ''}!`
        : 'Sudden Death Storm crackled across the arena!',
  };
}

export function chooseNoMercyBotAction(
  tokens: TokenPositions,
  seats: RoomSeat[],
  state: NoMercyRoomState,
  botColor: PlayerColor
): Omit<ActivatePowerParams, 'tokens' | 'seats' | 'config' | 'noMercyState' | 'actorColor' | 'actorName'> | null {
  const held = state.heldPowers[botColor] || [];
  if (held.length === 0) return null;
  // Don't spam every single turn; ~58% chance when holding powers
  if (Math.random() > 0.58) return null;

  const exposedEnemies: Array<{ color: PlayerColor; tokenIdx: number; pos: number; gIdx: number }> = [];
  ALL_COLORS.forEach((c) => {
    if (c === botColor || state.eliminated[c]) return;
    (tokens[c] || []).forEach((pos, idx) => {
      const g = getGlobalTrackIndex(c, pos);
      if (g !== null && !SAFE_TRACK_INDICES.has(g)) {
        exposedEnemies.push({ color: c, tokenIdx: idx, pos, gIdx: g });
      }
    });
  });
  exposedEnemies.sort((a, b) => b.pos - a.pos);

  const ownOuter: Array<{ tokenIdx: number; pos: number; gIdx: number }> = [];
  (tokens[botColor] || []).forEach((pos, idx) => {
    const g = getGlobalTrackIndex(botColor, pos);
    if (g !== null) ownOuter.push({ tokenIdx: idx, pos, gIdx: g });
  });
  ownOuter.sort((a, b) => a.pos - b.pos); // lagging pin

  for (const powerId of held) {
    if (powerId === 'cleanse_purge' && (state.frozenTurns[botColor] || 0) > 0) {
      return { powerId };
    }
    if ((powerId === 'instant_kill' || powerId === 'knockback_5') && exposedEnemies.length > 0) {
      const target = exposedEnemies[0];
      return { powerId, targetColor: target.color, targetTokenIdx: target.tokenIdx };
    }
    if (powerId === 'cluster_grenade' && exposedEnemies.length > 0) {
      return { powerId, targetTrackIdx: exposedEnemies[0].gIdx };
    }
    if (powerId === 'lightning_strike' && exposedEnemies.length > 0) {
      return { powerId };
    }
    if (powerId === 'pin_swap' && exposedEnemies.length > 0 && ownOuter.length > 0) {
      if (exposedEnemies[0].pos > ownOuter[0].pos + 6) {
        return {
          powerId,
          ownTokenIdx: ownOuter[0].tokenIdx,
          targetColor: exposedEnemies[0].color,
          targetTokenIdx: exposedEnemies[0].tokenIdx,
        };
      }
    }
    if (powerId === 'iron_shield' && (state.shields[botColor] || 0) === 0) {
      return { powerId };
    }
    if (powerId === 'dodge_evade' && (state.dodges[botColor] || 0) === 0) {
      return { powerId };
    }
    if (powerId === 'blocker_wall' && exposedEnemies.length > 0) {
      const ahead = (exposedEnemies[0].gIdx + 2) % 52;
      if (!SAFE_TRACK_INDICES.has(ahead)) {
        return { powerId, targetTrackIdx: ahead };
      }
    }
    if (powerId === 'freeze_all' || powerId === 'reverse_turn') {
      return { powerId };
    }
    if (powerId === 'nitro_boost' && ownOuter.length > 0) {
      return { powerId };
    }
  }
  return null;
}

export function getTokenFinishProgressScore(tokens: TokenPositions, color: PlayerColor): number {
  const arr = tokens[color] || [-1, -1, -1, -1];
  return arr.reduce((acc, p) => acc + (p === 56 ? 60 : Math.max(0, p + 1)), 0);
}
