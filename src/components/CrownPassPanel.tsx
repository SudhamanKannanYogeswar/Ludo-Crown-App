import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  Coins,
  Crown,
  Gem,
  Gift,
  HelpCircle,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  Ticket,
  Trophy,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  CROWN_PASS_AD_BOOST_DAILY_CAP,
  CROWN_PASS_AD_BOOST_XP,
  CROWN_PASS_MAX_TIER,
  CROWN_PASS_ROYAL_UNLOCK_GEMS,
  CROWN_PASS_TIERS,
  CrownPassReward,
  getCrownPassClaimKey,
  getCrownPassTierProgress,
} from '../data/crownPassCatalog';
import { PinSkinEmblem } from './PinSkinEmblem';

interface CrownPassPanelProps {
  onOpenLeagueCups: () => void;
}

type JumpRangeId = 'current' | '1-10' | '11-20' | '21-30' | '30';

function getCompactRewardDisplay(reward: CrownPassReward): {
  primary: string;
  secondary?: string;
  kind: 'pin' | 'coins' | 'gems' | 'ticket' | 'reroll';
} {
  if (reward.cosmeticId) {
    const extras: string[] = [];
    if (reward.coins) {
      extras.push(
        reward.coins >= 1000
          ? `${(reward.coins / 1000).toFixed(1).replace(/\.0$/, '')}k Coins`
          : `${reward.coins} Coins`
      );
    }
    if (reward.gems) extras.push(`${reward.gems} Gems`);
    return {
      primary: reward.cosmeticId === 'pin_royal_monarch' ? 'Monarch Pin' : 'Crown Pin',
      secondary: extras.length > 0 ? `+ ${extras.join(' · ')}` : undefined,
      kind: 'pin',
    };
  }

  if (reward.coins) {
    const extras: string[] = [];
    if (reward.gems) extras.push(`${reward.gems} Gems`);
    if (reward.tickets) extras.push(`${reward.tickets} Pass${reward.tickets > 1 ? 'es' : ''}`);
    if (reward.rerollTokens) extras.push(`${reward.rerollTokens} Re-Roll`);
    return {
      primary: `${reward.coins.toLocaleString()} Coins`,
      secondary: extras.length > 0 ? `+ ${extras.join(' · ')}` : undefined,
      kind: 'coins',
    };
  }

  if (reward.gems) {
    const extras: string[] = [];
    if (reward.rerollTokens) extras.push(`${reward.rerollTokens} Re-Roll`);
    if (reward.tickets) extras.push(`${reward.tickets} Pass${reward.tickets > 1 ? 'es' : ''}`);
    return {
      primary: `${reward.gems} Gems`,
      secondary: extras.length > 0 ? `+ ${extras.join(' · ')}` : undefined,
      kind: 'gems',
    };
  }

  if (reward.tickets) {
    return {
      primary: `${reward.tickets} Cup Pass${reward.tickets > 1 ? 'es' : ''}`,
      kind: 'ticket',
    };
  }

  return {
    primary: `${reward.rerollTokens ?? 1} Re-Roll`,
    kind: 'reroll',
  };
}

function PinCrestOrb({ pinSkinId, size = 32 }: { pinSkinId: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-14 -14 28 28"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="0" cy="0" r="12.5" fill="#1E1B4B" stroke="#F59E0B" strokeWidth="1.8" />
      <circle cx="0" cy="0" r="10.2" fill="#312E81" />
      <PinSkinEmblem pinSkinId={pinSkinId} cx={0} cy={0} />
    </svg>
  );
}

function RewardIcon({ kind, cosmeticId, size = 'md' }: { kind: 'pin' | 'coins' | 'gems' | 'ticket' | 'reroll'; cosmeticId?: string; size?: 'sm' | 'md' }) {
  if (kind === 'pin' && cosmeticId) {
    return <PinCrestOrb pinSkinId={cosmeticId} size={size === 'sm' ? 24 : 32} />;
  }
  const boxCls = size === 'sm' ? 'w-6 h-6 rounded-lg' : 'w-8 h-8 rounded-xl';
  const iconCls = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  switch (kind) {
    case 'coins':
      return (
        <span className={`${boxCls} inline-flex items-center justify-center bg-[#FEF3C7] text-[#B45309] shrink-0`}>
          <Coins className={iconCls} />
        </span>
      );
    case 'gems':
      return (
        <span className={`${boxCls} inline-flex items-center justify-center bg-[#FCE7F3] text-[#BE185D] shrink-0`}>
          <Gem className={iconCls} />
        </span>
      );
    case 'ticket':
      return (
        <span className={`${boxCls} inline-flex items-center justify-center bg-[#DCFCE7] text-[#15803D] shrink-0`}>
          <Ticket className={iconCls} />
        </span>
      );
    case 'reroll':
    default:
      return (
        <span className={`${boxCls} inline-flex items-center justify-center bg-[#DBEAFE] text-[#1D4ED8] shrink-0`}>
          <RotateCcw className={iconCls} />
        </span>
      );
  }
}

export function CrownPassPanel({ onOpenLeagueCups }: CrownPassPanelProps) {
  const {
    wallet,
    setActiveTab,
    crownPassSeason,
    crownPassXp,
    crownPassTier,
    crownPassClaimed,
    crownPassRoyalUnlocked,
    crownPassClaimableCount,
    crownPassAdBoostsRemainingToday,
    claimCrownPassTier,
    claimAllCrownPassRewards,
    unlockRoyalCrownPass,
    claimCrownPassAdBoost,
  } = useApp();

  const [showGuide, setShowGuide] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [claimingAll, setClaimingAll] = useState(false);
  const [unlockingRoyal, setUnlockingRoyal] = useState(false);
  const [activeJump, setActiveJump] = useState<JumpRangeId>('current');
  const [highlightRoyalCard, setHighlightRoyalCard] = useState(false);

  const roadScrollRef = useRef<HTMLDivElement | null>(null);
  const tierRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const royalCardRef = useRef<HTMLDivElement | null>(null);
  const didInitialScrollRef = useRef(false);

  const tierProgress = useMemo(() => getCrownPassTierProgress(crownPassXp), [crownPassXp]);
  const {
    isMaxTier,
    xpIntoTier: xpIntoCurrentTier,
    xpNeededForTier,
    xpRemaining: xpRemainingToNext,
    progressPct,
  } = tierProgress;

  const nextTierDef = useMemo(() => {
    if (isMaxTier) return CROWN_PASS_TIERS[CROWN_PASS_TIERS.length - 1];
    return CROWN_PASS_TIERS[crownPassTier] ?? CROWN_PASS_TIERS[0];
  }, [crownPassTier, isMaxTier]);

  const nextRewardDisplay = useMemo(
    () => getCompactRewardDisplay(nextTierDef.free),
    [nextTierDef]
  );

  // First unclaimed reward tier if any, otherwise the player's current / next working tier
  const focusTier = useMemo(() => {
    for (const def of CROWN_PASS_TIERS) {
      if (def.tier > crownPassTier) break;
      const freeKey = getCrownPassClaimKey(def.tier, 'free');
      const royalKey = getCrownPassClaimKey(def.tier, 'royal');
      if (!crownPassClaimed.includes(freeKey)) return def.tier;
      if (crownPassRoyalUnlocked && !crownPassClaimed.includes(royalKey)) return def.tier;
    }
    return Math.min(CROWN_PASS_MAX_TIER, Math.max(1, crownPassTier + 1));
  }, [crownPassTier, crownPassClaimed, crownPassRoyalUnlocked]);

  const readyRoyalCountIfUnlocked = useMemo(() => {
    let count = 0;
    for (const def of CROWN_PASS_TIERS) {
      if (def.tier > crownPassTier) break;
      if (!crownPassClaimed.includes(getCrownPassClaimKey(def.tier, 'royal'))) count++;
    }
    return count;
  }, [crownPassTier, crownPassClaimed]);

  const claimedRoyalCount = useMemo(
    () => crownPassClaimed.filter((k) => k.startsWith('r_')).length,
    [crownPassClaimed]
  );

  const totalClaimedCount = crownPassClaimed.length;
  const tier30FreeClaimed = crownPassClaimed.includes(getCrownPassClaimKey(30, 'free'));
  const canAffordRoyal = wallet.gems >= CROWN_PASS_ROYAL_UNLOCK_GEMS;

  const scrollToTier = (tier: number, behavior: ScrollBehavior = 'smooth') => {
    const container = roadScrollRef.current;
    const node = tierRefs.current[tier];
    if (!container || !node) return;
    const targetLeft = Math.max(0, node.offsetLeft - 12);
    container.scrollTo({ left: targetLeft, behavior });
  };

  // Auto-scroll horizontally to the player's current or first claimable tier on initial open
  useEffect(() => {
    if (didInitialScrollRef.current) return;
    didInitialScrollRef.current = true;
    const timer = window.setTimeout(() => {
      scrollToTier(focusTier, 'auto');
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusTier]);

  const handleJump = (id: JumpRangeId) => {
    setActiveJump(id);
    if (id === 'current') scrollToTier(focusTier);
    else if (id === '1-10') scrollToTier(1);
    else if (id === '11-20') scrollToTier(11);
    else if (id === '21-30') scrollToTier(21);
    else if (id === '30') scrollToTier(30);
  };

  const nudgeRoad = (direction: -1 | 1) => {
    const container = roadScrollRef.current;
    if (!container) return;
    const delta = Math.max(260, Math.round(container.clientWidth * 0.72));
    container.scrollBy({ left: direction * delta, behavior: 'smooth' });
  };

  const handleClaimSingle = async (tier: number, track: 'free' | 'royal') => {
    const key = getCrownPassClaimKey(tier, track);
    if (busyKey || claimingAll) return;
    setBusyKey(key);
    try {
      await claimCrownPassTier(tier, track);
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimAll = async () => {
    if (claimingAll || crownPassClaimableCount === 0) return;
    setClaimingAll(true);
    try {
      await claimAllCrownPassRewards();
    } finally {
      setClaimingAll(false);
    }
  };

  const handleUnlockRoyal = async () => {
    if (unlockingRoyal || crownPassRoyalUnlocked) return;
    setUnlockingRoyal(true);
    try {
      await unlockRoyalCrownPass();
    } finally {
      setUnlockingRoyal(false);
    }
  };

  const scrollToRoyalUpgrade = () => {
    royalCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightRoyalCard(true);
    window.setTimeout(() => setHighlightRoyalCard(false), 1600);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ================================================================= */}
      {/* 1. PROGRESS & NEXT ACTION (Clean single-elevation card)           */}
      {/* ================================================================= */}
      <section className="game-panel p-4 sm:p-5 bg-white">
        {/* Top Row: Season title + quiet metadata + How it works toggle */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111827] leading-tight truncate">
              {crownPassSeason.title}
            </h2>
            <p className="text-xs font-semibold text-[#475569] mt-0.5 tabular-nums">
              {crownPassSeason.countdownLabel} · Tier {crownPassTier} of {CROWN_PASS_MAX_TIER}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            aria-expanded={showGuide}
            className="min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#334155] font-display text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#64748B]" />
            <span>How it works</span>
            {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Expandable 3-Step Plain-English Guide */}
        {showGuide && (
          <div className="mt-3.5 rounded-2xl bg-[#F8FAFC] p-3.5 sm:p-4 space-y-3 border border-[#E2E8F0]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#111827] text-white font-display text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <div>
                  <p className="font-display text-xs font-extrabold text-[#111827]">Play any match</p>
                  <p className="text-[11px] text-[#475569] leading-snug">
                    Classic, No Mercy, Daily Missions, and League Cups all earn Crown XP.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#111827] text-white font-display text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <p className="font-display text-xs font-extrabold text-[#111827]">Unlock Tiers 1–30</p>
                  <p className="text-[11px] text-[#475569] leading-snug">
                    Tiers 1–10 need 250 XP, Tiers 11–20 need 450 XP, and Tiers 21–30 need 700 XP.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#111827] text-white font-display text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <div>
                  <p className="font-display text-xs font-extrabold text-[#111827]">Claim Free or Royal</p>
                  <p className="text-[11px] text-[#475569] leading-snug">
                    Top row is always Free. Unlock the bottom Royal row with {CROWN_PASS_ROYAL_UNLOCK_GEMS} virtual Gems.
                  </p>
                </div>
              </div>
            </div>
            <p className="text-[11px] font-semibold text-[#64748B] pt-2 border-t border-[#E2E8F0] tabular-nums">
              XP Earned: Win +120 · Play +65 · Online +25 · No Mercy +30 · Cup +55 · Daily +35–40 XP (Video Boost: max {CROWN_PASS_AD_BOOST_DAILY_CAP}/day)
            </p>
          </div>
        )}

        {/* Current Tier Progress + Next Reward Preview */}
        <div className="mt-4 pt-4 border-t border-[#F1F5F9]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-2xl bg-gradient-to-b from-[#FFE84D] to-[#F59E0B] border-2 border-[#111827] shadow-[0_2px_0_#111827] flex items-center justify-center font-display text-base font-extrabold text-[#111827] tabular-nums shrink-0">
                {crownPassTier}
              </span>
              <div>
                <p className="font-display text-sm font-extrabold text-[#111827] leading-tight">
                  {isMaxTier ? 'All 30 Tiers Complete' : `Tier ${crownPassTier} → Tier ${crownPassTier + 1}`}
                </p>
                <p className="text-xs font-semibold text-[#475569] tabular-nums">
                  {isMaxTier
                    ? `${crownPassXp.toLocaleString()} Total Crown XP`
                    : `${xpIntoCurrentTier} / ${xpNeededForTier} XP (${xpRemainingToNext} XP to go)`}
                </p>
              </div>
            </div>

            {!isMaxTier && (
              <div className="flex items-center gap-2 text-right">
                <div className="text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    Next Free Reward
                  </p>
                  <p className="font-display text-xs font-extrabold text-[#111827] tabular-nums">
                    {nextRewardDisplay.primary}
                  </p>
                </div>
                <RewardIcon
                  kind={nextRewardDisplay.kind}
                  cosmeticId={nextTierDef.free.cosmeticId}
                  size="sm"
                />
              </div>
            )}
          </div>

          {/* Crisp Progress Bar */}
          <div
            className="h-3.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden border border-[#111827]/15"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Current tier Crown XP progress"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FDE047] via-[#F59E0B] to-[#EA580C] transition-all duration-500"
              style={{ width: `${Math.max(progressPct, progressPct > 0 ? 4 : 0)}%` }}
            />
          </div>
        </div>

        {/* Clear Thumb-Friendly Action Row (max 2 actions) */}
        <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
          {crownPassClaimableCount > 0 ? (
            <>
              <button
                type="button"
                onClick={handleClaimAll}
                disabled={claimingAll}
                className="min-h-[46px] flex-1 px-4 rounded-2xl font-display text-sm font-extrabold inline-flex items-center justify-center gap-2 game-btn-green cursor-pointer disabled:opacity-60"
              >
                <Gift className="w-4 h-4 shrink-0" />
                <span>
                  {claimingAll
                    ? 'Claiming Rewards...'
                    : `Claim All Ready (${crownPassClaimableCount})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('lobby')}
                className="min-h-[46px] sm:w-auto px-4 rounded-2xl font-display text-sm font-extrabold inline-flex items-center justify-center gap-2 bg-white text-[#111827] border-2 border-[#111827] shadow-[0_3px_0_#111827] hover:bg-[#F8FAFC] active:translate-y-[2px] active:shadow-[0_1px_0_#111827] cursor-pointer transition-all"
              >
                <Play className="w-4 h-4 shrink-0 fill-current" />
                <span>Play Match</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('lobby')}
                className="min-h-[46px] flex-1 px-4 rounded-2xl font-display text-sm font-extrabold inline-flex items-center justify-center gap-2 game-btn-blue cursor-pointer"
              >
                <Play className="w-4 h-4 shrink-0 fill-current" />
                <span>Play Match to Earn XP</span>
              </button>
              {!isMaxTier && (
                <button
                  type="button"
                  onClick={claimCrownPassAdBoost}
                  disabled={crownPassAdBoostsRemainingToday <= 0}
                  className={`min-h-[46px] sm:w-auto px-4 rounded-2xl font-display text-sm font-extrabold inline-flex items-center justify-center gap-2 ${
                    crownPassAdBoostsRemainingToday > 0
                      ? 'game-btn-yellow cursor-pointer'
                      : 'bg-[#F1F5F9] text-[#64748B] border-2 border-[#CBD5E1] cursor-not-allowed'
                  }`}
                >
                  <Clapperboard className="w-4 h-4 shrink-0" />
                  <span className="tabular-nums">
                    {crownPassAdBoostsRemainingToday > 0
                      ? `+${CROWN_PASS_AD_BOOST_XP} XP Video (${crownPassAdBoostsRemainingToday}/${CROWN_PASS_AD_BOOST_DAILY_CAP})`
                      : `0/${CROWN_PASS_AD_BOOST_DAILY_CAP} XP Videos Left`}
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. HORIZONTAL 30-TIER REWARD ROAD (Mobile-Native Battle Pass)     */}
      {/* ================================================================= */}
      <section className="game-panel p-4 sm:p-5 bg-white">
        {/* Road Header + Quick Jump Bar */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base sm:text-lg font-extrabold text-[#111827] leading-tight">
              30-Tier Reward Road
            </h3>
            <p className="text-xs text-[#64748B] tabular-nums">
              Swipe across · {totalClaimedCount} of 60 rewards claimed
            </p>
          </div>

          {/* Desktop left/right road scrollers */}
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => nudgeRoad(-1)}
              aria-label="Scroll reward road left"
              className="w-9 h-9 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#111827] flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => nudgeRoad(1)}
              aria-label="Scroll reward road right"
              className="w-9 h-9 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#111827] flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Range Jump Controls */}
        <div
          className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Jump to Crown Pass tier range"
        >
          {(
            [
              { id: 'current', label: crownPassClaimableCount > 0 ? `Ready (${crownPassClaimableCount})` : 'Current' },
              { id: '1-10', label: '1–10' },
              { id: '11-20', label: '11–20' },
              { id: '21-30', label: '21–30' },
              { id: '30', label: 'Tier 30' },
            ] as const
          ).map((item) => {
            const active = activeJump === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleJump(item.id)}
                className={`min-h-[36px] px-3 rounded-xl font-display text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors inline-flex items-center gap-1 ${
                  active
                    ? 'bg-[#111827] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:text-[#111827] hover:bg-[#E2E8F0]'
                }`}
              >
                {item.id === '30' && <Crown className="w-3 h-3 text-[#F59E0B]" />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Subtle Clear Track Labels (Top = Free, Bottom = Royal) */}
        <div className="mt-3 flex items-center justify-between text-[11px] font-bold text-[#64748B] px-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#10B981]" />
            Top Row: <strong className="text-[#111827]">Free Track</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
            Bottom Row:{' '}
            <strong className="text-[#92400E]">
              Royal {crownPassRoyalUnlocked ? '(Active)' : `(${CROWN_PASS_ROYAL_UNLOCK_GEMS} Gems)`}
            </strong>
          </span>
        </div>

        {/* Scrollable Battle Pass Road */}
        <div
          ref={roadScrollRef}
          className="mt-2 -mx-1 px-1 flex overflow-x-auto snap-x snap-mandatory pb-2 scroll-smooth"
        >
          {CROWN_PASS_TIERS.map((def, idx) => {
            const reached = crownPassTier >= def.tier;
            const isNextWorkingTier = !isMaxTier && def.tier === crownPassTier + 1;
            const isMilestone = def.tier % 5 === 0;

            const freeKey = getCrownPassClaimKey(def.tier, 'free');
            const royalKey = getCrownPassClaimKey(def.tier, 'royal');
            const freeClaimed = crownPassClaimed.includes(freeKey);
            const royalClaimed = crownPassClaimed.includes(royalKey);
            const freeClaimable = reached && !freeClaimed;
            const royalClaimable = reached && crownPassRoyalUnlocked && !royalClaimed;

            const freeDisplay = getCompactRewardDisplay(def.free);
            const royalDisplay = getCompactRewardDisplay(def.royal);

            const leftFilled = reached || isNextWorkingTier;
            const rightFilled = crownPassTier > def.tier;

            return (
              <div
                key={def.tier}
                ref={(el) => {
                  tierRefs.current[def.tier] = el;
                }}
                className="w-[134px] sm:w-[148px] shrink-0 snap-start flex flex-col"
              >
                {/* TOP SLOT — FREE REWARD */}
                <div className="px-1.5 pb-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (freeClaimable) {
                        void handleClaimSingle(def.tier, 'free');
                      }
                    }}
                    disabled={!freeClaimable || busyKey === freeKey || claimingAll}
                    aria-label={`Tier ${def.tier} Free reward: ${def.free.label}`}
                    className={`w-full h-[122px] rounded-2xl p-2.5 flex flex-col items-center justify-between text-center transition-all ${
                      freeClaimable
                        ? 'bg-[#ECFDF5] border-2 border-[#059669] shadow-[0_3px_0_#059669] hover:bg-[#D1FAE5] active:translate-y-[1px] cursor-pointer'
                        : freeClaimed
                          ? 'bg-[#F8FAFC] border border-[#CBD5E1] opacity-85 cursor-default'
                          : isMilestone
                            ? 'bg-[#FFFBEB]/60 border border-[#F59E0B]/60 cursor-default'
                            : 'bg-white border border-[#E2E8F0] cursor-default'
                    }`}
                  >
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">
                      {def.tier === 30 ? 'Grand Free' : 'Free'}
                    </span>

                    <div className="flex flex-col items-center gap-1 min-w-0 w-full">
                      <RewardIcon
                        kind={freeDisplay.kind}
                        cosmeticId={def.free.cosmeticId}
                        size="md"
                      />
                      <p className="font-display text-xs font-extrabold text-[#111827] leading-tight truncate w-full tabular-nums">
                        {freeDisplay.primary}
                      </p>
                      {freeDisplay.secondary && (
                        <p className="text-[10px] font-semibold text-[#475569] leading-none truncate w-full tabular-nums">
                          {freeDisplay.secondary}
                        </p>
                      )}
                    </div>

                    {freeClaimable ? (
                      <span className="w-full py-1 rounded-lg bg-[#059669] text-white font-display text-[11px] font-extrabold">
                        {busyKey === freeKey ? '...' : 'Claim'}
                      </span>
                    ) : freeClaimed ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#059669]">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        Claimed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#94A3B8]">
                        <Lock className="w-3 h-3" />
                        Tier {def.tier}
                      </span>
                    )}
                  </button>
                </div>

                {/* MIDDLE SPINE — CONNECTED TIER NODE */}
                <div className="relative flex items-center justify-center py-2">
                  {/* Left rail */}
                  {idx > 0 && (
                    <div
                      className={`absolute left-0 right-1/2 top-1/2 -translate-y-1/2 h-1.5 ${
                        leftFilled ? 'bg-[#F59E0B]' : 'bg-[#E2E8F0]'
                      }`}
                    />
                  )}
                  {/* Right rail */}
                  {idx < CROWN_PASS_TIERS.length - 1 && (
                    <div
                      className={`absolute left-1/2 right-0 top-1/2 -translate-y-1/2 h-1.5 ${
                        rightFilled ? 'bg-[#F59E0B]' : 'bg-[#E2E8F0]'
                      }`}
                    />
                  )}
                  <div
                    className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center font-display text-xs font-extrabold tabular-nums ${
                      reached
                        ? 'bg-gradient-to-b from-[#FFE84D] to-[#F59E0B] text-[#111827] border-2 border-[#111827]'
                        : isNextWorkingTier
                          ? 'bg-white text-[#1D4ED8] border-2 border-[#2563EB] shadow-sm'
                          : isMilestone
                            ? 'bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]'
                            : 'bg-[#F1F5F9] text-[#64748B] border border-[#CBD5E1]'
                    }`}
                  >
                    {def.tier}
                  </div>
                </div>

                {/* BOTTOM SLOT — ROYAL REWARD */}
                <div className="px-1.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (royalClaimable) {
                        void handleClaimSingle(def.tier, 'royal');
                      } else if (!crownPassRoyalUnlocked) {
                        scrollToRoyalUpgrade();
                      }
                    }}
                    disabled={
                      (crownPassRoyalUnlocked && !royalClaimable) ||
                      busyKey === royalKey ||
                      claimingAll
                    }
                    aria-label={`Tier ${def.tier} Royal reward: ${def.royal.label}`}
                    className={`w-full h-[122px] rounded-2xl p-2.5 flex flex-col items-center justify-between text-center transition-all ${
                      royalClaimable
                        ? 'bg-[#FEF3C7] border-2 border-[#D97706] shadow-[0_3px_0_#D97706] hover:bg-[#FDE68A] active:translate-y-[1px] cursor-pointer'
                        : royalClaimed
                          ? 'bg-[#FFFBEB]/60 border border-[#FDE68A] opacity-85 cursor-default'
                          : !crownPassRoyalUnlocked
                            ? 'bg-[#FFFBEB] border border-[#FCD34D]/80 hover:border-[#D97706] cursor-pointer'
                            : 'bg-[#FFFBEB] border border-[#FDE68A] cursor-default'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#B45309]">
                      <Crown className="w-3 h-3 text-[#D97706]" />
                      <span>Royal</span>
                    </span>

                    <div className="flex flex-col items-center gap-1 min-w-0 w-full">
                      <RewardIcon
                        kind={royalDisplay.kind}
                        cosmeticId={def.royal.cosmeticId}
                        size="md"
                      />
                      <p className="font-display text-xs font-extrabold text-[#111827] leading-tight truncate w-full tabular-nums">
                        {royalDisplay.primary}
                      </p>
                      {royalDisplay.secondary && (
                        <p className="text-[10px] font-semibold text-[#78350F] leading-none truncate w-full tabular-nums">
                          {royalDisplay.secondary}
                        </p>
                      )}
                    </div>

                    {royalClaimable ? (
                      <span className="w-full py-1 rounded-lg bg-[#D97706] text-white font-display text-[11px] font-extrabold">
                        {busyKey === royalKey ? '...' : 'Claim'}
                      </span>
                    ) : royalClaimed ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#B45309]">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        Claimed
                      </span>
                    ) : !crownPassRoyalUnlocked ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#B45309]">
                        <Lock className="w-3 h-3" />
                        Unlock
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#94A3B8]">
                        <Lock className="w-3 h-3" />
                        Tier {def.tier}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 3. TIER 30 GRAND PRIZE & ROYAL TRACK UPGRADE (Clean 2-Col Split)  */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Tier 30 Grand Prize Showcase */}
        <section className="game-panel p-4 sm:p-5 bg-white flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center shrink-0">
            <PinCrestOrb pinSkinId="pin_crown_sovereign" size={50} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#B45309]">
              Tier 30 Free Grand Prize
            </p>
            <h3 className="font-display text-base font-extrabold text-[#111827] leading-tight mt-0.5">
              Crown Sovereign Pin
            </h3>
            <p className="text-xs text-[#475569] mt-1 leading-snug">
              Free for everyone at Tier 30, plus 800 Coins and 10 Gems.
            </p>
            <p className="text-xs font-bold text-[#111827] mt-2 tabular-nums">
              {tier30FreeClaimed
                ? 'Unlocked & claimed — equip in Atelier!'
                : isMaxTier
                  ? 'Ready to claim at Tier 30!'
                  : `${CROWN_PASS_MAX_TIER - crownPassTier} tiers remaining`}
            </p>
          </div>
        </section>

        {/* Royal Track Upgrade Card */}
        <section
          ref={royalCardRef}
          className={`game-panel p-4 sm:p-5 flex flex-col justify-between gap-3 transition-all ${
            crownPassRoyalUnlocked
              ? 'bg-[#ECFDF5]'
              : highlightRoyalCard
                ? 'bg-[#FEF3C7] ring-4 ring-[#F59E0B]/50'
                : 'bg-[#FFFBEB]'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-14 h-14 rounded-2xl bg-white/90 border border-[#FCD34D] flex items-center justify-center shrink-0">
              <PinCrestOrb pinSkinId="pin_royal_monarch" size={44} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#9F1239] inline-flex items-center gap-1">
                {crownPassRoyalUnlocked ? <Sparkles className="w-3 h-3 text-[#059669]" /> : <Crown className="w-3 h-3 text-[#D97706]" />}
                <span>{crownPassRoyalUnlocked ? 'Royal Track Active' : 'Royal Track · Tier 30 Monarch Pin'}</span>
              </p>
              <h3 className="font-display text-base font-extrabold text-[#111827] leading-tight mt-0.5">
                {crownPassRoyalUnlocked ? 'All 30 Royal Tiers Unlocked' : 'Unlock Royal Crown Track'}
              </h3>
              <p className="text-xs text-[#475569] mt-0.5 leading-snug">
                {crownPassRoyalUnlocked
                  ? `${claimedRoyalCount} of 30 Royal rewards claimed this season.`
                  : readyRoyalCountIfUnlocked > 0
                    ? `Unlock with ${CROWN_PASS_ROYAL_UNLOCK_GEMS} virtual Gems (earned free in-game) — ${readyRoyalCountIfUnlocked} rewards ready now plus Royal Monarch Pin at Tier 30.`
                    : `Unlock all 30 Royal rewards & the exclusive Royal Monarch Pin using ${CROWN_PASS_ROYAL_UNLOCK_GEMS} virtual Gems earned from streaks, referrals & Free Pass.`}
              </p>
            </div>
          </div>

          {!crownPassRoyalUnlocked && (
            <button
              type="button"
              onClick={handleUnlockRoyal}
              disabled={unlockingRoyal || !canAffordRoyal}
              className={`min-h-[46px] w-full px-4 rounded-2xl font-display text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all ${
                canAffordRoyal
                  ? 'game-btn-yellow cursor-pointer'
                  : 'bg-white text-[#64748B] border-2 border-[#CBD5E1] cursor-not-allowed'
              }`}
            >
              <Gem className="w-4 h-4 shrink-0 text-[#BE185D]" />
              <span>
                {unlockingRoyal
                  ? 'Unlocking Royal Track...'
                  : canAffordRoyal
                    ? `Unlock Royal Track · ${CROWN_PASS_ROYAL_UNLOCK_GEMS} Gems`
                    : `Need ${CROWN_PASS_ROYAL_UNLOCK_GEMS - wallet.gems} more Gems (${wallet.gems}/${CROWN_PASS_ROYAL_UNLOCK_GEMS})`}
              </span>
            </button>
          )}
        </section>
      </div>

      {/* Quiet Footer Cross-Link to League Cups */}
      <button
        type="button"
        onClick={onOpenLeagueCups}
        className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-white/90 hover:bg-white border border-[#CBD5E1] text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Trophy className="w-4 h-4 text-[#D97706] shrink-0" />
          <span className="text-xs sm:text-sm font-display font-bold text-[#111827] truncate">
            Want +55 Bonus Crown XP per match? Play League Cups
          </span>
        </div>
        <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
      </button>
    </div>
  );
}
