import React, { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Crown,
  Gem,
  Gift,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  REFERRAL_INVITEE_REWARD,
  REFERRAL_INVITER_REWARD,
  REFERRAL_MILESTONES,
} from '../data/crownPassCatalog';
import {
  buildReferralInviteShareText,
  shareInviteOrResult,
  shareViaWhatsApp,
} from '../services/shareService';
import { PinSkinEmblem } from './PinSkinEmblem';
import { PlayerAvatar } from './PlayerAvatar';

export function ReferralInviteCard() {
  const {
    user,
    profile,
    wallet,
    signingIn,
    signInWithGoogle,
    myReferralCode,
    referralClaims,
    pendingReferralCode,
    refreshReferralClaims,
    redeemFriendReferralCode,
    claimInviterReferralReward,
    claimReferralMilestone,
    showToast,
  } = useApp();

  const [codeInput, setCodeInput] = useState(pendingReferralCode || '');
  const [redeeming, setRedeeming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (pendingReferralCode && !codeInput) {
      setCodeInput(pendingReferralCode);
    }
  }, [pendingReferralCode, codeInput]);

  const isSignedIn = Boolean(user);
  const invitedCount = referralClaims.length;
  const claimedMilestones = Array.isArray(wallet.claimedReferralMilestones)
    ? wallet.claimedReferralMilestones
    : [];

  const handleCopyCode = async () => {
    if (!myReferralCode) return;
    try {
      await navigator.clipboard?.writeText(myReferralCode);
      setCopied(true);
      showToast(`Invite code ${myReferralCode} copied!`, 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(`Your invite code is ${myReferralCode}`, 'info');
    }
  };

  const handleShareWhatsApp = async () => {
    if (!myReferralCode) return;
    const text = buildReferralInviteShareText({
      referralCode: myReferralCode,
      playerName: profile.displayName || 'Crown Player',
    });
    const res = await shareViaWhatsApp({
      title: 'Play Ludo Crown with me!',
      text,
      dialogTitle: 'Invite friends via WhatsApp',
    });
    if (res === 'copied') {
      showToast('Invite link copied — paste it in WhatsApp!', 'success');
    }
  };

  const handleShareGeneric = async () => {
    if (!myReferralCode) return;
    const text = buildReferralInviteShareText({
      referralCode: myReferralCode,
      playerName: profile.displayName || 'Crown Player',
    });
    const res = await shareInviteOrResult({
      title: 'Join Ludo Crown — Free 2,000 Coins!',
      text,
      dialogTitle: 'Share Invite Code',
    });
    if (res === 'copied') {
      showToast('Invite message copied to clipboard!', 'success');
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim() || redeeming) return;
    setRedeeming(true);
    try {
      const res = await redeemFriendReferralCode(codeInput);
      if (!res.ok) {
        showToast(res.message, 'info');
      } else {
        setCodeInput('');
      }
    } finally {
      setRedeeming(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshReferralClaims();
    } finally {
      setRefreshing(false);
    }
  };

  const handleClaimFriendBonus = async (claimId: string) => {
    if (claimingId) return;
    setClaimingId(claimId);
    try {
      await claimInviterReferralReward(claimId);
    } finally {
      setClaimingId(null);
    }
  };

  const handleClaimMilestone = async (milestoneId: string) => {
    if (claimingId) return;
    setClaimingId(milestoneId);
    try {
      await claimReferralMilestone(milestoneId);
    } finally {
      setClaimingId(null);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="studio-card rounded-3xl p-6 text-center space-y-3 border-2 border-[#111827] bg-gradient-to-br from-[#FFFDF2] via-white to-[#ECFDF5]">
        <Gift className="w-10 h-10 text-[#059669] mx-auto" />
        <h2 className="font-display text-xl font-extrabold text-[#111827]">
          Invite Friends &amp; Earn Big Rewards
        </h2>
        <p className="text-xs text-[#475569] max-w-md mx-auto">
          Sign in with Google to unlock your personal invite code. Earn{' '}
          <strong className="text-[#111827]">
            +{REFERRAL_INVITER_REWARD.coins.toLocaleString()} Coins &amp; +{REFERRAL_INVITER_REWARD.gems} Gems
          </strong>{' '}
          for every friend who joins — and they get{' '}
          <strong className="text-[#111827]">
            +{REFERRAL_INVITEE_REWARD.coins.toLocaleString()} Coins &amp; +{REFERRAL_INVITEE_REWARD.gems} Gems
          </strong>{' '}
          instantly!
        </p>
        {pendingReferralCode && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF9C3] border border-[#111827] text-xs font-mono font-extrabold text-[#111827]">
            <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
            Friend Code {pendingReferralCode} Ready to Claim
          </div>
        )}
        <div>
          <button
            type="button"
            disabled={signingIn}
            onClick={signInWithGoogle}
            className="mt-1 px-6 py-3 rounded-2xl font-display font-extrabold text-sm game-btn-blue cursor-pointer disabled:opacity-60"
          >
            {signingIn ? 'Signing in...' : 'Sign In with Google'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Main Invite & Share Hero Card */}
      <section className="rounded-3xl border-2 border-[#111827] bg-gradient-to-br from-[#ECFDF5] via-[#FFFDF2] to-[#FEF9C3]/80 p-4 sm:p-5 shadow-[0_4px_0_#111827] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#059669] text-white text-[11px] font-display font-extrabold uppercase tracking-wide">
              <Gift className="w-3.5 h-3.5" />
              <span>Invite &amp; Earn</span>
            </div>
            <h2 className="mt-1.5 font-display text-xl sm:text-2xl font-extrabold text-[#111827]">
              Invite Friends, Both Win Big!
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Your friend gets{' '}
              <strong className="text-[#111827]">
                +{REFERRAL_INVITEE_REWARD.coins.toLocaleString()} Coins &amp; +{REFERRAL_INVITEE_REWARD.gems} Gems
              </strong>{' '}
              instantly, and you earn{' '}
              <strong className="text-[#111827]">
                +{REFERRAL_INVITER_REWARD.coins.toLocaleString()} Coins, +{REFERRAL_INVITER_REWARD.gems} Gems &amp; +{REFERRAL_INVITER_REWARD.crownXp} Crown XP
              </strong>{' '}
              per friend!
            </p>
          </div>

          {/* Exclusive 3-Friend Pin Preview */}
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/95 border-2 border-[#111827] shadow-[0_2px_0_#111827] shrink-0">
            <svg width="38" height="44" viewBox="-22 -38 44 52" aria-hidden="true" className="shrink-0">
              <ellipse cx="0" cy="10" rx="11" ry="4.5" fill="rgba(15,23,42,0.22)" />
              <path
                d="M 0 9 C -4.4 2 -14.5 -6.4 -14.5 -15.4 C -14.5 -23.8 -8 -30.2 0 -30.2 C 8 -30.2 14.5 -23.8 14.5 -15.4 C 14.5 -6.4 4.4 2 0 9 Z"
                fill="#F8FAFC"
                stroke="#111827"
                strokeWidth="2.1"
              />
              <circle cx="0" cy="-16" r="9.5" fill="#059669" stroke="#111827" strokeWidth="1.5" />
              <PinSkinEmblem pinSkinId="pin_ambassador" cx={0} cy={-16} />
            </svg>
            <div>
              <div className="text-[10px] font-display font-extrabold uppercase text-[#047857]">
                3 Friends Reward
              </div>
              <div className="font-display text-xs font-extrabold text-[#111827]">
                Crown Ambassador Pin
              </div>
              <div className="text-[10px] font-bold text-[#64748B]">
                {Math.min(3, invitedCount)} / 3 Invited
              </div>
            </div>
          </div>
        </div>

        {/* Your Code + 1-Tap Share Strip */}
        <div className="rounded-2xl bg-white border-2 border-[#111827] p-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center justify-between md:justify-start gap-3">
            <div>
              <div className="text-[10px] font-display font-extrabold uppercase tracking-wider text-[#64748B]">
                Your Personal Invite Code
              </div>
              <div className="font-mono text-2xl font-extrabold tracking-widest text-[#111827] mt-0.5">
                {myReferralCode || 'LOADING...'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              disabled={!myReferralCode}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] border-2 border-[#111827] font-display text-xs font-extrabold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleShareWhatsApp()}
              disabled={!myReferralCode}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2.5 rounded-xl game-btn-green font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>Invite on WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShareGeneric()}
              disabled={!myReferralCode}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2.5 rounded-xl game-btn-blue font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>Share Link</span>
            </button>
          </div>
        </div>
      </section>

      {/* Redeem a Friend's Code Box */}
      <section className="studio-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#111827]">
              Have a Friend&apos;s Invite Code?
            </h3>
            <p className="text-xs text-[#64748B]">
              Redeem once to unlock +{REFERRAL_INVITEE_REWARD.coins.toLocaleString()} Coins, +{REFERRAL_INVITEE_REWARD.gems} Gems &amp; +{REFERRAL_INVITEE_REWARD.crownXp} Crown XP.
            </p>
          </div>
        </div>

        {wallet.referredByCode ? (
          <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#059669] px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-display font-extrabold text-[#065F46]">
              <Check className="w-4 h-4 text-[#059669] shrink-0" />
              <span>Welcome Bonus Claimed with Code {wallet.referredByCode}</span>
            </div>
            <span className="text-[11px] font-bold text-[#047857]">Completed</span>
          </div>
        ) : (
          <form onSubmit={handleRedeem} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))}
              placeholder="Enter code (e.g. LC7K4P9X)"
              className="flex-1 min-h-[44px] bg-[#F8FAFC] border-2 border-[#111827] rounded-xl px-3.5 py-2.5 font-mono text-sm font-extrabold uppercase tracking-wider text-[#111827] placeholder:text-[#94A3B8] placeholder:font-sans placeholder:tracking-normal focus:outline-none"
            />
            <button
              type="submit"
              disabled={redeeming || codeInput.trim().length < 6}
              className="min-h-[44px] px-5 py-2.5 rounded-xl game-btn-gold font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Gift className="w-4 h-4 shrink-0" />
              <span>{redeeming ? 'Claiming...' : 'Claim +2,000 Coins'}</span>
            </button>
          </form>
        )}
      </section>

      {/* Ambassador Milestone Ladder */}
      <section className="studio-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#111827]">
              Ambassador Milestones
            </h3>
            <p className="text-xs text-[#64748B]">
              Bonus milestone chests as more friends join with your code ({invitedCount} joined).
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#EFF6FF] border border-[#93C5FD] font-mono text-xs font-extrabold text-[#1D4ED8]">
            <Users className="w-3.5 h-3.5" />
            {invitedCount} Invited
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {REFERRAL_MILESTONES.map((m) => {
            const unlocked = invitedCount >= m.requiredFriends;
            const claimed = claimedMilestones.includes(m.id);
            const pct = Math.min(100, Math.round((invitedCount / m.requiredFriends) * 100));
            return (
              <div
                key={m.id}
                className={`rounded-2xl border-2 p-3.5 flex flex-col justify-between gap-2.5 ${
                  claimed
                    ? 'bg-[#F8FAFC] border-[#CBD5E1]'
                    : unlocked
                      ? 'bg-[#FEF9C3] border-[#111827] shadow-[0_3px_0_#111827]'
                      : 'bg-white border-[#CBD5E1]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs sm:text-sm font-extrabold text-[#111827]">
                      {m.title}
                    </span>
                    <span className="font-mono text-[11px] font-extrabold text-[#1D4ED8]">
                      {Math.min(invitedCount, m.requiredFriends)}/{m.requiredFriends}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#475569]">
                    {m.cosmeticId && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#DCFCE7] border border-[#059669] text-[10px] font-display font-extrabold text-[#065F46]">
                        <Crown className="w-3 h-3" />
                        {m.cosmeticLabel}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-0.5 text-[#92400E]">
                      <Coins className="w-3 h-3 text-[#D97706]" />
                      {m.coins.toLocaleString()}
                    </span>
                    {m.gems > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[#BE123C]">
                        <Gem className="w-3 h-3 text-[#E11D48]" />
                        {m.gems}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#10B981] to-[#1D4ED8] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {claimed ? (
                  <span className="inline-flex items-center justify-center gap-1 py-1.5 rounded-xl bg-[#DCFCE7] border border-[#10B981] text-xs font-display font-extrabold text-[#047857]">
                    <Check className="w-3.5 h-3.5" />
                    Claimed
                  </span>
                ) : unlocked ? (
                  <button
                    type="button"
                    disabled={claimingId === m.id}
                    onClick={() => void handleClaimMilestone(m.id)}
                    className="min-h-[38px] w-full py-2 rounded-xl game-btn-green font-display font-extrabold text-xs cursor-pointer disabled:opacity-60"
                  >
                    {claimingId === m.id ? 'Claiming...' : 'Claim Milestone'}
                  </button>
                ) : (
                  <span className="text-[11px] font-bold text-[#64748B] text-center py-1">
                    Invite {m.requiredFriends - invitedCount} more {m.requiredFriends - invitedCount === 1 ? 'friend' : 'friends'}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Invited Friends List & Per-Friend Claim Buttons */}
      <section className="studio-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#111827]">
              Friends Who Joined ({invitedCount})
            </h3>
            <p className="text-xs text-[#64748B]">
              Claim +{REFERRAL_INVITER_REWARD.coins.toLocaleString()} Coins, +{REFERRAL_INVITER_REWARD.gems} Gems &amp; +{REFERRAL_INVITER_REWARD.crownXp} Crown XP for each friend!
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border-2 border-[#111827] font-display text-xs font-extrabold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {referralClaims.length === 0 ? (
          <div className="rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1] p-5 text-center text-xs text-[#64748B]">
            No friends have redeemed your code yet. Tap <strong className="text-[#111827]">Invite on WhatsApp</strong> above to send your link!
          </div>
        ) : (
          <div className="space-y-2">
            {referralClaims.map((claim) => (
              <div
                key={claim.id}
                className="rounded-2xl bg-white border-2 border-[#CBD5E1] px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PlayerAvatar avatarId={claim.inviteeAvatarId} size="xs" alt={claim.inviteeName} />
                  <div className="min-w-0">
                    <div className="font-display text-xs sm:text-sm font-extrabold text-[#111827] truncate">
                      {claim.inviteeName}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      Joined via {claim.referralCode}
                    </div>
                  </div>
                </div>
                {claim.inviterRewardClaimed ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#DCFCE7] border border-[#10B981] text-[11px] font-display font-extrabold text-[#047857] shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Claimed
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={claimingId === claim.id}
                    onClick={() => void handleClaimFriendBonus(claim.id)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl game-btn-gold font-display font-extrabold text-xs shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {claimingId === claim.id
                      ? '...'
                      : `Claim +${REFERRAL_INVITER_REWARD.coins.toLocaleString()}`}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
