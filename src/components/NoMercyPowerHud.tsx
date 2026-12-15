import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftCircle,
  ArrowLeftRight,
  Bomb,
  BrickWall,
  CircleDot,
  Crosshair,
  Crown,
  Dice6,
  Flame,
  Ghost,
  HelpCircle,
  Orbit,
  RefreshCw,
  Shield,
  ShieldOff,
  Skull,
  Snowflake,
  Sparkles,
  Timer,
  Wand2,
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

import { areTeammates, getGlobalTrackIndex, SAFE_TRACK_INDICES } from '../game/ludoEngine';

const PIN_CHIP_HEX: Record<PlayerColor, string> = {
  red: '#E11D48',
  green: '#16A34A',
  yellow: '#EAB308',
  blue: '#2563EB',
};

export interface ActivePowerTargeting {
  powerId: NoMercyPowerId;
  stage:
    | 'pick_enemy_pin'
    | 'pick_own_pin'
    | 'pick_track_tile'
    | 'pick_wormhole_start'
    | 'pick_wormhole_end'
    | 'pick_deck_power';
  ownTokenIdx?: number;
  wormholeStartIdx?: number;
}

interface NoMercyPowerDockProps {
  noMercyState: NoMercyRoomState;
  actorColor: PlayerColor;
  seats?: RoomSeat[];
  canCastNow: boolean;
  targeting: ActivePowerTargeting | null;
  tokens?: TokenPositions;
  enabledPowers?: NoMercyPowerId[];
  newlyAcquiredPower?: { powerId: NoMercyPowerId; key: number } | null;
  onSelectPower: (powerId: NoMercyPowerId) => void;
  onSelectPinTarget?: (color: PlayerColor, tokenIdx: number) => void;
  onPickDeckPower?: (chosenPowerId: NoMercyPowerId) => void;
  onCancelTarget: () => void;
  teamMode?: boolean;
  /** When true, CW/CCW & Royale/Chase telemetry live in the top match header so powers get full width */
  hideMatchTelemetry?: boolean;
  /** Optional external control for opening the Powers & Counters Guide from the top bar / Table Menu */
  externalGuideOpen?: boolean;
  onExternalGuideClose?: () => void;
  hideGuideTrigger?: boolean;
}

const POWER_COUNTER_INFO: Record<
  NoMercyPowerId,
  { counter: string; safeStar: string }
> = {
  instant_kill: { counter: 'Blocked by Shield / Dodge', safeStar: 'Safe ★ protects' },
  cluster_grenade: { counter: 'Blocked by Shield / Dodge · ±2 tile splash', safeStar: 'Safe ★ protects' },
  knockback_5: { counter: 'Chains into Landmines & Wormholes!', safeStar: 'Safe ★ protects' },
  lightning_strike: { counter: 'Blocked by Shield / Dodge · 2 bolts', safeStar: 'Safe ★ protects' },
  landmine_trap: { counter: 'Triggers when crossed OR landed on · Shield/Dodge blocks', safeStar: 'Pass-Through' },
  iron_shield: { counter: 'Holds ground & blocks 1 capture, strike, mine, swap or freeze', safeStar: 'Self buff' },
  dodge_evade: { counter: 'Evades 1 hit & ninja-sidesteps +2 steps forward!', safeStar: 'Dodge +2' },
  blocker_wall: { counter: 'Blocks enemy path (pass-through & landing) for 7 turns', safeStar: '7 Turns' },
  cleanse_purge: { counter: 'Instantly thaws Ice + grants +1 Shield', safeStar: 'Usable frozen' },
  dont_follow: { counter: 'Paints 3-tile trail immediately · Lasts 2 moves of that pin', safeStar: '2 Moves' },
  freeze_all: { counter: 'Resisted by Shield / Dodge · Thawed by Cleanse', safeStar: '1-turn cap' },
  reverse_turn: { counter: 'Flips CW ↔ CCW (Skips foe in 2P unless Shielded)', safeStar: 'Global' },
  pin_swap: { counter: 'Blocked by Shield / Dodge', safeStar: 'Safe ★ protects' },
  wormhole_portal: { counter: 'Triggers when crossed OR landed on (A ↔ B, 9 turns)', safeStar: 'Pass-Through' },
  nitro_boost: { counter: 'Adds +4 steps to next roll (needs pin on track)', safeStar: 'Next roll' },
  lucky_six: { counter: 'Guaranteed 6 — never triggers Triple-6 forfeit!', safeStar: 'Safe 6!' },
  pick_power: { counter: 'Choose any active power from the match Power Vault', safeStar: 'Wild Card' },
};

const COUNTER_MATRIX = [
  {
    attack: 'Strike / Grenade / Bolt / Push -5 / Pass-Through Landmine',
    defense: 'Iron Shield holds ground · Shadow Dodge evades & sidesteps +2 forward!',
    tone: 'bg-[#FFF1F2] border-[#FDA4AF]',
  },
  {
    attack: 'Cryo Freeze / 2P Reverse Skip',
    defense: 'Iron Shield / Dodge resists · Aegis Cleanse thaws + grants Shield',
    tone: 'bg-[#ECFEFF] border-[#67E8F9]',
  },
  {
    attack: 'Quantum Swap / Rival Chasers',
    defense: "Shield / Dodge blocks Swap · Don't Follow paints a 3-tile barrier behind your pin",
    tone: 'bg-[#FAF5FF] border-[#D8B4FE]',
  },
  {
    attack: 'Pass-Through Wormhole / Nitro +4 / Safe Lucky 6',
    defense: 'Cross ? Crates to loot powers · Push -5 chains rivals into Mines & Wormholes!',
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
    case 'landmine_trap':
      return <CircleDot className={className} />;
    case 'iron_shield':
      return <Shield className={className} />;
    case 'dodge_evade':
      return <Ghost className={className} />;
    case 'blocker_wall':
      return <BrickWall className={className} />;
    case 'cleanse_purge':
      return <Sparkles className={className} />;
    case 'dont_follow':
      return <ShieldOff className={className} />;
    case 'freeze_all':
      return <Snowflake className={className} />;
    case 'reverse_turn':
      return <RefreshCw className={className} />;
    case 'pin_swap':
      return <ArrowLeftRight className={className} />;
    case 'wormhole_portal':
      return <Orbit className={className} />;
    case 'nitro_boost':
      return <Flame className={className} />;
    case 'lucky_six':
      return <Dice6 className={className} />;
    case 'pick_power':
      return <Wand2 className={className} />;
  }
}

export function NoMercyPowerDock({
  noMercyState,
  actorColor,
  seats = [],
  canCastNow,
  targeting,
  tokens,
  enabledPowers,
  newlyAcquiredPower,
  onSelectPower,
  onSelectPinTarget,
  onPickDeckPower,
  onCancelTarget,
  teamMode = false,
  hideMatchTelemetry = false,
  externalGuideOpen = false,
  onExternalGuideClose,
  hideGuideTrigger = false,
}: NoMercyPowerDockProps) {
  const held = noMercyState?.heldPowers?.[actorColor] || [];
  const frozen = noMercyState?.frozenTurns?.[actorColor] || 0;
  const nitro = noMercyState?.nitroBonus?.[actorColor] || 0;
  const shields = noMercyState?.shields?.[actorColor] || 0;
  const dodges = noMercyState?.dodges?.[actorColor] || 0;
  const luckySixPrimed = Boolean(noMercyState?.luckySix?.[actorColor]);
  const myActiveTrails = (noMercyState?.trailGuards || []).filter(
    (tg) => tg.ownerColor === actorColor
  );

  const [inspectedPowerId, setInspectedPowerId] = useState<NoMercyPowerId | null>(null);
  const [internalGuideOpen, setInternalGuideOpen] = useState(false);
  const guideOpen = internalGuideOpen || externalGuideOpen;
  const closeGuide = () => {
    setInternalGuideOpen(false);
    onExternalGuideClose?.();
  };
  const [guideTab, setGuideTab] = useState<'all' | 'attack' | 'defense' | 'control' | 'utility' | 'counters'>('all');
  const [vaultTab, setVaultTab] = useState<'all' | 'attack' | 'defense' | 'control' | 'utility'>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);

  useEffect(() => {
    if (hideMatchTelemetry || noMercyState?.variant !== 'chase_leader' || noMercyState?.leaderPhaseActive) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hideMatchTelemetry, noMercyState?.variant, noMercyState?.leaderPhaseActive]);

  useEffect(() => {
    if (!guideOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInternalGuideOpen(false);
        onExternalGuideClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guideOpen, onExternalGuideClose]);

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
    if (guideTab === 'control') return allPowerDefs.filter((p) => p.category === 'control');
    if (guideTab === 'utility') return allPowerDefs.filter((p) => p.category === 'utility');
    return [];
  }, [guideTab, allPowerDefs]);

  // Quick 1-tap target pin chips so crowded pins on small mobile screens are ALWAYS effortless to select
  const quickPinTargets = useMemo(() => {
    if (!targeting || !tokens) return [];
    if (targeting.stage !== 'pick_own_pin' && targeting.stage !== 'pick_enemy_pin') return [];
    const list: Array<{
      color: PlayerColor;
      tokenIdx: number;
      label: string;
      hasShield: boolean;
      hasDodge: boolean;
    }> = [];

    if (targeting.stage === 'pick_own_pin') {
      (tokens[actorColor] || []).forEach((step, idx) => {
        if (step >= 0 && step <= 50) {
          list.push({
            color: actorColor,
            tokenIdx: idx,
            label: `Your #${idx + 1}`,
            hasShield: false,
            hasDodge: false,
          });
        }
      });
      return list;
    }

    const ownSwapG =
      targeting.powerId === 'pin_swap' && targeting.ownTokenIdx !== undefined
        ? getGlobalTrackIndex(actorColor, tokens[actorColor]?.[targeting.ownTokenIdx] ?? -1)
        : null;

    const colors: PlayerColor[] =
      seats.length > 0 ? seats.map((s) => s.color) : ['red', 'green', 'yellow', 'blue'];
    colors.forEach((c) => {
      if (areTeammates(actorColor, c, teamMode) || noMercyState?.eliminated?.[c]) return;
      const seatLabel =
        seats.find((s) => s.color === c)?.name.replace(/\s*\(Bot\)\s*/i, '').split(' ')[0] ||
        c.charAt(0).toUpperCase() + c.slice(1);
      const hasShield = (noMercyState?.shields?.[c] || 0) > 0;
      const hasDodge = (noMercyState?.dodges?.[c] || 0) > 0;
      (tokens[c] || []).forEach((step, idx) => {
        if (step < 0 || step > 50) return;
        const gIdx = getGlobalTrackIndex(c, step);
        if (gIdx === null || SAFE_TRACK_INDICES.has(gIdx)) return;
        if (ownSwapG !== null && ownSwapG === gIdx) return;
        list.push({
          color: c,
          tokenIdx: idx,
          label: `${seatLabel} #${idx + 1}`,
          hasShield,
          hasDodge,
        });
      });
    });
    return list;
  }, [targeting, tokens, actorColor, seats, noMercyState, teamMode]);

  // Live readiness state so players can see at a glance which held powers have valid targets right now
  const boardReadiness = useMemo(() => {
    const ownSteps = tokens?.[actorColor] || [];
    const hasOwnOnOuter = ownSteps.some((s) => s >= 0 && s <= 50);
    const hasOwnAnyTrack = ownSteps.some((s) => s >= 0 && s < 56);
    const hasOwnNearHome = ownSteps.some((s) => s >= 34 && s <= 50);
    let maxExposedEnemyStep = -1;
    let hasExposedEnemy = false;
    if (tokens) {
      (['red', 'green', 'yellow', 'blue'] as PlayerColor[]).forEach((c) => {
        if (areTeammates(actorColor, c, teamMode) || noMercyState?.eliminated?.[c]) return;
        (tokens[c] || []).forEach((s) => {
          const g = getGlobalTrackIndex(c, s);
          if (g !== null && !SAFE_TRACK_INDICES.has(g)) {
            hasExposedEnemy = true;
            if (s > maxExposedEnemyStep) maxExposedEnemyStep = s;
          }
        });
      });
    }
    return { hasOwnOnOuter, hasOwnAnyTrack, hasOwnNearHome, hasExposedEnemy, maxExposedEnemyStep };
  }, [tokens, actorColor, noMercyState?.eliminated, teamMode]);

  const isPowerReadyNow = (powerId: NoMercyPowerId): boolean => {
    if (powerId === 'lucky_six') return !luckySixPrimed;
    if (powerId === 'nitro_boost') return nitro === 0 && (boardReadiness.hasOwnAnyTrack || luckySixPrimed);
    if (
      powerId === 'instant_kill' ||
      powerId === 'knockback_5' ||
      powerId === 'cluster_grenade' ||
      powerId === 'lightning_strike'
    ) {
      return boardReadiness.hasExposedEnemy;
    }
    if (powerId === 'pin_swap') return boardReadiness.hasOwnOnOuter && boardReadiness.hasExposedEnemy;
    if (powerId === 'dont_follow') return boardReadiness.hasOwnOnOuter;
    return true;
  };

  // Smart Turn Hint: gently pulse the highest-value READY tactical power when it is your turn
  const recommendedPowerId = useMemo<NoMercyPowerId | null>(() => {
    if (!canCastNow || held.length === 0) return null;

    if (frozen > 0) {
      return held.includes('cleanse_purge') ? 'cleanse_purge' : null;
    }

    if (held.includes('pick_power')) {
      return 'pick_power';
    }
    if (!luckySixPrimed && held.includes('lucky_six')) {
      return 'lucky_six';
    }
    if (boardReadiness.hasOwnNearHome && nitro === 0 && held.includes('nitro_boost')) {
      return 'nitro_boost';
    }
    if (boardReadiness.hasExposedEnemy && boardReadiness.maxExposedEnemyStep >= 24) {
      for (const atk of [
        'instant_kill',
        'cluster_grenade',
        'landmine_trap',
        'knockback_5',
        'lightning_strike',
      ] as NoMercyPowerId[]) {
        if (held.includes(atk)) return atk;
      }
    }
    if (boardReadiness.hasOwnOnOuter && shields === 0 && dodges === 0) {
      if (held.includes('dodge_evade')) return 'dodge_evade';
      if (held.includes('iron_shield')) return 'iron_shield';
      if (held.includes('dont_follow')) return 'dont_follow';
    }
    if (boardReadiness.hasOwnAnyTrack && nitro === 0 && held.includes('nitro_boost')) {
      return 'nitro_boost';
    }
    return null;
  }, [
    canCastNow,
    held,
    frozen,
    boardReadiness,
    nitro,
    shields,
    dodges,
    luckySixPrimed,
  ]);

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
      <div
        className={`relative h-[48px] flex items-center rounded-2xl border-2 px-1.5 text-[#111827] transition-all duration-200 ${
          canCastNow && held.length > 0 && !targeting
            ? 'border-[#111827] bg-gradient-to-b from-[#FFFDF5] to-[#FEF9C3] shadow-[0_2.5px_0_#111827]'
            : 'border-[#CBD5E1] bg-white/95 shadow-[0_2px_0_rgba(148,163,184,0.28)]'
        }`}
      >
        {/* Non-Blocking Animated Power Acquisition Flourish (Zero Dialog Box!) */}
        {newlyAcquiredPower && acquiredDef && !inspectedDef && (() => {
          const acquiredCat = NO_MERCY_CATEGORY_META[acquiredDef.category];
          return (
            <div
              key={newlyAcquiredPower.key}
              aria-live="polite"
              className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-40 w-[min(100%,286px)]"
            >
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#FFFBEB] via-white to-[#FEF9C3] border-2 border-[#111827] shadow-[0_4px_0_#111827,0_10px_24px_rgba(245,158,11,0.28)] px-2.5 py-2 animate-nm-equip-flourish">
                {/* Sweeping golden light sheen */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/2 bg-gradient-to-r from-transparent via-[#FEF08A]/85 to-transparent animate-nm-slot-sheen"
                />
                <div className="relative flex items-center gap-2.5">
                  {/* Crisp expanding golden ring behind power emblem */}
                  <div className="relative shrink-0">
                    <span
                      aria-hidden="true"
                      className="absolute -inset-1 rounded-xl border-2 border-[#FACC15] animate-nm-slot-ring"
                    />
                    <div
                      className={`relative w-9 h-9 rounded-xl border-2 border-[#111827] bg-gradient-to-b ${acquiredDef.bgGradient} ${acquiredCat.suitTextOnActive} flex items-center justify-center shadow-[0_2px_0_#111827]`}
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
          );
        })()}

        {/* Long-press / Right-click Floating Quick Tooltip */}
        {inspectedDef && inspectedMeta && (() => {
          const inspectedCat = NO_MERCY_CATEGORY_META[inspectedDef.category];
          return (
            <div
              role="tooltip"
              onClick={() => setInspectedPowerId(null)}
              className="absolute bottom-full left-0 right-0 mb-1.5 z-40 rounded-2xl bg-[#FFFDF5] border-2 border-[#111827] shadow-[0_4px_0_#111827] px-2.5 py-2 animate-pop-in cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg border border-[#111827] bg-gradient-to-b ${inspectedDef.bgGradient} ${inspectedCat.suitTextOnActive} flex items-center justify-center shrink-0`}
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
          );
        })()}

        {/* Floating Quick Pin Target Chips above the fixed-height dock so board NEVER shrinks */}
        {targeting && quickPinTargets.length > 0 && onSelectPinTarget && (
          <div className="absolute bottom-full left-0 right-0 mb-1.5 z-30 rounded-2xl border-2 border-[#111827] bg-white/98 px-2 py-1.5 shadow-[0_4px_0_#111827] flex items-center gap-1.5 overflow-x-auto no-scrollbar animate-pop-in">
            <span className="text-[9.5px] font-display font-black uppercase text-[#64748B] shrink-0">
              Quick Pick:
            </span>
            {quickPinTargets.map((item) => (
              <button
                key={`qt-${item.color}-${item.tokenIdx}`}
                type="button"
                onClick={() => onSelectPinTarget(item.color, item.tokenIdx)}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#111827] bg-[#FFFBEB] hover:bg-[#FEF08A] active:scale-95 px-2 py-1 text-[10px] font-display font-extrabold text-[#111827] shadow-[0_1px_0_#111827] cursor-pointer"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-[#111827] shrink-0"
                  style={{ backgroundColor: PIN_CHIP_HEX[item.color] }}
                />
                <span>{item.label}</span>
                {item.hasShield && (
                  <Shield className="w-2.5 h-2.5 text-[#0284C7] shrink-0" aria-label="Shielded" />
                )}
                {!item.hasShield && item.hasDodge && (
                  <Ghost className="w-2.5 h-2.5 text-[#0D9488] shrink-0" aria-label="Dodge active" />
                )}
              </button>
            ))}
          </div>
        )}

        {targeting ? (
          <div className="w-full h-[34px] flex items-center justify-between gap-2 rounded-xl border border-[#111827] bg-[#FEF9C3] px-2">
            <div className="min-w-0 flex items-center gap-1.5">
              <span className="text-[10px] font-display font-black uppercase text-[#B45309] shrink-0">
                {getNoMercyPowerDef(targeting.powerId).shortName}:
              </span>
              <span className="truncate text-[11px] font-extrabold text-[#111827]">
                {targeting.stage === 'pick_own_pin'
                  ? targeting.powerId === 'dont_follow'
                    ? 'Tap YOUR pin (3-tile trail)'
                    : 'Step 1/2: Tap YOUR track pin'
                  : targeting.stage === 'pick_enemy_pin'
                    ? targeting.powerId === 'pin_swap'
                      ? 'Step 2/2: Tap ENEMY pin to swap'
                      : 'Tap ENEMY track pin'
                    : targeting.stage === 'pick_wormhole_start'
                      ? 'Step 1/2: Tap Portal A'
                      : targeting.stage === 'pick_wormhole_end'
                        ? 'Step 2/2: Tap Portal B'
                        : targeting.stage === 'pick_deck_power'
                          ? 'Choose a power from Vault'
                          : targeting.powerId === 'landmine_trap'
                            ? 'Tap any non-★ square'
                            : targeting.powerId === 'blocker_wall'
                              ? 'Tap any non-★ square'
                              : 'Tap a highlighted square'}
              </span>
            </div>
            <button
              type="button"
              onClick={onCancelTarget}
              className="flex h-[26px] shrink-0 items-center gap-0.5 rounded-lg border-2 border-[#111827] bg-white px-2 text-[10px] font-display font-extrabold text-[#111827] hover:bg-[#FEE2E2] cursor-pointer"
            >
              <X className="h-3 w-3" />
              Cancel
            </button>
          </div>
        ) : (
          <div className="w-full flex items-center gap-1.5 h-[36px]">
            {/* Compact Turn Direction & Variant Telemetry (only shown inline if not rendered in top header) */}
            {!hideMatchTelemetry && (
              <>
                <span
                  className={`shrink-0 inline-flex items-center gap-0.5 rounded-lg border px-1.5 h-[34px] text-[9px] font-display font-black whitespace-nowrap leading-none ${
                    isReversed
                      ? 'border-[#9333EA] bg-[#F3E8FF] text-[#6B21A8]'
                      : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]'
                  }`}
                  title={`Turn order: ${isReversed ? 'Counter-Clockwise' : 'Clockwise'}`}
                >
                  <RefreshCw className={`h-2.5 w-2.5 ${isReversed ? '-scale-x-100' : ''}`} />
                  {isReversed ? 'CCW' : 'CW'}
                </span>

                {noMercyState.variant === 'battle_royale' && seats.length > 0 && (
                  <span
                    className="shrink-0 inline-flex items-center gap-0.5 rounded-lg border border-[#FB7185] bg-[#FFF1F2] px-1.5 h-[34px] text-[9px] font-display font-black text-[#BE123C] tabular-nums leading-none"
                    title="Survivors remaining"
                  >
                    <Skull className="h-2.5 w-2.5" />
                    {aliveCount}/{seats.length}
                  </span>
                )}
                {noMercyState.variant === 'chase_leader' && (
                  <span
                    className="shrink-0 inline-flex items-center gap-0.5 rounded-lg border border-[#F59E0B] bg-[#FEF9C3] px-1.5 h-[34px] text-[9px] font-display font-black text-[#92400E] tabular-nums leading-none"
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
              </>
            )}

            {/* Active Self-Buffs */}
            {luckySixPrimed && (
              <span
                className="shrink-0 inline-flex items-center gap-0.5 rounded-lg bg-[#FEF08A] border border-[#CA8A04] px-1.5 h-[28px] text-[9px] font-display font-black text-[#854D0E] leading-none"
                title="Lucky 6 primed — next roll is guaranteed 6!"
              >
                <Dice6 className="h-3 w-3" />6!
              </span>
            )}
            {myActiveTrails.length > 0 && (
              <span
                className="shrink-0 inline-flex items-center gap-0.5 rounded-lg bg-[#D1FAE5] border border-[#059669] px-1.5 h-[28px] text-[9px] font-display font-black text-[#065F46] leading-none"
                title="Don't Follow trail active"
              >
                <ShieldOff className="h-3 w-3" />
                {Math.max(...myActiveTrails.map((t) => t.rollsRemaining)) || '★'}
              </span>
            )}
            {nitro > 0 && (
              <span className="shrink-0 inline-flex items-center gap-0.5 rounded-lg bg-[#FEF3C7] border border-[#F59E0B] px-1.5 h-[28px] text-[9px] font-display font-black text-[#B45309] leading-none">
                <Flame className="h-3 w-3" />+{nitro}
              </span>
            )}
            {frozen > 0 && (
              <span className="shrink-0 inline-flex items-center gap-0.5 rounded-lg bg-[#CFFAFE] border border-[#06B6D4] px-1.5 h-[28px] text-[9px] font-display font-black text-[#0E7490] leading-none">
                <Snowflake className="h-3 w-3" />
                ICE
              </span>
            )}

            {/* Spacious Fixed-Height 3-Slot Royal Tactile Power Inventory */}
            {held.length === 0 ? (
              <div className="flex-1 min-w-0 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F1F5F9]/85 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] px-2.5 h-[38px] text-[11px] font-bold text-[#475569] truncate">
                <span className="w-5 h-5 rounded-md bg-gradient-to-b from-[#FEF08A] to-[#F59E0B] border border-[#111827] text-[#111827] font-display font-black text-[11px] flex items-center justify-center shrink-0 shadow-[0_1px_0_#111827]">
                  ?
                </span>
                <span className="truncate">
                  Cross <span className="text-[#B45309] font-extrabold">Crates</span> to loot powers (0/3)
                </span>
              </div>
            ) : (
              <div className="flex-1 min-w-0 grid grid-cols-3 gap-1.5">
                {[0, 1, 2].map((slotIdx) => {
                  const powerId = held[slotIdx];
                  if (!powerId) {
                    return (
                      <div
                        key={`empty-slot-${slotIdx}`}
                        aria-hidden="true"
                        className="h-[38px] rounded-xl border border-dashed border-[#CBD5E1] bg-[#F1F5F9]/85 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] flex items-center justify-center gap-1 text-[#94A3B8]"
                      >
                        <span className="w-4 h-4 rounded-md bg-white/85 border border-[#CBD5E1] flex items-center justify-center font-display text-[9px] font-black text-[#94A3B8]">
                          ?
                        </span>
                        <span className="text-[9.5px] font-display font-bold tracking-tight">
                          Empty
                        </span>
                      </div>
                    );
                  }
                  const def = getNoMercyPowerDef(powerId);
                  const cat = NO_MERCY_CATEGORY_META[def.category];
                  const isGoldSuit = def.category === 'utility';
                  const allowedWhenFrozen = powerId === 'cleanse_purge';
                  const usable = canCastNow && (frozen === 0 || allowedWhenFrozen);
                  const readyNow = isPowerReadyNow(powerId);
                  const isHinted = usable && readyNow && recommendedPowerId === powerId;
                  const isNewlyEquipped =
                    Boolean(newlyAcquiredPower) && slotIdx === acquiredSlotIdx;
                  const isActiveFace = usable || isNewlyEquipped;
                  return (
                    <button
                      key={`${powerId}_${slotIdx}_${isNewlyEquipped ? newlyAcquiredPower?.key : 0}`}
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
                      className={`relative overflow-hidden flex h-[38px] items-center justify-between gap-1 rounded-xl border-2 px-1.5 text-left transition-all ${
                        usable
                          ? `bg-gradient-to-b ${def.bgGradient} border-[#111827] ${cat.suitTextOnActive} shadow-[0_2.5px_0_#111827] active:translate-y-0.5 active:shadow-[0_0.5px_0_#111827] cursor-pointer ${
                              !readyNow ? 'opacity-80 saturate-[0.82]' : ''
                            } ${isHinted ? 'animate-nm-hint-pulse ring-2 ring-[#FACC15]' : ''}`
                          : isNewlyEquipped
                            ? `bg-gradient-to-b ${def.bgGradient} border-[#111827] ${cat.suitTextOnActive} shadow-[0_2px_0_#111827] cursor-not-allowed`
                            : `${cat.suitIdleSurface} ${cat.suitIdleBorder} text-[#1E293B] shadow-[0_1.5px_0_rgba(15,23,42,0.08)] cursor-not-allowed`
                      } ${isNewlyEquipped ? 'animate-nm-slot-acquire ring-2 ring-[#FACC15]' : ''}`}
                    >
                      {isNewlyEquipped && (
                        <>
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-[10px] border-2 border-[#FEF08A] animate-nm-slot-ring"
                          />
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 -left-1/2 w-2/3 bg-gradient-to-r from-transparent via-white/75 to-transparent animate-nm-slot-sheen"
                          />
                        </>
                      )}
                      {usable && !isNewlyEquipped && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-[44%] bg-gradient-to-b from-white/35 to-transparent rounded-t-[9px]"
                        />
                      )}
                      {isHinted && !isNewlyEquipped && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#FACC15] border border-[#111827]"
                        />
                      )}
                      <div className="relative flex items-center gap-1.5 min-w-0 flex-1">
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                            isActiveFace
                              ? isGoldSuit
                                ? 'bg-white/45 border border-[#111827]/20 text-[#111827]'
                                : 'bg-black/20 border border-white/20 text-white'
                              : `${cat.suitEmblemBg} ${cat.suitEmblemText} border border-[#111827]/12`
                          }`}
                        >
                          <NoMercyPowerIcon powerId={powerId} className="h-3 w-3 shrink-0" />
                        </span>
                        <span className="truncate text-[10.5px] font-display font-black tracking-tight leading-none">
                          {def.shortName}
                        </span>
                      </div>
                      <span
                        className={`relative hidden sm:inline-block rounded px-1 py-0.5 text-[7px] font-black uppercase leading-none shrink-0 ${
                          isActiveFace
                            ? isGoldSuit
                              ? 'bg-[#111827]/12 text-[#111827]'
                              : 'bg-black/25 text-white'
                            : `${cat.pillBg} ${cat.pillText}`
                        }`}
                      >
                        {cat.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Compact Power & Counter Cheat Sheet Trigger (hidden when header renders it) */}
            {!hideGuideTrigger && (
              <button
                type="button"
                onClick={() => setInternalGuideOpen(true)}
                aria-label="Open No Mercy powers and counters guide"
                title="Powers & Counters Guide (or long-press any power)"
                className="w-[34px] h-[36px] rounded-xl bg-[#FEF9C3] hover:bg-[#FEF08A] border-2 border-[#D97706] text-[#92400E] flex items-center justify-center cursor-pointer transition-transform active:scale-95 shrink-0"
              >
                <HelpCircle className="h-4 w-4 stroke-[2.25]" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Visual Mid-Match Cheat Sheet Modal (Zero Navigation Disruption) */}
      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="No Mercy Powers and Counters Guide"
          onClick={closeGuide}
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
                onClick={closeGuide}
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
                  { id: 'all', label: `All (${ALL_NO_MERCY_POWER_IDS.length})` },
                  { id: 'attack', label: 'Attack' },
                  { id: 'defense', label: 'Defense' },
                  { id: 'control', label: 'Control' },
                  { id: 'utility', label: 'Special' },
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
                    Safe Stars (★) protect pins from normal captures, Orbital Strike, Cluster Grenades, Shockwave -5, Sky Lightning, and Quantum Swap. Barricade Walls, Landmines, and Wormholes can only be placed on non-Safe track squares.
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
                        className={`w-9 h-9 rounded-xl border-2 border-[#111827] bg-gradient-to-b ${power.bgGradient} ${cat.suitTextOnActive} flex items-center justify-center shrink-0 shadow-[0_2px_0_#111827]`}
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

      {/* Interactive Power Vault Modal ("Pick Your Power" Wild Card Selector) */}
      {targeting?.stage === 'pick_deck_power' && onPickDeckPower && (() => {
        const sourceIds = (
          enabledPowers && enabledPowers.length > 0 ? enabledPowers : ALL_NO_MERCY_POWER_IDS
        ).filter((id) => id !== 'pick_power');
        const deckDefs = (
          sourceIds.length > 0
            ? sourceIds
            : ALL_NO_MERCY_POWER_IDS.filter((id) => id !== 'pick_power')
        ).map((id) => getNoMercyPowerDef(id));
        const visibleVaultPowers =
          vaultTab === 'all' ? deckDefs : deckDefs.filter((p) => p.category === vaultTab);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pick Your Power Vault"
            onClick={onCancelTarget}
            className="fixed inset-0 z-50 bg-[#090D1F]/70 backdrop-blur-xs flex items-center justify-center p-3"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[84dvh] flex flex-col rounded-3xl bg-white border-2 border-[#111827] shadow-[0_8px_0_#111827,0_20px_44px_rgba(15,23,42,0.28)] overflow-hidden text-[#111827] animate-nm-vault-pop"
            >
              {/* Royal Tactile Vault Header */}
              <div className="shrink-0 px-4 py-3 bg-gradient-to-r from-[#FFFBEB] via-[#FEF9C3] to-[#DBEAFE] border-b-2 border-[#111827] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-2xl bg-gradient-to-b from-[#FEF08A] via-[#FACC15] to-[#F59E0B] border-2 border-[#111827] text-[#111827] flex items-center justify-center shrink-0 shadow-[0_2px_0_#111827]">
                    <Wand2 className="w-4.5 h-4.5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-black text-[#111827] leading-tight">
                      Power Vault — Pick Any Power!
                    </h2>
                    <p className="text-[11px] font-bold text-[#475569] truncate">
                      Tap a card to summon it into your slot immediately
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCancelTarget}
                  aria-label="Cancel power pick"
                  className="w-9 h-9 rounded-xl bg-white border-2 border-[#111827] flex items-center justify-center cursor-pointer hover:bg-[#FEE2E2] shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Category Filter Bar */}
              <div className="shrink-0 px-3 pt-2.5 pb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[#E2E8F0] bg-[#F8FAFC]">
                {(
                  [
                    { id: 'all', label: `All (${deckDefs.length})` },
                    { id: 'attack', label: 'Attack' },
                    { id: 'defense', label: 'Defense' },
                    { id: 'control', label: 'Control' },
                    { id: 'utility', label: 'Special' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setVaultTab(tab.id)}
                    className={`px-3 py-1.5 rounded-xl font-display text-[11px] font-extrabold whitespace-nowrap cursor-pointer border-2 transition ${
                      vaultTab === tab.id
                        ? 'bg-[#1D4ED8] text-white border-[#111827] shadow-[0_2px_0_#111827]'
                        : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#111827]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Interactive Deck Card Grid */}
              <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 no-scrollbar">
                {visibleVaultPowers.map((power) => {
                  const cat = NO_MERCY_CATEGORY_META[power.category];
                  return (
                    <button
                      key={power.id}
                      type="button"
                      onClick={() => onPickDeckPower(power.id)}
                      className="group text-left rounded-2xl border-2 border-[#111827] bg-white hover:bg-[#FFFBEB] p-2.5 shadow-[0_3px_0_#111827] active:translate-y-0.5 active:shadow-[0_1px_0_#111827] transition-all cursor-pointer flex items-start gap-2.5 min-h-[68px]"
                    >
                      <div
                        className={`w-10 h-10 rounded-xl border-2 border-[#111827] bg-gradient-to-b ${power.bgGradient} ${cat.suitTextOnActive} flex items-center justify-center shrink-0 shadow-[0_2px_0_#111827] group-hover:scale-105 transition-transform`}
                      >
                        <NoMercyPowerIcon powerId={power.id} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-xs font-black text-[#111827] truncate">
                            {power.name}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[8px] font-display font-black uppercase shrink-0 border border-[#111827]/15 ${cat.pillBg} ${cat.pillText}`}
                          >
                            {power.badgeText}
                          </span>
                        </div>
                        <p className="text-[10.5px] font-semibold text-[#475569] leading-snug mt-0.5 line-clamp-2">
                          {power.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
