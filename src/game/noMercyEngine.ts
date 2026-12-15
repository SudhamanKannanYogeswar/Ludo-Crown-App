import {
  ALL_NO_MERCY_POWER_IDS,
  getNoMercyPowerDef,
  HUNTER_ATTACK_POOL,
  LEADER_DEFENSE_POOL,
} from '../data/noMercyCatalog';
import {
  NoMercyConfig,
  NoMercyFxEvent,
  NoMercyLandmine,
  NoMercyPowerId,
  NoMercyRoomState,
  NoMercyTrailGuard,
  NoMercyWall,
  NoMercyWormhole,
  PlayerColor,
  RoomSeat,
  TokenPositions,
} from '../types';
import {
  applyTokenMove,
  areTeammates,
  getGlobalTrackIndex,
  getMovableTokenIndices,
  getPartnerColor,
  getTeamForColor,
  isColorFinished,
  isEffectiveTeamMatch,
  isSeatFinished,
  SAFE_TRACK_INDICES,
  START_TRACK_INDEX,
} from './ludoEngine';

const ALL_COLORS: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];
const MAX_HELD_POWERS = 3;
const MYSTERY_CRATE_TARGET_COUNT = 7;
const WALL_DEFAULT_TURNS = 7;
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

const WORMHOLE_DEFAULT_TURNS = 9;
const MAX_LANDMINES = 6;
const MAX_WORMHOLES = 2;
const MAX_TRAIL_GUARDS = 6;
const MAX_TRAIL_TILES = 7;

// Lightweight per-match shuffle-bag tracker (zero Firestore payload overhead!) so Mystery Crates
// cycle cleanly through EVERY enabled power before repeating the same powers over and over.
const matchPowerBags = new Map<number, Set<NoMercyPowerId>>();

function getOrResetMatchBag(matchKey: number): Set<NoMercyPowerId> {
  let bag = matchPowerBags.get(matchKey);
  if (!bag) {
    if (matchPowerBags.size > 12) {
      const oldestKey = matchPowerBags.keys().next().value;
      if (oldestKey !== undefined) matchPowerBags.delete(oldestKey);
    }
    bag = new Set<NoMercyPowerId>();
    matchPowerBags.set(matchKey, bag);
  }
  return bag;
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
    luckySix: { ...emptyBoolRecord(false), ...(state?.luckySix || {}) },
    landmines: Array.isArray(state?.landmines) ? state.landmines.map((m) => ({ ...m })) : [],
    wormholes: Array.isArray(state?.wormholes) ? state.wormholes.map((w) => ({ ...w })) : [],
    trailGuards: Array.isArray(state?.trailGuards)
      ? state.trailGuards.map((tg) => ({
          ...tg,
          trailTiles: Array.isArray(tg.trailTiles) ? [...tg.trailTiles] : [],
        }))
      : [],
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
  existingBoxes: number[],
  landmines: NoMercyLandmine[] = [],
  wormholes: NoMercyWormhole[] = [],
  trailGuards: NoMercyTrailGuard[] = []
): number[] {
  const occupied = new Set<number>(existingBoxes);
  walls.forEach((w) => occupied.add(w.trackIdx));
  landmines.forEach((m) => occupied.add(m.trackIdx));
  wormholes.forEach((wh) => {
    occupied.add(wh.entryIdx);
    occupied.add(wh.exitIdx);
  });
  trailGuards.forEach((tg) => tg.trailTiles.forEach((idx) => occupied.add(idx)));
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
  targetCount = MYSTERY_CRATE_TARGET_COUNT,
  landmines: NoMercyLandmine[] = [],
  wormholes: NoMercyWormhole[] = [],
  trailGuards: NoMercyTrailGuard[] = []
): number[] {
  const next = [...currentBoxes].slice(0, targetCount);
  if (next.length >= targetCount) return next;
  const pool = getAllValidMysteryTrackIndices(
    tokens,
    walls,
    next,
    landmines,
    wormholes,
    trailGuards
  );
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
  const myHeld = new Set(state.heldPowers[color] || []);
  const tableHeld = new Set<NoMercyPowerId>();
  ALL_COLORS.forEach((c) => {
    (state.heldPowers[c] || []).forEach((id) => tableHeld.add(id));
  });

  const bagKey = state.startedAtMs || 1;
  const dealtBag = getOrResetMatchBag(bagKey);

  // Tier 1: Never dealt yet in this shuffle cycle AND not currently held by anyone at the table
  let candidates = pool.filter((id) => !dealtBag.has(id) && !tableHeld.has(id));
  // Tier 2: Never dealt yet in this cycle AND not held by this player
  if (candidates.length === 0) {
    candidates = pool.filter((id) => !dealtBag.has(id) && !myHeld.has(id));
  }
  // Tier 3: Entire pool was dealt — reset the shuffle bag and prefer powers not held by this player
  if (candidates.length === 0) {
    dealtBag.clear();
    candidates = pool.filter((id) => !myHeld.has(id));
  }
  const source = candidates.length > 0 ? candidates : pool;
  const chosen = source[Math.floor(Math.random() * source.length)] || 'instant_kill';
  dealtBag.add(chosen);
  return chosen;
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
    luckySix: emptyBoolRecord(false),
    landmines: [],
    wormholes: [],
    trailGuards: [],
    startedAtMs: nowMs,
    chaseDurationMs: Math.max(180_000, Math.min(300_000, config.chaseDurationMs || 240_000)),
    leaderPhaseActive: false,
    leaderColor: '',
  };

  base.mysteryTiles = replenishMysteryBoxes(tokens, [], []);

  // Draw Turn-1 starting hands from the FULL enabled pool (1 Offense/Control + 1 Defense/Utility),
  // avoiding duplicates across players so the match immediately showcases a rich variety of all 17 powers!
  const allowedPool: NoMercyPowerId[] =
    (config.variant === 'custom_draft' || config.variant === 'classic_chaos') &&
    config.enabledPowers.length > 0
      ? config.enabledPowers
      : ALL_NO_MERCY_POWER_IDS;

  const dealtBag = getOrResetMatchBag(nowMs);
  dealtBag.clear();
  const tablePicked = new Set<NoMercyPowerId>();

  const pickBalancedStarter = (
    primaryPool: NoMercyPowerId[],
    fallbackPool: NoMercyPowerId[],
    seatExclude: Set<NoMercyPowerId>
  ): NoMercyPowerId => {
    const freshPrimary = primaryPool.filter((id) => !seatExclude.has(id) && !tablePicked.has(id));
    if (freshPrimary.length > 0) {
      return freshPrimary[Math.floor(Math.random() * freshPrimary.length)];
    }
    const freshFallback = fallbackPool.filter((id) => !seatExclude.has(id) && !tablePicked.has(id));
    if (freshFallback.length > 0) {
      return freshFallback[Math.floor(Math.random() * freshFallback.length)];
    }
    const anyPrimary = primaryPool.filter((id) => !seatExclude.has(id));
    if (anyPrimary.length > 0) {
      return anyPrimary[Math.floor(Math.random() * anyPrimary.length)];
    }
    const anyFallback = fallbackPool.filter((id) => !seatExclude.has(id));
    if (anyFallback.length > 0) {
      return anyFallback[Math.floor(Math.random() * anyFallback.length)];
    }
    return fallbackPool[Math.floor(Math.random() * fallbackPool.length)] || 'instant_kill';
  };

  const activeCategoryPool = allowedPool.filter((id) => {
    const cat = getNoMercyPowerDef(id).category;
    return cat === 'attack' || cat === 'control';
  });
  const supportCategoryPool = allowedPool.filter((id) => {
    const cat = getNoMercyPowerDef(id).category;
    return cat === 'defense' || cat === 'utility';
  });

  seats.forEach((seat) => {
    const c = seat.color;
    const seatPicked = new Set<NoMercyPowerId>();
    if (config.variant === 'battle_royale') {
      base.shields[c] = 1;
    }

    const p1 = pickBalancedStarter(activeCategoryPool, allowedPool, seatPicked);
    seatPicked.add(p1);
    tablePicked.add(p1);
    dealtBag.add(p1);

    const p2 = pickBalancedStarter(supportCategoryPool, allowedPool, seatPicked);
    seatPicked.add(p2);
    tablePicked.add(p2);
    dealtBag.add(p2);

    base.heldPowers[c] = p1 === p2 ? [p1] : [p1, p2];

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
      dealtBag.add(granted);
    }
  });

  return base;
}

export function isNoMercySeatActive(
  seat: RoomSeat,
  tokens: TokenPositions,
  noMercyState?: NoMercyRoomState,
  seats?: RoomSeat[],
  teamMode = false
): boolean {
  if (seat.forfeited) return false;
  if (noMercyState?.eliminated?.[seat.color]) return false;
  if (!isSeatFinished(seat, tokens)) return true;
  if (seats && isEffectiveTeamMatch(seats, teamMode)) {
    const partnerColor = getPartnerColor(seat.color);
    const partnerSeat = seats.find((s) => s.color === partnerColor);
    if (
      partnerSeat &&
      !noMercyState?.eliminated?.[partnerColor] &&
      !isColorFinished(tokens, partnerColor)
    ) {
      return true;
    }
  }
  return false;
}

export function findNextNoMercyTurnIndex(
  seats: RoomSeat[],
  tokens: TokenPositions,
  noMercyState: NoMercyRoomState | undefined,
  fromIndex: number,
  teamMode = false
): number {
  if (seats.length === 0) return 0;
  const dir = noMercyState?.turnDirection === -1 ? -1 : 1;
  const effectiveTeam = isEffectiveTeamMatch(seats, teamMode);
  for (let offset = 1; offset <= seats.length; offset++) {
    const candidate = (fromIndex + dir * offset + seats.length * 4) % seats.length;
    if (isNoMercySeatActive(seats[candidate], tokens, noMercyState, seats, effectiveTeam)) {
      return candidate;
    }
  }
  return (fromIndex + dir + seats.length) % seats.length;
}

export function isStepBlockedByOpponentWall(
  color: PlayerColor,
  fromStep: number,
  diceValue: number,
  walls: NoMercyWall[],
  trailGuards: NoMercyTrailGuard[] = [],
  teamMode = false
): boolean {
  const blockedTiles = new Set<number>();
  if (walls && walls.length > 0) {
    for (const w of walls) {
      if (!areTeammates(color, w.ownerColor, teamMode) && w.turnsRemaining > 0) {
        blockedTiles.add(w.trackIdx);
      }
    }
  }
  if (trailGuards && trailGuards.length > 0) {
    for (const tg of trailGuards) {
      if (!areTeammates(color, tg.ownerColor, teamMode) && Array.isArray(tg.trailTiles)) {
        for (const tileIdx of tg.trailTiles) {
          blockedTiles.add(tileIdx);
        }
      }
    }
  }
  if (blockedTiles.size === 0) return false;

  if (fromStep === -1) {
    return blockedTiles.has(START_TRACK_INDEX[color]);
  }
  const targetStep = fromStep + diceValue;
  for (let step = fromStep + 1; step <= Math.min(targetStep, 50); step++) {
    const g = getGlobalTrackIndex(color, step);
    if (g !== null && blockedTiles.has(g)) {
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
  rawDiceValue?: number,
  trailGuards: NoMercyTrailGuard[] = [],
  teamMode = false
): number[] {
  const positions = tokens[color] || [-1, -1, -1, -1];
  const effectiveRawDice = rawDiceValue ?? diceValue;
  const movable: number[] = [];

  for (let i = 0; i < 4; i++) {
    const step = positions[i];
    if (step === -1) {
      if (
        effectiveRawDice === 6 &&
        !isStepBlockedByOpponentWall(color, step, diceValue, walls, trailGuards, teamMode)
      ) {
        movable.push(i);
      }
    } else if (
      step < 56 &&
      step + diceValue <= 56 &&
      !isStepBlockedByOpponentWall(color, step, diceValue, walls, trailGuards, teamMode)
    ) {
      movable.push(i);
    }
  }
  return movable;
}

export function decrementWallsOnTurnEnd(state: NoMercyRoomState): void {
  state.walls = (state.walls || [])
    .map((w) => ({ ...w, turnsRemaining: w.turnsRemaining - 1 }))
    .filter((w) => w.turnsRemaining > 0);
  state.wormholes = (state.wormholes || [])
    .map((wh) => ({ ...wh, turnsRemaining: wh.turnsRemaining - 1 }))
    .filter((wh) => wh.turnsRemaining > 0);
}

/**
 * Expires any Don't Follow trails belonging to `color` whose 2 rolls have finished
 * (called at the start of `color`'s next roll so the 2nd roll's blazing trail stays active
 * throughout opponents' turns in between).
 */
export function expireStaleTrailGuardsForColor(
  state: NoMercyRoomState,
  color: PlayerColor
): boolean {
  const guards = state.trailGuards || [];
  const next = guards.filter((tg) => !(tg.ownerColor === color && tg.rollsRemaining <= 0));
  if (next.length !== guards.length) {
    state.trailGuards = next;
    return true;
  }
  return false;
}

/**
 * Decrements rollsRemaining for `color`'s active Don't Follow trails on a dry roll or triple-6
 * (no token move), preserving the trail through opponents' turns if it just hit 0.
 */
export function decrementTrailGuardsOnDryRoll(
  state: NoMercyRoomState,
  color: PlayerColor
): boolean {
  const guards = state.trailGuards || [];
  let changed = false;
  state.trailGuards = guards.map((tg) => {
    if (tg.ownerColor === color && tg.rollsRemaining > 0) {
      changed = true;
      return { ...tg, rollsRemaining: Math.max(0, tg.rollsRemaining - 1) };
    }
    return tg;
  });
  return changed;
}

export function getGlobalStepFromTrack(color: PlayerColor, targetGlobalIdx: number): number {
  const start = START_TRACK_INDEX[color];
  const raw = (targetGlobalIdx - start + 52) % 52;
  // Outer track steps are strictly 0..50 (step 51 enters the Home Column).
  // If a swap/wormhole targets the square immediately behind `color`'s start (raw === 51),
  // clamp safely to step 50 (the final outer-track square before Home Column) so pins stay on the outer track!
  return raw >= 51 ? 50 : raw;
}

export function getBattleRoyaleSurvivors(
  seats: RoomSeat[],
  state: NoMercyRoomState
): RoomSeat[] {
  return seats.filter((s) => !s.forfeited && !state.eliminated[s.color]);
}

export function getBattleRoyaleSurvivorWinner(
  seats: RoomSeat[],
  state: NoMercyRoomState,
  teamMode = false
): RoomSeat | undefined {
  const alive = getBattleRoyaleSurvivors(seats, state);
  if (isEffectiveTeamMatch(seats, teamMode)) {
    const aliveTeams = new Set(alive.map((s) => getTeamForColor(s.color)));
    if (aliveTeams.size === 1 && alive.length > 0) {
      return alive[0];
    }
    return undefined;
  }
  return alive.length === 1 ? alive[0] : undefined;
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
  // Leader switches to Defense/Escape loadout (+1 shield boost), challengers switch to Hunter Attack loadout!
  const shufflePick3 = (pool: NoMercyPowerId[], guaranteed: NoMercyPowerId): NoMercyPowerId[] => {
    const rest = pool.filter((id) => id !== guaranteed);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return [guaranteed, ...rest.slice(0, 2)];
  };
  seats.forEach((s) => {
    const c = s.color;
    if (c === bestSeat.color) {
      state.shields[c] = Math.max(1, state.shields[c] || 0);
      state.heldPowers[c] = shufflePick3(LEADER_DEFENSE_POOL, 'iron_shield');
    } else {
      state.heldPowers[c] = shufflePick3(HUNTER_ATTACK_POOL, 'instant_kill');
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
  teamMode?: boolean;
  movedColor?: PlayerColor;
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
    teamMode = false,
    movedColor,
  } = params;

  const effectiveTeam = isEffectiveTeamMatch(seats, teamMode);
  const pinColor: PlayerColor = movedColor || actorColor;

  const nextNoMercy = cloneNoMercyState(noMercyState);
  nextNoMercy.nitroBonus[actorColor] = 0;

  const oldPos = tokens[pinColor][tokenIndex];
  const activeColors = seats.map((s) => s.color);
  const baseMove = applyTokenMove(
    tokens,
    pinColor,
    tokenIndex,
    effectiveSteps,
    actorName,
    activeColors,
    effectiveTeam
  );
  const nextTokens = baseMove.nextTokens;
  let capturedCountTotal = 0;
  let blockedByDefense: 'dodge' | 'shield' | undefined;
  const knockedOutColors: PlayerColor[] = [];
  let pickedMysteryPower: NoMercyPowerId | undefined;
  let extraMessage = '';
  let detonatedLandmine = false;

  // Build ordered outer-track tiles traversed during this move (for Landmines & Don't Follow trail)
  const traversedGlobals: number[] = [];
  if (oldPos === -1) {
    traversedGlobals.push(START_TRACK_INDEX[pinColor]);
  } else {
    const targetStep = Math.min(oldPos + effectiveSteps, 50);
    for (let s = oldPos + 1; s <= targetStep; s++) {
      const g = getGlobalTrackIndex(pinColor, s);
      if (g !== null) traversedGlobals.push(g);
    }
  }

  // 1) Check enemy Landmines along traversed outer-track squares (first enemy mine hit detonates!)
  const activeMines = nextNoMercy.landmines || [];
  let triggeredMine: NoMercyLandmine | undefined;
  if (activeMines.length > 0 && traversedGlobals.length > 0) {
    for (const stepG of traversedGlobals) {
      const found = activeMines.find(
        (m) => !areTeammates(pinColor, m.ownerColor, effectiveTeam) && m.trackIdx === stepG
      );
      if (found) {
        triggeredMine = found;
        break;
      }
    }
  }

  if (triggeredMine) {
    // Disarm/consume the detonated mine
    nextNoMercy.landmines = activeMines.filter((m) => m.id !== triggeredMine!.id);
    const mineBlocked = tryAbsorbPowerHit(nextNoMercy, pinColor);
    if (mineBlocked) {
      blockedByDefense = mineBlocked;
      nextNoMercy.lastFx = {
        id: nowMs,
        powerId: 'defense_block',
        actorColor,
        targetColor: pinColor,
        targetTokenIdx: tokenIndex,
        trackIndices: [triggeredMine.trackIdx],
        outcomeTag: mineBlocked === 'dodge' ? 'MINE DODGED!' : 'MINE SHIELDED!',
      };
      extraMessage += ` ${actorName} ${mineBlocked === 'dodge' ? 'Shadow-Dodged' : 'Iron-Shielded'} ${triggeredMine.ownerColor.toUpperCase()}'s Landmine!`;
    } else {
      detonatedLandmine = true;
      // Undo any baseMove captures (pin exploded before reaching destination) and blast actor pin to yard
      ALL_COLORS.forEach((c) => {
        nextTokens[c] = [...tokens[c]];
      });
      nextTokens[pinColor][tokenIndex] = -1;
      // Clear any Don't Follow guard on the destroyed pin
      nextNoMercy.trailGuards = (nextNoMercy.trailGuards || []).filter(
        (tg) => !(tg.ownerColor === pinColor && tg.tokenIdx === tokenIndex)
      );
      const mineOwner = triggeredMine.ownerColor;
      nextNoMercy.scores[mineOwner] = (nextNoMercy.scores[mineOwner] || 0) + 15;
      if (
        nextNoMercy.variant === 'chase_leader' &&
        nextNoMercy.leaderPhaseActive &&
        pinColor === nextNoMercy.leaderColor
      ) {
        nextNoMercy.scores[mineOwner] = (nextNoMercy.scores[mineOwner] || 0) + 20;
        extraMessage += ` LEADER MINED! +20 Hunter Bonus!`;
      }
      if (nextNoMercy.variant === 'battle_royale') {
        nextNoMercy.lives[pinColor] = Math.max(0, (nextNoMercy.lives[pinColor] || 0) - 1);
        if (nextNoMercy.lives[pinColor] <= 0) {
          nextNoMercy.eliminated[pinColor] = true;
          nextTokens[pinColor] = [-1, -1, -1, -1];
          knockedOutColors.push(pinColor);
          extraMessage += ` ${pinColor.toUpperCase()} ELIMINATED!`;
        }
      }
      nextNoMercy.lastFx = {
        id: nowMs,
        powerId: 'landmine_detonate',
        actorColor: mineOwner,
        targetColor: pinColor,
        targetTokenIdx: tokenIndex,
        trackIndices: [triggeredMine.trackIdx],
        outcomeTag: 'KA-BOOM!',
      };
      extraMessage = ` BOOM! Stepped on ${mineOwner.toUpperCase()}'s Plasma Landmine and blasted back to yard!${extraMessage}`;
    }
  }

  let movedPos = nextTokens[pinColor][tokenIndex];
  let landedGlobal = getGlobalTrackIndex(pinColor, movedPos);

  // 2) Normal captures, Don't Follow trail update, Wormhole warp, & Mystery Box (only if pin survived)
  if (!detonatedLandmine) {
    // Check if capture happened against players holding Dodge or Iron Shield
    if (baseMove.capturedColors.length > 0) {
      const uniqueTargets = Array.from(new Set(baseMove.capturedColors));
      for (const targetColor of uniqueTargets) {
        const targetHitCount = baseMove.capturedColors.filter((c) => c === targetColor).length;
        if ((nextNoMercy.dodges[targetColor] || 0) > 0) {
          nextNoMercy.dodges[targetColor] -= 1;
          let sidestepped = false;
          for (let t = 0; t < 4; t++) {
            if (tokens[targetColor][t] !== nextTokens[targetColor][t]) {
              nextTokens[targetColor][t] = tokens[targetColor][t];
              if (applyShadowDodgeSidestep(nextTokens, nextNoMercy, targetColor, t, effectiveTeam)) {
                sidestepped = true;
              }
            }
          }
          blockedByDefense = 'dodge';
          nextNoMercy.lastFx = {
            id: nowMs,
            powerId: 'defense_block',
            actorColor: targetColor,
            targetColor,
            trackIndices: landedGlobal !== null ? [landedGlobal] : [],
            outcomeTag: sidestepped ? 'DODGED +2!' : 'DODGED!',
          };
          extraMessage += sidestepped
            ? ` ${targetColor.toUpperCase()} Shadow-Dodged & sidestepped forward!`
            : ` ${targetColor.toUpperCase()} Shadow-Dodged the capture!`;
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
          // Capture succeeded — remove any Don't Follow guards on captured pins
          for (let t = 0; t < 4; t++) {
            if (tokens[targetColor][t] !== -1 && nextTokens[targetColor][t] === -1) {
              nextNoMercy.trailGuards = (nextNoMercy.trailGuards || []).filter(
                (tg) => !(tg.ownerColor === targetColor && tg.tokenIdx === t)
              );
            }
          }
          capturedCountTotal += targetHitCount;
          nextNoMercy.scores[actorColor] =
            (nextNoMercy.scores[actorColor] || 0) + 15 * targetHitCount;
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

    // Update Don't Follow trails: ONLY decrement the guarded pin's charge when THAT guarded pin moves
    // (moving a different pin never wastes your Don't Follow charges!).
    if ((nextNoMercy.trailGuards || []).length > 0) {
      const oldGlobal = getGlobalTrackIndex(pinColor, oldPos);
      const updatedGuards: NoMercyTrailGuard[] = [];
      for (const tg of nextNoMercy.trailGuards || []) {
        if (tg.ownerColor !== pinColor || tg.tokenIdx !== tokenIndex) {
          updatedGuards.push(tg);
          continue;
        }
        const nextRolls = Math.max(0, tg.rollsRemaining - 1);
        if (movedPos < 0 || movedPos > 50) {
          // Pin entered safe home column or yard — dissolve trail guard
          continue;
        }
        const trailSet: number[] = [];
        const pushTile = (tile: number | null) => {
          if (tile === null || SAFE_TRACK_INDICES.has(tile)) return;
          const existing = trailSet.indexOf(tile);
          if (existing !== -1) trailSet.splice(existing, 1);
          trailSet.push(tile);
        };
        pushTile(oldGlobal);
        for (const g of traversedGlobals) pushTile(g);
        if (trailSet.length === 0 && oldGlobal !== null) trailSet.push(oldGlobal);
        updatedGuards.push({
          ...tg,
          rollsRemaining: nextRolls,
          trailTiles: trailSet.slice(-MAX_TRAIL_TILES),
        });
      }
      nextNoMercy.trailGuards = updatedGuards;
    }

    // Bidirectional Pass-Through Wormhole Warp: triggers whenever a pin CROSSES OR LANDS ON
    // either Portal A or Portal B along its path (at most 1 warp per move so zero infinite loops!).
    const activeWormholes = (nextNoMercy.wormholes || []).filter((wh) => wh.turnsRemaining > 0);
    let portalMatch: { portal: NoMercyWormhole; fromGlobal: number } | undefined;
    if (activeWormholes.length > 0 && traversedGlobals.length > 0) {
      for (const stepG of traversedGlobals) {
        const found = activeWormholes.find(
          (wh) => wh.entryIdx === stepG || wh.exitIdx === stepG
        );
        if (found) {
          portalMatch = { portal: found, fromGlobal: stepG };
          break;
        }
      }
    }
    if (portalMatch) {
      const { portal, fromGlobal } = portalMatch;
      const destGlobal = portal.entryIdx === fromGlobal ? portal.exitIdx : portal.entryIdx;
      const warpedStep = getGlobalStepFromTrack(pinColor, destGlobal);
      const isForwardWarp = warpedStep >= movedPos;
      nextTokens[pinColor][tokenIndex] = warpedStep;
      movedPos = warpedStep;
      landedGlobal = destGlobal;

      // Extend guarded pin's trail to include warped destination
      nextNoMercy.trailGuards = (nextNoMercy.trailGuards || []).map((tg) => {
        if (tg.ownerColor === pinColor && tg.tokenIdx === tokenIndex) {
          const tiles = [...tg.trailTiles.filter((t) => t !== destGlobal), destGlobal].slice(
            -MAX_TRAIL_TILES
          );
          return { ...tg, trailTiles: tiles };
        }
        return tg;
      });

      // Check if an enemy Landmine is armed on the Wormhole exit square!
      const exitMine = (nextNoMercy.landmines || []).find(
        (m) => !areTeammates(pinColor, m.ownerColor, effectiveTeam) && m.trackIdx === destGlobal
      );
      if (exitMine) {
        nextNoMercy.landmines = (nextNoMercy.landmines || []).filter((m) => m.id !== exitMine.id);
        const exitMineBlocked = tryAbsorbPowerHit(nextNoMercy, pinColor);
        if (exitMineBlocked) {
          blockedByDefense = exitMineBlocked;
          if (exitMineBlocked === 'dodge') {
            applyShadowDodgeSidestep(nextTokens, nextNoMercy, pinColor, tokenIndex, effectiveTeam);
            movedPos = nextTokens[pinColor][tokenIndex];
            landedGlobal = getGlobalTrackIndex(pinColor, movedPos);
          }
          extraMessage += ` Warped & ${exitMineBlocked === 'dodge' ? 'Shadow-Dodged' : 'Iron-Shielded'} ${exitMine.ownerColor.toUpperCase()}'s exit Landmine!`;
        } else {
          detonatedLandmine = true;
          nextTokens[pinColor][tokenIndex] = -1;
          movedPos = -1;
          landedGlobal = null;
          nextNoMercy.trailGuards = (nextNoMercy.trailGuards || []).filter(
            (tg) => !(tg.ownerColor === pinColor && tg.tokenIdx === tokenIndex)
          );
          nextNoMercy.scores[exitMine.ownerColor] = (nextNoMercy.scores[exitMine.ownerColor] || 0) + 15;
          if (nextNoMercy.variant === 'battle_royale') {
            nextNoMercy.lives[pinColor] = Math.max(0, (nextNoMercy.lives[pinColor] || 0) - 1);
            if (nextNoMercy.lives[pinColor] <= 0) {
              nextNoMercy.eliminated[pinColor] = true;
              nextTokens[pinColor] = [-1, -1, -1, -1];
              knockedOutColors.push(pinColor);
              extraMessage += ` ${pinColor.toUpperCase()} ELIMINATED!`;
            }
          }
          nextNoMercy.lastFx = {
            id: nowMs + 2,
            powerId: 'landmine_detonate',
            actorColor: exitMine.ownerColor,
            targetColor: pinColor,
            targetTokenIdx: tokenIndex,
            trackIndices: [destGlobal],
            outcomeTag: 'WARP MINE!',
          };
          extraMessage += ` Warped straight into ${exitMine.ownerColor.toUpperCase()}'s Landmine — KA-BOOM!`;
        }
      }

      if (!detonatedLandmine) {
        // Resolve captures at warped destination (wormholes are never on Safe Zones; skip teammates!)
        if (!SAFE_TRACK_INDICES.has(destGlobal)) {
          for (const c of activeColors) {
            if (areTeammates(pinColor, c, effectiveTeam) || nextNoMercy.eliminated[c]) continue;
            const enemyIndices: number[] = [];
            (nextTokens[c] || []).forEach((ePos, eIdx) => {
              if (getGlobalTrackIndex(c, ePos) === destGlobal) enemyIndices.push(eIdx);
            });
            if (enemyIndices.length > 0) {
              const warpBlocked = tryAbsorbPowerHit(nextNoMercy, c);
              if (warpBlocked) {
                blockedByDefense = warpBlocked;
                if (warpBlocked === 'dodge') {
                  enemyIndices.forEach((eIdx) => {
                    applyShadowDodgeSidestep(nextTokens, nextNoMercy, c, eIdx, effectiveTeam);
                  });
                }
                extraMessage += ` ${c.toUpperCase()} ${warpBlocked === 'dodge' ? 'dodged' : 'shielded'} the warp ambush!`;
              } else {
                for (const eIdx of enemyIndices) {
                  nextTokens[c][eIdx] = -1;
                  nextNoMercy.trailGuards = (nextNoMercy.trailGuards || []).filter(
                    (tg) => !(tg.ownerColor === c && tg.tokenIdx === eIdx)
                  );
                }
                capturedCountTotal += enemyIndices.length;
                nextNoMercy.scores[actorColor] =
                  (nextNoMercy.scores[actorColor] || 0) + 15 * enemyIndices.length;
                if (nextNoMercy.variant === 'battle_royale') {
                  nextNoMercy.lives[c] = Math.max(
                    0,
                    (nextNoMercy.lives[c] || 0) - enemyIndices.length
                  );
                  if (nextNoMercy.lives[c] <= 0) {
                    nextNoMercy.eliminated[c] = true;
                    nextTokens[c] = [-1, -1, -1, -1];
                    knockedOutColors.push(c);
                    extraMessage += ` ${c.toUpperCase()} ELIMINATED!`;
                  }
                }
              }
            }
          }
        }

        nextNoMercy.lastFx = {
          id: nowMs + 2,
          powerId: 'wormhole_warp',
          actorColor,
          targetColor: pinColor,
          targetTokenIdx: tokenIndex,
          trackIndices: [fromGlobal, destGlobal],
          outcomeTag: isForwardWarp ? 'WARP FWD!' : 'WARP BACK!',
        };
        extraMessage += isForwardWarp
          ? ` Warped FORWARD through the Wormhole!`
          : ` Warped BACKWARD through the Wormhole!`;
      }
    }

    // Score for movement & Home Finish
    if (!detonatedLandmine) {
      nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + effectiveSteps;
      if (baseMove.reachedHome && !portalMatch) {
        nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + 40;
      }

      // Pass-Through Mystery ? Crate pickup: scoop the first ? crate crossed or landed on (max 1 per move!)
      const crateSearchPath = [...traversedGlobals];
      if (landedGlobal !== null && !crateSearchPath.includes(landedGlobal)) {
        crateSearchPath.push(landedGlobal);
      }
      let lootedCrateTile: number | null = null;
      for (const tileG of crateSearchPath) {
        if (nextNoMercy.mysteryTiles.includes(tileG)) {
          lootedCrateTile = tileG;
          break;
        }
      }
      if (lootedCrateTile !== null) {
        const boxIdx = nextNoMercy.mysteryTiles.indexOf(lootedCrateTile);
        if (boxIdx !== -1) {
          nextNoMercy.mysteryTiles.splice(boxIdx, 1);
          nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + 6;
          const granted = pickRandomPowerForSeat(config, nextNoMercy, actorColor);
          const currentHeld = nextNoMercy.heldPowers[actorColor] || [];
          if (currentHeld.length < MAX_HELD_POWERS) {
            currentHeld.push(granted);
          } else {
            currentHeld.shift();
            currentHeld.push(granted);
          }
          nextNoMercy.heldPowers[actorColor] = currentHeld;
          pickedMysteryPower = granted;
          // Preserve Wormhole Warp FX if warped this same move, otherwise show Crate Pickup FX
          if (!portalMatch) {
            nextNoMercy.lastFx = {
              id: nowMs + 3,
              powerId: 'mystery_pickup',
              actorColor,
              trackIndices: [lootedCrateTile],
              outcomeTag: `+${getNoMercyPowerDef(granted).shortName.toUpperCase()}`,
            };
          }
          nextNoMercy.mysteryTiles = replenishMysteryBoxes(
            nextTokens,
            nextNoMercy.walls,
            nextNoMercy.mysteryTiles,
            MYSTERY_CRATE_TARGET_COUNT,
            nextNoMercy.landmines,
            nextNoMercy.wormholes,
            nextNoMercy.trailGuards
          );
          extraMessage += ` Looted ? Box: ${getNoMercyPowerDef(granted).name}!`;
        }
      }
    }
  }

  const captured = capturedCountTotal > 0;

  // Check Battle Royale survivor winner
  let survivorWinner: RoomSeat | undefined;
  if (nextNoMercy.variant === 'battle_royale') {
    survivorWinner = getBattleRoyaleSurvivorWinner(seats, nextNoMercy, effectiveTeam);
  }

  const actorWonNow = isColorFinished(nextTokens, pinColor);
  const bonusRollReason =
    !detonatedLandmine && !actorWonNow && (diceRolled === 6 || captured || baseMove.reachedHome);
  const moveLabel = detonatedLandmine
    ? `${actorName} rolled ${diceRolled} —`
    : effectiveSteps > diceRolled
      ? `${actorName} surged ${diceRolled}+${effectiveSteps - diceRolled} steps!`
      : `${actorName} moved with ${diceRolled}.`;

  return {
    nextTokens,
    nextNoMercy,
    captured,
    blockedByDefense,
    reachedHome: !detonatedLandmine && baseMove.reachedHome,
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
  secondaryTrackIdx?: number;
  chosenPowerId?: NoMercyPowerId;
  nowMs?: number;
  teamMode?: boolean;
  ownColor?: PlayerColor;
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

/**
 * Shadow Dodge signature ninja sidestep: when evading an attack or capture on the outer track,
 * cleanly dashes the defending pin +2 (or +1) steps forward if those squares are safe from
 * opponent walls, trails, and landmines!
 */
function applyShadowDodgeSidestep(
  nextTokens: TokenPositions,
  nextNoMercy: NoMercyRoomState,
  color: PlayerColor,
  tokenIdx: number,
  teamMode = false
): boolean {
  const curStep = nextTokens[color]?.[tokenIdx];
  if (curStep === undefined || curStep < 0 || curStep >= 50) return false;
  for (const delta of [2, 1]) {
    const candidateStep = curStep + delta;
    if (candidateStep > 50) continue;
    if (
      isStepBlockedByOpponentWall(
        color,
        curStep,
        delta,
        nextNoMercy.walls || [],
        nextNoMercy.trailGuards || [],
        teamMode
      )
    ) {
      continue;
    }
    const g = getGlobalTrackIndex(color, candidateStep);
    const hasEnemyMine =
      g !== null &&
      (nextNoMercy.landmines || []).some(
        (m) => !areTeammates(color, m.ownerColor, teamMode) && m.trackIdx === g
      );
    if (hasEnemyMine) continue;
    nextTokens[color][tokenIdx] = candidateStep;
    return true;
  }
  return false;
}

function applyPinStrikeToYard(
  nextTokens: TokenPositions,
  nextNoMercy: NoMercyRoomState,
  actorColor: PlayerColor,
  targetColor: PlayerColor,
  tokenIdx: number,
  teamMode = false
): { hit: boolean; blockedBy?: 'dodge' | 'shield'; sidestepped?: boolean; eliminated: boolean } {
  // Unconditional Safe Zone & Home Column immunity guard — no power or strike may ever KO a protected pin!
  const targetStep = nextTokens[targetColor]?.[tokenIdx];
  if (targetStep === undefined || !isPinExposedOnOuterTrack(targetColor, targetStep)) {
    return { hit: false, eliminated: false };
  }
  const blocked = tryAbsorbPowerHit(nextNoMercy, targetColor);
  if (blocked) {
    const sidestepped =
      blocked === 'dodge'
        ? applyShadowDodgeSidestep(nextTokens, nextNoMercy, targetColor, tokenIdx, teamMode)
        : false;
    return { hit: false, blockedBy: blocked, sidestepped, eliminated: false };
  }
  nextTokens[targetColor][tokenIdx] = -1;
  nextNoMercy.trailGuards = (nextNoMercy.trailGuards || []).filter(
    (tg) => !(tg.ownerColor === targetColor && tg.tokenIdx === tokenIdx)
  );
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
    config,
    noMercyState,
    actorColor,
    actorName,
    powerId,
    targetColor,
    targetTokenIdx,
    ownTokenIdx,
    targetTrackIdx,
    secondaryTrackIdx,
    chosenPowerId,
    nowMs = Date.now(),
    teamMode = false,
    ownColor,
  } = params;

  const effectiveTeam = isEffectiveTeamMatch(seats, teamMode);
  const controlColor: PlayerColor = ownColor || actorColor;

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
    if (areTeammates(actorColor, targetColor, effectiveTeam)) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Cannot strike your teammate!' };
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
    const res = applyPinStrikeToYard(nextTokens, nextNoMercy, actorColor, targetColor, targetTokenIdx, effectiveTeam);
    fxEvent = {
      id: nowMs,
      powerId: res.blockedBy ? 'defense_block' : powerId,
      actorColor,
      targetColor,
      targetTokenIdx,
      trackIndices: [gIdx],
      outcomeTag: res.blockedBy === 'dodge' ? 'DODGED!' : res.blockedBy === 'shield' ? 'SHIELDED!' : 'VAPORIZED!',
    };
    message = res.blockedBy
      ? `${actorName}'s Orbital Strike was ${res.blockedBy === 'dodge' ? 'dodged' : 'shielded'} by ${targetColor.toUpperCase()}!`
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
      if (areTeammates(actorColor, c, effectiveTeam)) return;
      (nextTokens[c] || []).forEach((pos, tIdx) => {
        const g = getGlobalTrackIndex(c, pos);
        if (g !== null && blastSet.has(g) && !SAFE_TRACK_INDICES.has(g)) {
          const res = applyPinStrikeToYard(nextTokens, nextNoMercy, actorColor, c, tIdx, effectiveTeam);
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
    if (areTeammates(actorColor, targetColor, effectiveTeam)) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Cannot shove your teammate!' };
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
      const sidestepped =
        blocked === 'dodge'
          ? applyShadowDodgeSidestep(nextTokens, nextNoMercy, targetColor, targetTokenIdx, effectiveTeam)
          : false;
      fxEvent = {
        id: nowMs,
        powerId: 'defense_block',
        actorColor,
        targetColor,
        targetTokenIdx,
        trackIndices: [gIdx],
        outcomeTag:
          blocked === 'dodge' ? (sidestepped ? 'DODGED +2!' : 'DODGED!') : 'SHIELDED!',
      };
      message = `${targetColor.toUpperCase()} ${blocked === 'dodge' ? 'Shadow-Dodged' : 'shielded'} ${actorName}'s Shockwave -5!`;
    } else {
      const pushedPos = Math.max(0, pos - 5);
      // Check backward traversed tiles for Landmine / Wormhole chain reactions!
      const pushedBackGlobals: number[] = [];
      for (let s = pos - 1; s >= pushedPos; s--) {
        const bg = getGlobalTrackIndex(targetColor, s);
        if (bg !== null) pushedBackGlobals.push(bg);
      }
      let pushMine: NoMercyLandmine | undefined;
      for (const bg of pushedBackGlobals) {
        const m = (nextNoMercy.landmines || []).find(
          (mine) => !areTeammates(targetColor, mine.ownerColor, effectiveTeam) && mine.trackIdx === bg
        );
        if (m) {
          pushMine = m;
          break;
        }
      }
      if (pushMine) {
        nextNoMercy.landmines = (nextNoMercy.landmines || []).filter((m) => m.id !== pushMine!.id);
        nextTokens[targetColor][targetTokenIdx] = -1;
        nextNoMercy.trailGuards = (nextNoMercy.trailGuards || []).filter(
          (tg) => !(tg.ownerColor === targetColor && tg.tokenIdx === targetTokenIdx)
        );
        nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + 18;
        if (nextNoMercy.variant === 'battle_royale') {
          nextNoMercy.lives[targetColor] = Math.max(0, (nextNoMercy.lives[targetColor] || 0) - 1);
          if (nextNoMercy.lives[targetColor] <= 0) {
            nextNoMercy.eliminated[targetColor] = true;
            nextTokens[targetColor] = [-1, -1, -1, -1];
          }
        }
        fxEvent = {
          id: nowMs,
          powerId: 'landmine_detonate',
          actorColor,
          targetColor,
          targetTokenIdx,
          trackIndices: [pushMine.trackIdx],
          outcomeTag: 'MINE COMBO!',
        };
        message = `${actorName} shoved ${targetColor.toUpperCase()} straight into a Landmine — BOOM!`;
      } else {
        let pushPortal: { portal: NoMercyWormhole; fromG: number } | undefined;
        for (const bg of pushedBackGlobals) {
          const wh = (nextNoMercy.wormholes || []).find(
            (w) => w.turnsRemaining > 0 && (w.entryIdx === bg || w.exitIdx === bg)
          );
          if (wh) {
            pushPortal = { portal: wh, fromG: bg };
            break;
          }
        }
        if (pushPortal) {
          const destG =
            pushPortal.portal.entryIdx === pushPortal.fromG
              ? pushPortal.portal.exitIdx
              : pushPortal.portal.entryIdx;
          const warpedStep = getGlobalStepFromTrack(targetColor, destG);
          nextTokens[targetColor][targetTokenIdx] = warpedStep;
          nextNoMercy.scores[actorColor] = (nextNoMercy.scores[actorColor] || 0) + 12;
          fxEvent = {
            id: nowMs,
            powerId: 'wormhole_warp',
            actorColor,
            targetColor,
            targetTokenIdx,
            trackIndices: [pushPortal.fromG, destG],
            outcomeTag: 'WARP SHOVE!',
          };
          message = `${actorName} shoved ${targetColor.toUpperCase()} straight into a Wormhole!`;
        } else {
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
      }
    }
  } else if (powerId === 'lightning_strike') {
    const enemyTrackSpots: Array<{ color: PlayerColor; tokenIdx: number; gIdx: number }> = [];
    ALL_COLORS.forEach((c) => {
      if (areTeammates(actorColor, c, effectiveTeam)) return;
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
        if (areTeammates(actorColor, c, effectiveTeam)) return;
        (nextTokens[c] || []).forEach((pos, idx) => {
          const g = getGlobalTrackIndex(c, pos);
          if (g === strikeG) {
            const res = applyPinStrikeToYard(nextTokens, nextNoMercy, actorColor, c, idx, effectiveTeam);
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
    message = `${actorName} built a Barricade Wall (${WALL_DEFAULT_TURNS} turns)!`;
  } else if (powerId === 'freeze_all') {
    let frozenCount = 0;
    let resistedCount = 0;
    seats.forEach((s) => {
      if (
        !areTeammates(actorColor, s.color, effectiveTeam) &&
        isNoMercySeatActive(s, nextTokens, nextNoMercy, seats, effectiveTeam)
      ) {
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
    const activeCount = seats.filter((s) =>
      isNoMercySeatActive(s, nextTokens, nextNoMercy, seats, effectiveTeam)
    ).length;
    if (activeCount <= 2) {
      // In 2-player matches, Reverse skips the lone opponent once (respecting Shield/Dodge consistently!)
      let skipped = 0;
      let resisted = 0;
      seats.forEach((s) => {
        if (
          !areTeammates(actorColor, s.color, effectiveTeam) &&
          isNoMercySeatActive(s, nextTokens, nextNoMercy, seats, effectiveTeam)
        ) {
          const blocked = tryAbsorbPowerHit(nextNoMercy, s.color);
          if (blocked) {
            resisted += 1;
          } else {
            nextNoMercy.frozenTurns[s.color] = 1;
            skipped += 1;
          }
        }
      });
      nextNoMercy.turnDirection = nextNoMercy.turnDirection === 1 ? -1 : 1;
      fxEvent = {
        id: nowMs,
        powerId,
        actorColor,
        trackIndices: [],
        outcomeTag: skipped > 0 ? 'REVERSE SKIP!' : 'RESISTED!',
      };
      message =
        skipped > 0
          ? `${actorName} played Uno Reverse (Opponent Skipped)!`
          : resisted > 0
            ? `${actorName}'s Uno Reverse skip was blocked by enemy defenses!`
            : `${actorName} reversed turn order!`;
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
    if (areTeammates(actorColor, targetColor, effectiveTeam)) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Cannot swap with your teammate!' };
    }
    const ownPos = nextTokens[controlColor][ownTokenIdx];
    const enemyPos = nextTokens[targetColor][targetTokenIdx];
    const ownG = getGlobalTrackIndex(controlColor, ownPos);
    const enemyG = getGlobalTrackIndex(targetColor, enemyPos);
    if (ownG === null || enemyG === null) {
      return { applied: false, nextTokens: tokens, nextNoMercy: noMercyState, message: 'Both pins must be on the outer track!' };
    }
    if (ownG === enemyG) {
      return {
        applied: false,
        nextTokens: tokens,
        nextNoMercy: noMercyState,
        message: 'Those two pins are already on the same square — pick a different pin!',
      };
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
        powerId: 'defense_block',
        actorColor,
        targetColor,
        targetTokenIdx,
        trackIndices: [enemyG],
        outcomeTag: blocked === 'dodge' ? 'DODGED!' : 'SHIELDED!',
      };
      message = `${targetColor.toUpperCase()} ${blocked === 'dodge' ? 'dodged' : 'shielded'} ${actorName}'s Quantum Swap!`;
    } else {
      const nextOwnStep = getGlobalStepFromTrack(controlColor, enemyG);
      const nextEnemyStep = getGlobalStepFromTrack(targetColor, ownG);
      nextTokens[controlColor][ownTokenIdx] = nextOwnStep;
      nextTokens[targetColor][targetTokenIdx] = nextEnemyStep;
      const resolvedOwnG = getGlobalTrackIndex(controlColor, nextOwnStep);
      const resolvedEnemyG = getGlobalTrackIndex(targetColor, nextEnemyStep);
      // Keep any active Don't Follow trail guard synced to swapped pin coordinates
      if (nextNoMercy.trailGuards && nextNoMercy.trailGuards.length > 0) {
        nextNoMercy.trailGuards = nextNoMercy.trailGuards.map((tg) => {
          if (tg.ownerColor === controlColor && tg.tokenIdx === ownTokenIdx && resolvedOwnG !== null) {
            return { ...tg, trailTiles: [resolvedOwnG] };
          }
          if (tg.ownerColor === targetColor && tg.tokenIdx === targetTokenIdx && resolvedEnemyG !== null) {
            return { ...tg, trailTiles: [resolvedEnemyG] };
          }
          return tg;
        });
      }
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
  } else if (powerId === 'lucky_six') {
    if (!nextNoMercy.luckySix) nextNoMercy.luckySix = emptyBoolRecord(false);
    nextNoMercy.luckySix[actorColor] = true;
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      targetColor: actorColor,
      trackIndices: [],
      outcomeTag: 'LUCKY 6!',
    };
    message = `${actorName} charged Lucky 6 — next dice roll is guaranteed 6!`;
  } else if (powerId === 'dont_follow') {
    if (ownTokenIdx === undefined) {
      return {
        applied: false,
        nextTokens: tokens,
        nextNoMercy: noMercyState,
        message: 'Pick one of your outer-track pins!',
      };
    }
    const ownPos = nextTokens[controlColor][ownTokenIdx];
    const ownG = getGlobalTrackIndex(controlColor, ownPos);
    if (ownG === null) {
      return {
        applied: false,
        nextTokens: tokens,
        nextNoMercy: noMercyState,
        message: 'Choose one of your pins on the outer track!',
      };
    }
    const existingGuards = (nextNoMercy.trailGuards || []).filter(
      (tg) => !(tg.ownerColor === controlColor && tg.tokenIdx === ownTokenIdx)
    );
    if (existingGuards.length >= MAX_TRAIL_GUARDS) {
      existingGuards.shift();
    }
    // Immediately paint up to 3 trailing tiles (pin's square + 2 steps behind, excluding Safe Zones)
    // so rivals behind this pin are blocked RIGHT AWAY without waiting for the next move!
    const initialTrail: number[] = [];
    for (let offset = 2; offset >= 0; offset--) {
      const stepBack = ownPos - offset;
      if (stepBack < 0) continue;
      const gBack = getGlobalTrackIndex(controlColor, stepBack);
      if (gBack !== null && !SAFE_TRACK_INDICES.has(gBack) && !initialTrail.includes(gBack)) {
        initialTrail.push(gBack);
      }
    }
    if (initialTrail.length === 0) {
      initialTrail.push(ownG);
    }
    existingGuards.push({
      id: `trail_${controlColor}_${ownTokenIdx}_${nowMs}`,
      ownerColor: controlColor,
      tokenIdx: ownTokenIdx,
      rollsRemaining: 2,
      trailTiles: initialTrail,
    });
    nextNoMercy.trailGuards = existingGuards;
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      targetColor: controlColor,
      targetTokenIdx: ownTokenIdx,
      trackIndices: initialTrail,
      outcomeTag: 'NO FOLLOW (2)!',
    };
    message = `${actorName} ignited Don't Follow! Blazing trail blocks rivals for 2 moves!`;
  } else if (powerId === 'landmine_trap') {
    if (
      targetTrackIdx === undefined ||
      targetTrackIdx < 0 ||
      targetTrackIdx >= 52 ||
      SAFE_TRACK_INDICES.has(targetTrackIdx)
    ) {
      return {
        applied: false,
        nextTokens: tokens,
        nextNoMercy: noMercyState,
        message: 'Choose a non-safe track square to plant your Landmine!',
      };
    }
    const mines = [...(nextNoMercy.landmines || [])];
    const existingOwnMine = mines.find(
      (m) => m.trackIdx === targetTrackIdx && areTeammates(actorColor, m.ownerColor, effectiveTeam)
    );
    if (existingOwnMine) {
      return {
        applied: false,
        nextTokens: tokens,
        nextNoMercy: noMercyState,
        message: 'Your team already has a Landmine armed on that square!',
      };
    }

    // If an exposed opponent pin is ALREADY standing on this square, trigger immediate proximity detonation!
    let immediateHits = 0;
    let immediateBlocked: 'dodge' | 'shield' | undefined;
    let immediateTargetColor: PlayerColor | undefined;
    ALL_COLORS.forEach((c) => {
      if (areTeammates(actorColor, c, effectiveTeam) || nextNoMercy.eliminated?.[c]) return;
      (nextTokens[c] || []).forEach((pos, tIdx) => {
        const g = getGlobalTrackIndex(c, pos);
        if (g === targetTrackIdx) {
          immediateTargetColor = c;
          const strikeRes = applyPinStrikeToYard(nextTokens, nextNoMercy, actorColor, c, tIdx, effectiveTeam);
          if (strikeRes.hit) {
            immediateHits += 1;
          } else if (strikeRes.blockedBy) {
            immediateBlocked = strikeRes.blockedBy;
          }
        }
      });
    });

    if (immediateHits > 0 || immediateBlocked) {
      // Remove any rival mine that was on this tile too since the tile just exploded
      nextNoMercy.landmines = mines.filter((m) => m.trackIdx !== targetTrackIdx);
      fxEvent = {
        id: nowMs,
        powerId: immediateHits > 0 ? 'landmine_detonate' : 'defense_block',
        actorColor,
        targetColor: immediateTargetColor,
        trackIndices: [targetTrackIdx],
        outcomeTag:
          immediateHits > 0
            ? immediateHits > 1
              ? `BOOM x${immediateHits}!`
              : 'MINE BLAST!'
            : immediateBlocked === 'dodge'
              ? 'DODGED!'
              : 'SHIELDED!',
      };
      message =
        immediateHits > 0
          ? `${actorName}'s Landmine detonated instantly — blasted ${immediateHits} enemy pin${immediateHits > 1 ? 's' : ''}!`
          : `${actorName}'s Landmine was ${immediateBlocked === 'dodge' ? 'dodged' : 'shielded'}!`;
    } else {
      const existingIdx = mines.findIndex((m) => m.trackIdx === targetTrackIdx);
      const newMine: NoMercyLandmine = {
        id: `mine_${targetTrackIdx}_${nowMs}`,
        trackIdx: targetTrackIdx,
        ownerColor: actorColor,
      };
      if (existingIdx !== -1) {
        mines[existingIdx] = newMine;
      } else {
        if (mines.length >= MAX_LANDMINES) mines.shift();
        mines.push(newMine);
      }
      nextNoMercy.landmines = mines;
      fxEvent = {
        id: nowMs,
        powerId,
        actorColor,
        trackIndices: [targetTrackIdx],
        outcomeTag: 'MINE ARMED!',
      };
      message = `${actorName} planted a Plasma Landmine on the track!`;
    }
  } else if (powerId === 'wormhole_portal') {
    if (
      targetTrackIdx === undefined ||
      secondaryTrackIdx === undefined ||
      targetTrackIdx < 0 ||
      targetTrackIdx >= 52 ||
      secondaryTrackIdx < 0 ||
      secondaryTrackIdx >= 52 ||
      targetTrackIdx === secondaryTrackIdx ||
      SAFE_TRACK_INDICES.has(targetTrackIdx) ||
      SAFE_TRACK_INDICES.has(secondaryTrackIdx)
    ) {
      return {
        applied: false,
        nextTokens: tokens,
        nextNoMercy: noMercyState,
        message: 'Pick two distinct non-safe track squares for Start & End portals!',
      };
    }
    const holes = [...(nextNoMercy.wormholes || [])];
    if (holes.length >= MAX_WORMHOLES) holes.shift();
    holes.push({
      id: `wh_${targetTrackIdx}_${secondaryTrackIdx}_${nowMs}`,
      entryIdx: targetTrackIdx,
      exitIdx: secondaryTrackIdx,
      ownerColor: actorColor,
      turnsRemaining: WORMHOLE_DEFAULT_TURNS,
    });
    nextNoMercy.wormholes = holes;
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      trackIndices: [targetTrackIdx, secondaryTrackIdx],
      outcomeTag: 'WORMHOLE OPEN!',
    };
    message = `${actorName} tore open a Wormhole Rift (${WORMHOLE_DEFAULT_TURNS} turns — warps on crossing)!`;
  } else if (powerId === 'pick_power') {
    const baseEnabled =
      config.enabledPowers && config.enabledPowers.length > 0
        ? config.enabledPowers
        : ALL_NO_MERCY_POWER_IDS;
    const validPool = baseEnabled.filter((id) => id !== 'pick_power');
    const finalPool =
      validPool.length > 0 ? validPool : ALL_NO_MERCY_POWER_IDS.filter((id) => id !== 'pick_power');
    if (!chosenPowerId || chosenPowerId === 'pick_power' || !finalPool.includes(chosenPowerId)) {
      return {
        applied: false,
        nextTokens: tokens,
        nextNoMercy: noMercyState,
        message: 'Pick a power from the Power Vault!',
      };
    }
    nextNoMercy.heldPowers[actorColor].push(chosenPowerId);
    const chosenDef = getNoMercyPowerDef(chosenPowerId);
    fxEvent = {
      id: nowMs,
      powerId,
      actorColor,
      targetColor: actorColor,
      trackIndices: [],
      outcomeTag: `+${chosenDef.shortName.toUpperCase()}`,
    };
    message = `${actorName} summoned ${chosenDef.name} from the Power Vault!`;
  }

  nextNoMercy.lastFx = fxEvent;

  let survivorWinner: RoomSeat | undefined;
  if (nextNoMercy.variant === 'battle_royale') {
    survivorWinner = getBattleRoyaleSurvivorWinner(seats, nextNoMercy, effectiveTeam);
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
  nowMs = Date.now(),
  teamMode = false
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

  const survivorWinner = getBattleRoyaleSurvivorWinner(
    seats,
    nextNoMercy,
    isEffectiveTeamMatch(seats, teamMode)
  );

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
  botColor: PlayerColor,
  config?: NoMercyConfig,
  teamMode = false,
  controlColor?: PlayerColor
): Omit<ActivatePowerParams, 'tokens' | 'seats' | 'config' | 'noMercyState' | 'actorColor' | 'actorName'> | null {
  const held = state.heldPowers[botColor] || [];
  if (held.length === 0) return null;
  // Don't spam every single turn; ~58% chance when holding powers
  if (Math.random() > 0.58) return null;

  const effectiveTeam = isEffectiveTeamMatch(seats, teamMode);
  const pinColor: PlayerColor = controlColor || botColor;

  const exposedEnemies: Array<{ color: PlayerColor; tokenIdx: number; pos: number; gIdx: number }> = [];
  ALL_COLORS.forEach((c) => {
    if (areTeammates(botColor, c, effectiveTeam) || state.eliminated[c]) return;
    (tokens[c] || []).forEach((pos, idx) => {
      const g = getGlobalTrackIndex(c, pos);
      if (g !== null && !SAFE_TRACK_INDICES.has(g)) {
        exposedEnemies.push({ color: c, tokenIdx: idx, pos, gIdx: g });
      }
    });
  });
  exposedEnemies.sort((a, b) => b.pos - a.pos);

  const ownOuter: Array<{ tokenIdx: number; pos: number; gIdx: number }> = [];
  (tokens[pinColor] || []).forEach((pos, idx) => {
    const g = getGlobalTrackIndex(pinColor, pos);
    if (g !== null) ownOuter.push({ tokenIdx: idx, pos, gIdx: g });
  });
  ownOuter.sort((a, b) => a.pos - b.pos); // lagging pin first

  for (const powerId of held) {
    if (powerId === 'cleanse_purge' && (state.frozenTurns[botColor] || 0) > 0) {
      return { powerId };
    }
    if (powerId === 'pick_power') {
      const pool: NoMercyPowerId[] = (
        config
          ? getPowerPoolForSeat(config, state, botColor)
          : ALL_NO_MERCY_POWER_IDS
      ).filter((id) => id !== 'pick_power');
      const preferred: NoMercyPowerId[] =
        exposedEnemies.length > 0
          ? [
              'instant_kill',
              'landmine_trap',
              'cluster_grenade',
              'wormhole_portal',
              'pin_swap',
              'lucky_six',
              'dont_follow',
              'iron_shield',
            ]
          : [
              'lucky_six',
              'wormhole_portal',
              'dont_follow',
              'dodge_evade',
              'iron_shield',
              'nitro_boost',
              'freeze_all',
            ];
      const availablePreferred = preferred.filter((id) => pool.includes(id));
      const pick =
        availablePreferred.length > 0
          ? availablePreferred[Math.floor(Math.random() * Math.min(4, availablePreferred.length))]
          : pool[0];
      if (pick) return { powerId, chosenPowerId: pick };
    }
    if (powerId === 'lucky_six' && !state.luckySix?.[botColor]) {
      return { powerId };
    }
    if ((powerId === 'instant_kill' || powerId === 'knockback_5') && exposedEnemies.length > 0) {
      const target = exposedEnemies[0];
      return { powerId, targetColor: target.color, targetTokenIdx: target.tokenIdx };
    }
    if (powerId === 'cluster_grenade' && exposedEnemies.length > 0) {
      return { powerId, targetTrackIdx: exposedEnemies[0].gIdx };
    }
    if (powerId === 'landmine_trap' && exposedEnemies.length > 0) {
      const mineSpot = (exposedEnemies[0].gIdx + 3) % 52;
      if (
        !SAFE_TRACK_INDICES.has(mineSpot) &&
        !(state.landmines || []).some((m) => m.trackIdx === mineSpot)
      ) {
        return { powerId, targetTrackIdx: mineSpot };
      }
    }
    if (powerId === 'lightning_strike' && exposedEnemies.length > 0) {
      return { powerId };
    }
    if (powerId === 'dont_follow' && ownOuter.length > 0) {
      const leadPin = ownOuter[ownOuter.length - 1];
      const alreadyGuarded = (state.trailGuards || []).some(
        (tg) => tg.ownerColor === botColor && tg.tokenIdx === leadPin.tokenIdx
      );
      if (!alreadyGuarded) {
        return { powerId, ownTokenIdx: leadPin.tokenIdx };
      }
    }
    if (powerId === 'wormhole_portal' && ownOuter.length > 0) {
      const lagging = ownOuter[0];
      const startG = (lagging.gIdx + 3) % 52;
      const endG = (lagging.gIdx + 17) % 52;
      if (
        startG !== endG &&
        !SAFE_TRACK_INDICES.has(startG) &&
        !SAFE_TRACK_INDICES.has(endG)
      ) {
        return { powerId, targetTrackIdx: startG, secondaryTrackIdx: endG };
      }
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
