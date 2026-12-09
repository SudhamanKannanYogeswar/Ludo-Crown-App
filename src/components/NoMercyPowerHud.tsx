import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftCircle,
  ArrowLeftRight,
  Bomb,
  BrickWall,
  Crosshair,
  Crown,
  Flame,
  Ghost,
  HelpCircle,
  RefreshCw,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import {
  ALL_NO_MERCY_POWER_IDS,
  getNoMercyPowerDef,
  NO_MERCY_CATEGORY_META,
} from '../data/noMercyCatalog';
import {
  NoMercyPowerId,
  NoMercyRoomState,
  PlayerColor,
  RoomSeat,
  TokenPositions,
} from '../types';

export interface ActivePowerTargeting {
  powerId: NoMercyPowerId;
  stage: 'pick_enemy_pin' | 'pick_own_pin' | 'pick_track_tile';
  ownTokenIdx?: number;
}

interface NoMercyPowerDockProps {
  noMercyState: NoMercyRoomState;
  actorColor: PlayerColor;
  seats?: RoomSeat[];
  canCastNow: boolean;
  targeting: ActivePowerTargeting | null;
  tokens?: TokenPositions;
  newlyAcquiredPower?: { powerId: NoMercyPowerId; key: number } | null;
  onSelectPower: (powerId: NoMercyPowerId) => void;
  onCancelTarget: () => void;
}

const POWER_COUNTER_INFO: Record<
  NoMercyPowerId,
  { counter: string; safeStar: string }
> = {
  instant_kill: { counter: 'Blocked by Shield / Dodge', safeStar: 'Pierces ★' },
  cluster_grenade: { counter: 'Blocked by Shield / Dodge', safeStar: 'Safe ★ protects' },
  knockback_5: { counter: 'Blocked by Shield / Dodge', safeStar: 'Pierces ★' },
  lightning_strike: { counter: 'Blocked by Shield / Dodge', safeStar: 'Safe ★ protects' },
  iron_shield: { counter: 'Blocks 1 capture, strike, swap or freeze', safeStar: 'Self buff' },
  dodge_evade: { counter: 'Evades 1 capture, strike, swap or freeze', safeStar: 'Self buff' },
  blocker_wall: { counter: 'Blocks enemy path for 4 turns', safeStar: 'Non-★ tiles' },
  cleanse_purge: { counter: 'Instantly thaws Ice + grants +1 Shield', safeStar: 'Usable frozen' },
  freeze_all: { counter: 'Resisted by Shield / Dodge · Thawed by Cleanse', safeStar: '1-turn cap' },
  reverse_turn: { counter: 'Flips CW ↔ CCW (Skips foe in 2P)', safeStar: 'Global' },
  pin_swap: { counter: 'Blocked by Shield / Dodge', safeStar: 'Pierces ★' },
  nitro_boost: { counter: 'Adds +4 steps to next roll (blocked by Walls)', safeStar: 'Next roll' },
};

const COUNTER_MATRIX = [
  {
    attack: 'Sniper / Bomb / Lightning / Push -5',
    defense: 'Iron Shield or Shadow Dodge (absorbs 1 hit)',
    tone: 'bg-[#FFF1F2] border-[#FDA4AF]',
  },
  {
    attack: 'Cryo Freeze (Freezes enemies 1 turn)',
    defense: 'Iron Shield / Dodge resists · Cryo Cleanse thaws + Shields',
    tone: 'bg-[#ECFEFF] border-[#67E8F9]',
  },
  {
    attack: 'Quantum Pin Swap',
    defense: 'Iron Shield or Shadow Dodge blocks the swap',
    tone: 'bg-[#FAF5FF] border-[#D8B4FE]',
  },
  {
    attack: 'Nitro +4 / High-Roll Rush',
    defense: 'Barricade Wall blocks path · Shockwave -5 shoves back',
    tone: 'bg-[#FFFBEB] border-[#FCD34D]',
  },
];

export function NoMercyPowerIcon({
  powerId,
  className = 'h-4 w-4',
}: {
  powerId: NoMercyPowerId;
  className?: string;
}) {
  switch (powerId) {
    case 'instant_kill':
      return <Crosshair className={className} />;
    case 'cluster_grenade':
      return <Bomb className={className} />;
    case 'knockback_5':
      return <ArrowLeftCircle className={className} />;
    case 'lightning_strike':
      return <Zap className={className} />;
    case 'iron_shield':
      return <Shield className={className} />;
    case 'dodge_evade':
      return <Ghost className={className} />;
    case 'blocker_wall':
      return <BrickWall className={className} />;
    case 'cleanse_purge':
      return <Sparkles className={className} />;
    case 'freeze_all':
      return <Snowflake className={className} />;
    case 'reverse_turn':
      return <RefreshCw className={className} />;
    case 'pin_swap':
      return <ArrowLeftRight className={className} />;
    case 'nitro_boost':
      return <Flame className={className} />;
  }
}

export function NoMercyPowerDock({
  noMercyState,
  actorColor,
  seats = [],
  canCastNow,
  targeting,
  tokens,
  newlyAcquiredPower,
  onSelectPower,
  onCancelTarget,
}: NoMercyPowerDockProps) {
  const held = noMercyState?.heldPowers?.[actorColor] || [];
  const frozen = noMercyState?.frozenTurns?.[actorColor] || 0;
  const nitro = noMercyState?.nitroBonus?.[actorColor] || 0;
  const shields = noMercyState?.shields?.[actorColor] || 0;
  const dodges = noMercyState?.dodges?.[actorColor] || 0;

  const [inspectedPowerId, setInspectedPowerId] = useState<NoMercyPowerId | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<'all' | 'attack' | 'defense' | 'control' | 'counters'>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);

  useEffect(() => {
    if (noMercyState?.variant !== 'chase_leader' || noMercyState?.leaderPhaseActive) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [noMercyState?.variant, noMercyState?.leaderPhaseActive]);

  const remainingMs = Math.max(
    0,
    (noMercyState?.startedAtMs || 0) + (noMercyState?.chaseDurationMs || 0) - nowMs
  );
  const mins = Math.floor(remainingMs / 60000);
  const secs = Math.floor((remainingMs % 60000) / 1000);
  const countdownText = `${mins}:${secs.toString().padStart(2, '0')}`;

  const aliveCount = seats.filter((s) => !s.forfeited && !noMercyState?.eliminated?.[s.color]).length;
  const isReversed = noMercyState?.turnDirection === -1;

  const allPowerDefs = useMemo(
    () => ALL_NO_MERCY_POWER_IDS.map((id) => getNoMercyPowerDef(id)),
    []
  );

  const filteredPowers = useMemo(() => {
    if (guideTab === 'all') return allPowerDefs;
    if (guideTab === 'attack') return allPowerDefs.filter((p) => p.category === 'attack');
    if (guideTab === 'defense') return allPowerDefs.filter((p) => p.category === 'defense');
    if (guideTab === 'control') {
      return allPowerDefs.filter((p) => p.category === 'control' || p.category === 'utility');
    }
    return [];
  }, [guideTab, allPowerDefs]);

  // Smart Turn Hint: gently pulse the highest-value tactical power when it is your turn
  const recommendedPowerId = useMemo<NoMercyPowerId | null>(() => {
    if (!canCastNow || held.length === 0) return null;

    if (frozen > 0) {
      return held.includes('cleanse_purge') ? 'cleanse_purge' : null;
    }

    const ownSteps = tokens?.[actorColor] || [];
    const hasOwnNearHome = ownSteps.some((s) => s >= 34 && s <= 50);
    const hasOwnOnOuter = ownSteps.some((s) => s >= 0 && s <= 50);

    const enemySteps: number[] = [];
    if (tokens) {
      (['red', 'green', 'yellow', 'blue'] as PlayerColor[]).forEach((c) => {
        if (c === actorColor || noMercyState?.eliminated?.[c]) return;
        (tokens[c] || []).forEach((s) => {
          if (s >= 0 && s <= 50) enemySteps.push(s);
        });
      });
    }
    const maxEnemyStep = enemySteps.length > 0 ? Math.max(...enemySteps) : -1;

    if (hasOwnNearHome && nitro === 0 && held.includes('nitro_boost')) {
      return 'nitro_boost';
    }
    if (maxEnemyStep >= 28) {
      for (const atk of ['instant_kill', 'cluster_grenade', 'knockback_5', 'lightning_strike'] as NoMercyPowerId[]) {
        if (held.includes(atk)) return atk;
      }
    }
    if (hasOwnOnOuter && shields === 0 && dodges === 0) {
      if (held.includes('iron_shield')) return 'iron_shield';
      if (held.includes('dodge_evade')) return 'dodge_evade';
    }
    if (hasOwnOnOuter && nitro === 0 && held.includes('nitro_boost')) {
      return 'nitro_boost';
    }
    return null;
  }, [canCastNow, held, frozen, tokens, actorColor, noMercyState?.eliminated, nitro, shields, dodges]);

  const startLongPress = (powerId: NoMercyPowerId) => {
    longPressTriggeredRef.current = false;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setInspectedPowerId(powerId);
    }, 440);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  const inspectedDef = inspectedPowerId ? getNoMercyPowerDef(inspectedPowerId) : null;
  const inspectedMeta = inspectedPowerId ? POWER_COUNTER_INFO[inspectedPowerId] : null;
  const acquiredDef = newlyAcquiredPower ? getNoMercyPowerDef(newlyAcquiredPower.powerId) : null;
  const acquiredSlotIdx = newlyAcquiredPower
    ? held.lastIndexOf(newlyAcquiredPower.powerId)
    : -1;

  return (
    <>
      <div className="relative bg-white/95 border-2 border-[#111827] shadow-[0_2px_0_#111827] rounded-xl px-1.5 py-1 text-[#111827]">
        {/* Non-Blocking Animated Power Acquisition Flourish (Zero Dialog Box!) */}
        {newlyAcquiredPower && acquiredDef && !inspectedDef && (
          <div
            key={newlyAcquiredPower.key}
            aria-live="polite"
            className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-40 w-[min(100%,286px)]"
          >
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#FFFBEB] via-white to-[#FEF9C3] border-2 border-[#111827] shadow-[0_4px_0_#111827,0_10px_24px_rgba(245,158,11,0.34)] px-2.5 py-2 animate-nm-equip-flourish">
              {/* Sweeping golden light sheen */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/2 bg-gradient-to-r from-transparent via-[#FEF08A]/85 to-transparent animate-nm-slot-sheen"
              />
              <div className="relative flex items-center gap-2.5">
                {/* Rotating sunburst halo behind power emblem */}
                <div className="relative shrink-0">
                  <span
                    aria-hidden="true"
                    className="absolute -inset-1.5 rounded-xl bg-[#FACC15]/50 blur-[2px] animate-nm-slot-ring"
                  />
                  <div
                    className={`relative w-9 h-9 rounded-xl border-2 border-[#111827] bg-gradient-to-br ${acquiredDef.bgGradient} text-white flex items-center justify-center shadow-[0_2px_0_#111827]`}
                  >
                    <NoMercyPowerIcon powerId={acquiredDef.id} className="w-4.5 h-4.5" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-[#D97706] shrink-0" />
                    <span className="font-display text-xs font-black text-[#111827] truncate">
                      {acquiredDef.name}
                    </span>
                    <span className="text-[9px] font-display font-extrabold text-[#B45309] shrink-0">
                      Equipped
                    </span>
                  </div>
                  <p className="text-[10px] font-semibold text-[#475569] leading-tight line-clamp-1 mt-0.5">
                    {acquiredDef.description}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Long-press / Right-click Floating Quick Tooltip */}
        {inspectedDef && inspectedMeta && (
          <div
            role="tooltip"
            onClick={() => setInspectedPowerId(null)}
            className="absolute bottom-full left-0 right-0 mb-1.5 z-40 rounded-2xl bg-[#FFFDF5] border-2 border-[#111827] shadow-[0_4px_0_#111827] px-2.5 py-2 animate-pop-in cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg border border-[#111827] bg-gradient-to-br ${inspectedDef.bgGradient} text-white flex items-center justify-center shrink-0`}
                >
                  <NoMercyPowerIcon powerId={inspectedDef.id} className="w-3.5 h-3.5" />
                </span>
                <span className="font-display text-xs font-black text-[#111827] truncate">
                  {inspectedDef.name}
                </span>
              </div>
              <span className="px-1.5 py-0.5 rounded bg-[#FEF08A] border border-[#111827] text-[9px] font-black text-[#111827] shrink-0">
                {inspectedMeta.safeStar}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-[#334155] mt-1 leading-snug">
              {inspectedDef.description}
            </p>
            <p className="text-[10px] font-extrabold text-[#1D4ED8] mt-0.5">
              {inspectedMeta.counter}
            </p>
          </div>
        )}

        {targeting ? (
          <div className="flex min-h-[32px] items-center justify-between gap-2 rounded-lg border border-[#111827] bg-[#FEF9C3] px-2 py-0.5">
            <div className="min-w-0 flex items-center gap-1.5">
              <span className="text-[10px] font-display font-black uppercase text-[#B45309] shrink-0">
                {getNoMercyPowerDef(targeting.powerId).shortName}:
              </span>
              <span className="truncate text-[11px] font-extrabold text-[#111827]">
                {targeting.stage === 'pick_own_pin'
                  ? 'Tap YOUR track pin'
                  : targeting.stage === 'pick_enemy_pin'
                    ? 'Tap ENEMY track pin'
                    : 'Tap highlighted tile'}
              </span>
            </div>
            <button
              type="button"
              onClick={onCancelTarget}
              className="flex min-h-[26px] shrink-0 items-center gap-0.5 rounded-lg border-2 border-[#111827] bg-white px-2 text-[10px] font-display font-extrabold text-[#111827] hover:bg-[#FEE2E2] cursor-pointer"
            >
              <X className="h-3 w-3" />
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 min-h-[32px]">
            {/* Compact Turn Direction Pill (CW / CCW) */}
            <span
              className={`shrink-0 inline-flex items-center gap-0.5 rounded-lg border px-1.5 h-[30px] text-[9px] font-display font-black whitespace-nowrap leading-none ${
                isReversed
                  ? 'border-[#9333EA] bg-[#F3E8FF] text-[#6B21A8]'
                  : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]'
              }`}
              title={`Turn order: ${isReversed ? 'Counter-Clockwise' : 'Clockwise'}`}
            >
              <RefreshCw className={`h-2.5 w-2.5 ${isReversed ? '-scale-x-100' : ''}`} />
              {isReversed ? 'CCW' : 'CW'}
            </span>

            {/* Mode-Specific Compact Status (only for Royale or Chase) */}
            {noMercyState.variant === 'battle_royale' && seats.length > 0 && (
              <span
                className="shrink-0 inline-flex items-center gap-0.5 rounded-lg border border-[#FB7185] bg-[#FFF1F2] px-1.5 h-[30px] text-[9px] font-display font-black text-[#BE123C] tabular-nums leading-none"
                title="Survivors remaining"
              >
                <Skull className="h-2.5 w-2.5" />
                {aliveCount}/{seats.length}
              </span>
            )}
            {noMercyState.variant === 'chase_leader' && (
              <span
                className="shrink-0 inline-flex items-center gap-0.5 rounded-lg border border-[#F59E0B] bg-[#FEF9C3] px-1.5 h-[30px] text-[9px] font-display font-black text-[#92400E] tabular-nums leading-none"
                title={noMercyState.leaderPhaseActive ? 'Hunt the Leader!' : 'Chase phase countdown'}
              >
                {noMercyState.leaderPhaseActive ? (
                  <>
                    <Crown className="h-2.5 w-2.5 text-[#D97706]" />
                    {noMercyState.leaderColor === actorColor ? 'DEF' : 'HUNT'}
                  </>
                ) : (
                  <>
                    <Timer className="h-2.5 w-2.5" />
                    {countdownText}
                  </>
                )}
              </span>
            )}

            {/* Active Self-Buffs */}
            {nitro > 0 && (
              <span className="shrink-0 inline-flex items-center gap-0.5 rounded-md bg-[#FEF3C7] border border-[#F59E0B] px-1 py-0.5 text-[9px] font-display font-black text-[#B45309] leading-none">
                <Flame className="h-2.5 w-2.5" />+{nitro}
              </span>
            )}
            {frozen > 0 && (
              <span className="shrink-0 inline-flex items-center gap-0.5 rounded-md bg-[#CFFAFE] border border-[#06B6D4] px-1 py-0.5 text-[9px] font-display font-black text-[#0E7490] leading-none">
                <Snowflake className="h-2.5 w-2.5" />
                ICE
              </span>
            )}

            {/* Inline Power Slots */}
            {held.length === 0 ? (
              <div className="flex-1 min-w-0 flex items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-2 h-[30px] text-[10px] font-bold text-[#64748B] truncate">
                Hit <span className="mx-1 text-[#B45309] font-black">? Crates</span> (0/3)
              </div>
            ) : (
              <div className="flex-1 min-w-0 grid grid-cols-3 gap-1">
                {held.map((powerId, idx) => {
                  const def = getNoMercyPowerDef(powerId);
                  const cat = NO_MERCY_CATEGORY_META[def.category];
                  const allowedWhenFrozen = powerId === 'cleanse_purge';
                  const usable = canCastNow && (frozen === 0 || allowedWhenFrozen);
                  const isHinted = usable && recommendedPowerId === powerId;
                  const isNewlyEquipped =
                    Boolean(newlyAcquiredPower) && idx === acquiredSlotIdx;
                  return (
                    <button
                      key={`${powerId}_${idx}_${isNewlyEquipped ? newlyAcquiredPower?.key : 0}`}
                      type="button"
                      disabled={!usable}
                      onPointerDown={() => startLongPress(powerId)}
                      onPointerUp={cancelLongPress}
                      onPointerLeave={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setInspectedPowerId((prev) => (prev === powerId ? null : powerId));
                      }}
                      onClick={() => {
                        if (longPressTriggeredRef.current) {
                          longPressTriggeredRef.current = false;
                          return;
                        }
                        setInspectedPowerId(null);
                        onSelectPower(powerId);
                      }}
                      title={`${def.name}: ${def.description} (Hold for tooltip)`}
                      className={`relative overflow-hidden flex h-[30px] items-center justify-between gap-1 rounded-lg border-2 px-1.5 text-left transition-all ${
                        usable
                          ? `bg-gradient-to-br ${def.bgGradient} border-[#111827] text-white shadow-[0_2px_0_#111827] active:translate-y-0.5 cursor-pointer ${
                              isHinted ? 'animate-nm-hint-pulse ring-2 ring-[#FACC15]' : ''
                            }`
                          : isNewlyEquipped
                            ? `bg-gradient-to-br ${def.bgGradient} border-[#111827] text-white opacity-95 cursor-not-allowed`
                            : 'border-[#CBD5E1] bg-[#F1F5F9] text-[#64748B] cursor-not-allowed'
                      } ${isNewlyEquipped ? 'animate-nm-slot-acquire ring-2 ring-[#FACC15]' : ''}`}
                    >
                      {isNewlyEquipped && (
                        <>
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-lg border-2 border-[#FEF08A] animate-nm-slot-ring"
                          />
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 -left-1/2 w-2/3 bg-gradient-to-r from-transparent via-white/75 to-transparent animate-nm-slot-sheen"
                          />
                        </>
                      )}
                      {isHinted && !isNewlyEquipped && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#FACC15] border border-[#111827]"
                        />
                      )}
                      <div className="relative flex items-center gap-1 min-w-0">
                        <NoMercyPowerIcon powerId={powerId} className="h-3 w-3 shrink-0" />
                        <span className="truncate text-[10px] font-display font-extrabold leading-none">
                          {def.shortName}
                        </span>
                      </div>
                      <span
                        className={`relative hidden sm:inline-block rounded px-1 py-0.5 text-[7px] font-black uppercase leading-none shrink-0 ${
                          usable || isNewlyEquipped ? 'bg-black/25 text-white' : 'bg-[#E2E8F0] text-[#475569]'
                        }`}
                      >
                        {cat.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Compact Power & Counter Cheat Sheet Trigger */}
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="Open No Mercy powers and counters guide"
              title="Powers & Counters Guide (or long-press any power)"
              className="w-[30px] h-[30px] rounded-lg bg-[#FEF08A] hover:bg-[#FACC15] border-2 border-[#111827] text-[#111827] flex items-center justify-center cursor-pointer transition-transform active:scale-95 shrink-0"
            >
              <HelpCircle className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
          </div>
        )}
      </div>

      {/* Visual Mid-Match Cheat Sheet Modal (Zero Navigation Disruption) */}
      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="No Mercy Powers and Counters Guide"
          onClick={() => setGuideOpen(false)}
          className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex items-center justify-center p-3 animate-pop-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[82dvh] flex flex-col rounded-3xl bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] overflow-hidden text-[#111827]"
          >
            <div className="shrink-0 px-4 py-3 bg-gradient-to-r from-[#FEF9C3] via-[#FFFBEB] to-[#FFE4E6] border-b-2 border-[#111827] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-xl bg-[#E11D48] border-2 border-[#111827] text-white flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4 fill-[#FEF08A] text-[#FEF08A]" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-black text-[#111827] leading-tight">
                    Powers &amp; Counters Guide
                  </h2>
                  <p className="text-[10px] font-bold text-[#475569] truncate">
                    Tip: Long-press any held power card for quick details
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close guide"
                className="w-8 h-8 rounded-xl bg-white border-2 border-[#111827] flex items-center justify-center cursor-pointer hover:bg-[#F1F5F9] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter Tabs */}
            <div className="shrink-0 px-3 pt-2.5 pb-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-[#E2E8F0]">
              {(
                [
                  { id: 'all', label: 'All (12)' },
                  { id: 'attack', label: 'Attack' },
                  { id: 'defense', label: 'Defense' },
                  { id: 'control', label: 'Control' },
                  { id: 'counters', label: 'Counters' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGuideTab(tab.id)}
                  className={`px-2.5 py-1 rounded-lg font-display text-[11px] font-extrabold whitespace-nowrap cursor-pointer border transition ${
                    guideTab === tab.id
                      ? 'bg-[#1D4ED8] text-white border-[#111827]'
                      : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Scrollable Guide Body */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 no-scrollbar">
              {guideTab === 'counters' ? (
                <div className="space-y-2">
                  {COUNTER_MATRIX.map((row, idx) => (
                    <div key={idx} className={`rounded-2xl border-2 p-2.5 ${row.tone}`}>
                      <div className="text-[10px] font-display font-black uppercase tracking-wider text-[#BE123C]">
                        Threat: {row.attack}
                      </div>
                      <div className="text-xs font-extrabold text-[#111827] mt-1">
                        Counter: {row.defense}
                      </div>
                    </div>
                  ))}
                  <div className="rounded-2xl border-2 border-[#CBD5E1] bg-[#F8FAFC] p-2.5 text-[11px] font-bold text-[#334155]">
                    Safe Stars (★) block normal captures, Cluster Bombs, and Sky Lightning. Orbital Strike, Shockwave -5, and Quantum Swap pierce Safe Stars unless you hold Shield or Dodge.
                  </div>
                </div>
              ) : (
                filteredPowers.map((power) => {
                  const cat = NO_MERCY_CATEGORY_META[power.category];
                  const meta = POWER_COUNTER_INFO[power.id];
                  return (
                    <div
                      key={power.id}
                      className="rounded-2xl border-2 border-[#E2E8F0] bg-[#F8FAFC] p-2 flex items-start gap-2.5"
                    >
                      <div
                        className={`w-9 h-9 rounded-xl border-2 border-[#111827] bg-gradient-to-br ${power.bgGradient} text-white flex items-center justify-center shrink-0 shadow-[0_2px_0_#111827]`}
                      >
                        <NoMercyPowerIcon powerId={power.id} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <span className="font-display text-xs font-black text-[#111827]">
                            {power.name}
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-white border border-[#CBD5E1] text-[9px] font-display font-extrabold text-[#334155]">
                              {cat.shortLabel}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-[#FEF9C3] border border-[#F59E0B] text-[9px] font-bold text-[#92400E]">
                              {meta.safeStar}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] font-semibold text-[#334155] leading-snug mt-0.5">
                          {power.description}
                        </p>
                        <p className="text-[10px] font-extrabold text-[#1D4ED8] mt-0.5">
                          {meta.counter}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
