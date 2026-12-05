import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarClock,
  Check,
  CloudDownload,
  Coins,
  Crown,
  Dices,
  Eye,
  EyeOff,
  Gem,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  Trophy,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  clearFxCache,
  downloadAllRemotePacks,
  getAllDownloadableRemotePackIds,
  getFxCacheStats,
} from '../services/fxPackService';
import { AdminPermission, AdminRoleDoc, AdminRoleType } from '../types';

interface SuperUserPanelProps {
  open: boolean;
  onClose: () => void;
}

const LEAGUE_PRESETS = [
  { id: 'bronze', label: 'Bronze', elo: 1050, level: 2, xp: 300, wins: 2, gamesPlayed: 4, trophies: 0 },
  { id: 'silver', label: 'Silver', elo: 1250, level: 6, xp: 1400, wins: 8, gamesPlayed: 14, trophies: 1 },
  { id: 'gold', label: 'Gold', elo: 1520, level: 12, xp: 3100, wins: 20, gamesPlayed: 30, trophies: 3 },
  { id: 'grandmaster', label: 'Grandmaster', elo: 1860, level: 22, xp: 6200, wins: 45, gamesPlayed: 60, trophies: 8 },
] as const;

const SCOPED_PERMISSION_OPTIONS: { id: AdminPermission; label: string; hint: string }[] = [
  { id: 'grant_resources', label: 'Grant Coins / Gems / Tickets', hint: 'Credit own wallet resources' },
  { id: 'unlock_cosmetics', label: 'Unlock All Cosmetics & Pins', hint: 'Test any skin or FX pack' },
  { id: 'fx_cache_tools', label: 'FX Pack Cache Tools', hint: 'Download / test Tier-2 fallback' },
  { id: 'league_simulator', label: 'League & ELO Simulator', hint: 'Simulate Bronze–Grandmaster' },
  { id: 'daily_reset', label: 'Daily Streak & Challenge Reset', hint: 'Prime Day-7 & reset daily state' },
  { id: 'practice_dice_override', label: 'Offline QA Roll (1–6)', hint: 'Pick dice values in VS Bot / Pass & Play' },
];

export function SuperUserPanel({ open, onClose }: SuperUserPanelProps) {
  const {
    user,
    isSuperUser,
    adminRole,
    hasAdminPermission,
    profile,
    wallet,
    friendships,
    leaderboard,
    superUserGrantResources,
    superUserUnlockAllCosmetics,
    superUserResetDailyState,
    superUserSetLeaguePreset,
    superUserTogglePublicVisibility,
    superUserListRoles,
    superUserGrantAccess,
    superUserRevokeAccess,
    showToast,
  } = useApp();

  const canManageRoles = hasAdminPermission('manage_roles');
  const [panelTab, setPanelTab] = useState<'tools' | 'team'>('tools');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [cacheInfo, setCacheInfo] = useState<{ count: number; totalBytes: number }>({
    count: 0,
    totalBytes: 0,
  });

  // Team Access state (for super_admin role management)
  const [teamRoles, setTeamRoles] = useState<AdminRoleDoc[]>([]);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [targetUid, setTargetUid] = useState('');
  const [displayLabel, setDisplayLabel] = useState('');
  const [grantRole, setGrantRole] = useState<AdminRoleType>('qa_tester');
  const [grantPerms, setGrantPerms] = useState<AdminPermission[]>([
    'unlock_cosmetics',
    'fx_cache_tools',
    'practice_dice_override',
  ]);

  const refreshTeamRoles = useCallback(async () => {
    if (!canManageRoles) return;
    setLoadingRoles(true);
    try {
      const list = await superUserListRoles();
      setTeamRoles(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load team access list.', 'error');
    } finally {
      setLoadingRoles(false);
    }
  }, [canManageRoles, superUserListRoles, showToast]);

  useEffect(() => {
    if (!open || !isSuperUser) return;
    getFxCacheStats()
      .then((stats) => setCacheInfo({ count: stats.count, totalBytes: stats.totalBytes }))
      .catch(() => {});
  }, [open, isSuperUser]);

  useEffect(() => {
    if (open && panelTab === 'team' && canManageRoles) {
      void refreshTeamRoles();
    }
  }, [open, panelTab, canManageRoles, refreshTeamRoles]);

  // Quick-pick list combining friends & public leaderboard players (zero PII, UID + Display Name only)
  const knownPlayers = useMemo(() => {
    const map = new Map<string, { uid: string; name: string }>();
    for (const f of friendships) {
      if (f.status !== 'accepted') continue;
      const isReq = f.requesterUid === profile.uid;
      const uid = isReq ? f.recipientUid : f.requesterUid;
      const name = isReq ? f.recipientName : f.requesterName;
      if (uid && uid !== user?.uid) map.set(uid, { uid, name });
    }
    for (const p of leaderboard) {
      if (p.uid && p.uid !== user?.uid && !map.has(p.uid)) {
        map.set(p.uid, { uid: p.uid, name: p.displayName });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [friendships, leaderboard, profile.uid, user?.uid]);

  if (!open || !isSuperUser) return null;

  const runAction = async (key: string, fn: () => Promise<void>) => {
    if (busyAction) return;
    setBusyAction(key);
    try {
      await fn();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'QA action failed.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadAllFx = () =>
    runAction('download_fx', async () => {
      const { okCount, total } = await downloadAllRemotePacks({ forceRefresh: true });
      const stats = await getFxCacheStats();
      setCacheInfo({ count: stats.count, totalBytes: stats.totalBytes });
      showToast(
        `Synced ${okCount}/${total} remote add-on packs (${(stats.totalBytes / 1024).toFixed(1)} KB).`,
        okCount > 0 ? 'success' : 'error'
      );
    });

  const handleClearFx = () =>
    runAction('clear_fx', async () => {
      await clearFxCache();
      setCacheInfo({ count: 0, totalBytes: 0 });
      showToast('Cleared local FX cache — built-in SVG fallback active.', 'info');
    });

  const toggleScopedPerm = (perm: AdminPermission) => {
    setGrantPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSaveTeamMember = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUid = targetUid.trim();
    if (!cleanUid) {
      showToast('Select a player or enter their Player Account ID.', 'error');
      return;
    }
    if (grantRole === 'qa_tester' && grantPerms.length === 0) {
      showToast('Select at least one permission for a QA Tester.', 'error');
      return;
    }
    void runAction('save_role', async () => {
      await superUserGrantAccess({
        targetUid: cleanUid,
        role: grantRole,
        permissions: grantPerms,
        displayLabel: displayLabel.trim() || 'QA Tester',
      });
      setTargetUid('');
      setDisplayLabel('');
      await refreshTeamRoles();
    });
  };

  const canResources = hasAdminPermission('grant_resources');
  const canUnlockCosmetics = hasAdminPermission('unlock_cosmetics');
  const canFxTools = hasAdminPermission('fx_cache_tools');
  const canLeagueSim = hasAdminPermission('league_simulator');
  const canDailyReset = hasAdminPermission('daily_reset');
  const canPracticeDice = hasAdminPermission('practice_dice_override');

  return createPortal(
    <div
      className="fixed inset-0 z-[85] bg-[#0F172A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Super User QA Studio"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyAction) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[88dvh] overflow-y-auto rounded-3xl bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] p-4 sm:p-5 space-y-4 animate-pop-in">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-b from-[#FEF08A] to-[#F59E0B] border-2 border-[#111827] flex items-center justify-center text-[#111827] shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111827] leading-tight flex flex-wrap items-center gap-1.5">
                <span>{adminRole === 'super_admin' ? 'Super User QA Studio' : 'QA Tester Studio'}</span>
                <span className="px-2 py-0.5 rounded-lg bg-[#DCFCE7] border border-[#10B981] text-[10px] font-extrabold text-[#047857]">
                  {adminRole === 'super_admin' ? 'SUPER ADMIN' : 'QA SCOPED'}
                </span>
              </h2>
              <p className="text-[11px] text-[#475569] mt-0.5">
                QA buttons &amp; dice selector are strictly invisible to regular players.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={onClose}
            className="p-1.5 rounded-xl bg-[#F1F5F9] border border-[#CBD5E1] hover:border-[#111827] text-[#111827] cursor-pointer shrink-0"
            aria-label="Close QA Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Studio Navigation Tabs (only shown when Super Admin can also manage team access) */}
        {canManageRoles && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#F1F5F9] border-2 border-[#111827]">
            <button
              type="button"
              onClick={() => setPanelTab('tools')}
              className={`py-2 px-3 rounded-xl font-display text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                panelTab === 'tools'
                  ? 'bg-gradient-to-b from-[#38BDF8] to-[#1D4ED8] text-white border border-[#111827] shadow-xs'
                  : 'text-[#334155] hover:bg-white/80'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>QA Tools</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelTab('team')}
              className={`py-2 px-3 rounded-xl font-display text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                panelTab === 'team'
                  ? 'bg-gradient-to-b from-[#38BDF8] to-[#1D4ED8] text-white border border-[#111827] shadow-xs'
                  : 'text-[#334155] hover:bg-white/80'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Team Access</span>
            </button>
          </div>
        )}

        {panelTab === 'tools' && (
          <>
            {/* Stealth QA Visibility Toggle */}
            <div
              className={`rounded-2xl p-3 border-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 ${
                profile.isPublic
                  ? 'bg-[#EFF6FF] border-[#93C5FD]'
                  : 'bg-[#FEF9C3] border-[#111827]'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {profile.isPublic ? (
                  <Eye className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                ) : (
                  <EyeOff className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                )}
                <div className="text-xs text-[#334155]">
                  <div className="font-display font-extrabold text-[#111827]">
                    {profile.isPublic ? 'Leaderboard Visibility: Public' : 'Stealth QA: Hidden from Ranks'}
                  </div>
                  <p className="text-[11px] leading-snug mt-0.5">
                    {profile.isPublic
                      ? 'Simulated ELO/league stats appear on Leaderboard. Switch on Stealth QA while testing high tiers.'
                      : 'Your test ELO & profile are hidden from public Leaderboard rankings until you turn this off.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() =>
                  runAction('toggle_public', () => superUserTogglePublicVisibility(!profile.isPublic))
                }
                className={`px-3 py-2 rounded-xl font-display font-extrabold text-xs cursor-pointer whitespace-nowrap shrink-0 ${
                  profile.isPublic ? 'game-btn-gold' : 'game-btn-blue'
                }`}
              >
                {profile.isPublic ? 'Enable Stealth QA' : 'Show on Ranks'}
              </button>
            </div>

            {/* Snapshot Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-2xl bg-[#FFFDF0] border border-[#FDE047] p-2.5">
                <div className="text-[10px] font-bold text-[#92400E] uppercase">Coins</div>
                <div className="font-mono text-sm font-extrabold text-[#111827]">
                  {wallet.coins.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl bg-[#FFF1F2] border border-[#FDA4AF] p-2.5">
                <div className="text-[10px] font-bold text-[#9F1239] uppercase">Gems</div>
                <div className="font-mono text-sm font-extrabold text-[#111827]">{wallet.gems}</div>
              </div>
              <div className="rounded-2xl bg-[#EFF6FF] border border-[#93C5FD] p-2.5">
                <div className="text-[10px] font-bold text-[#1E40AF] uppercase">Cosmetics</div>
                <div className="font-mono text-sm font-extrabold text-[#111827]">
                  {wallet.unlockedCosmetics.length} owned
                </div>
              </div>
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#6EE7B7] p-2.5">
                <div className="text-[10px] font-bold text-[#065F46] uppercase">League / ELO</div>
                <div className="font-mono text-sm font-extrabold text-[#111827] capitalize">
                  {profile.league} · {profile.elo}
                </div>
              </div>
            </div>

            {/* 1. Economy & Tickets */}
            {canResources && (
              <section className="space-y-2">
                <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#475569]">
                  Economy &amp; Match Resources
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction('coins', () => superUserGrantResources({ coinsDelta: 50000 }))
                    }
                    className="py-2 px-2.5 rounded-xl game-btn-gold text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    +50k Coins
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction('gems', () => superUserGrantResources({ gemsDelta: 500 }))
                    }
                    className="py-2 px-2.5 rounded-xl game-btn-red text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Gem className="w-3.5 h-3.5" />
                    +500 Gems
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction('tickets', () => superUserGrantResources({ ticketsDelta: 5 }))
                    }
                    className="py-2 px-2.5 rounded-xl game-btn-blue text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Ticket className="w-3.5 h-3.5" />
                    +5 Tickets
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction('rerolls', () => superUserGrantResources({ setRerollTokens: 3 }))
                    }
                    className="py-2 px-2.5 rounded-xl game-btn-white text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    3/3 Re-Rolls
                  </button>
                </div>
              </section>
            )}

            {/* 2. Cosmetics & Remote Hero FX */}
            {(canUnlockCosmetics || canFxTools) && (
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#475569]">
                    Cosmetics &amp; Remote Hero FX Packs
                  </h3>
                  <span className="text-[11px] font-mono font-bold text-[#64748B]">
                    Cache: {cacheInfo.count}/{getAllDownloadableRemotePackIds().length} ({(cacheInfo.totalBytes / 1024).toFixed(1)} KB)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {canUnlockCosmetics && (
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => runAction('unlock_all', superUserUnlockAllCosmetics)}
                      className="py-2.5 px-3 rounded-xl game-btn-gold text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Unlock All Items
                    </button>
                  )}
                  {canFxTools && (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={handleDownloadAllFx}
                        className="py-2.5 px-3 rounded-xl game-btn-blue text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CloudDownload className="w-3.5 h-3.5" />
                        Download All FX
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={handleClearFx}
                        className="py-2.5 px-3 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#BE123C] border-2 border-[#111827] shadow-[0_2px_0_#111827] text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Test Tier-2 Fallback
                      </button>
                    </>
                  )}
                </div>
              </section>
            )}

            {/* 3. League & ELO Switcher */}
            {canLeagueSim && (
              <section className="space-y-2">
                <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>League Tier Simulator</span>
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {LEAGUE_PRESETS.map((preset) => {
                    const active = profile.league === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() =>
                          runAction(`league_${preset.id}`, () =>
                            superUserSetLeaguePreset({
                              elo: preset.elo,
                              level: preset.level,
                              xp: preset.xp,
                              wins: preset.wins,
                              gamesPlayed: preset.gamesPlayed,
                              trophies: preset.trophies,
                            })
                          )
                        }
                        className={`py-2 px-2.5 rounded-xl border-2 text-xs font-display font-extrabold cursor-pointer flex flex-col items-center ${
                          active
                            ? 'bg-[#FEF9C3] border-[#111827] shadow-[0_2px_0_#111827] text-[#111827]'
                            : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#111827] text-[#334155]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {preset.id === 'grandmaster' && <Crown className="w-3 h-3 text-[#D97706]" />}
                          {preset.label}
                        </span>
                        <span className="text-[10px] font-mono text-[#64748B]">{preset.elo} pts</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 4. Daily Streak & Challenges Reset */}
            {canDailyReset && (
              <section className="space-y-2">
                <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Daily Rewards &amp; Challenges QA</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction('reset_daily', () => superUserResetDailyState({ streakDay: 0 }))
                    }
                    className="py-2 px-3 rounded-xl game-btn-white text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                    Reset Daily Claim &amp; Challenges
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction('streak_6', () => superUserResetDailyState({ streakDay: 6 }))
                    }
                    className="py-2 px-3 rounded-xl game-btn-white text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Crown className="w-3.5 h-3.5 text-[#D97706]" />
                    Prime Day-7 Grand Reward Claim
                  </button>
                </div>
              </section>
            )}

            {/* 5. In-Match Practice Dice Override Note */}
            {canPracticeDice && (
              <div className="rounded-2xl bg-[#EFF6FF] border border-[#93C5FD] p-3 flex items-start gap-2.5 text-xs text-[#1E3A8A]">
                <Dices className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <div>
                  <strong className="font-extrabold">In-Match Practice Dice Selector:</strong> Inside{' '}
                  <em>VS Computer</em> and <em>Pass &amp; Play</em> boards, a compact{' '}
                  <strong>QA Roll (1–6)</strong> bar appears automatically so you can trigger 6s, burning
                  trails, and capture finishers immediately. Online tables stay 100% fair.
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: TEAM ACCESS MANAGER (Super Admin Only) */}
        {panelTab === 'team' && canManageRoles && (
          <div className="space-y-4">
            <form
              onSubmit={handleSaveTeamMember}
              className="rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] p-3.5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
                <h3 className="font-display text-sm font-extrabold text-[#111827]">
                  Grant Super User or Scoped QA Access
                </h3>
              </div>

              {knownPlayers.length > 0 && (
                <div>
                  <label className="block text-[11px] font-extrabold text-[#475569] mb-1">
                    QUICK PICK FROM FRIENDS / RANKS
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      const picked = knownPlayers.find((p) => p.uid === e.target.value);
                      if (picked) {
                        setTargetUid(picked.uid);
                        setDisplayLabel(picked.name);
                      }
                    }}
                    className="w-full bg-white border-2 border-[#CBD5E1] rounded-xl px-3 py-2 text-xs font-bold text-[#111827] focus:border-[#111827] focus:outline-none"
                  >
                    <option value="">Select a player to auto-fill UID...</option>
                    {knownPlayers.map((p) => (
                      <option key={p.uid} value={p.uid}>
                        {p.name} ({p.uid.slice(0, 8)}…)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-extrabold text-[#475569] mb-1">
                    PLAYER ACCOUNT ID (UID)
                  </label>
                  <input
                    type="text"
                    value={targetUid}
                    onChange={(e) => setTargetUid(e.target.value)}
                    placeholder="Ask user to copy from Shop → Account"
                    className="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#111827] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#111827] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-[#475569] mb-1">
                    TEAM LABEL (NO EMAIL)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={displayLabel}
                    onChange={(e) => setDisplayLabel(e.target.value)}
                    placeholder="e.g. Alex · QA Tester"
                    className="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#111827] rounded-xl px-3 py-2 text-xs font-bold text-[#111827] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold text-[#475569]">ACCESS LEVEL</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setGrantRole('qa_tester')}
                    className={`p-2.5 rounded-xl border-2 text-left cursor-pointer ${
                      grantRole === 'qa_tester'
                        ? 'bg-[#EFF6FF] border-[#2563EB]'
                        : 'bg-white border-[#CBD5E1]'
                    }`}
                  >
                    <div className="font-display text-xs font-extrabold text-[#111827]">
                      QA Tester (Scoped)
                    </div>
                    <div className="text-[10px] text-[#475569] mt-0.5">
                      Pick exact QA powers; cannot manage roles or other rooms.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGrantRole('super_admin')}
                    className={`p-2.5 rounded-xl border-2 text-left cursor-pointer ${
                      grantRole === 'super_admin'
                        ? 'bg-[#FEF9C3] border-[#111827]'
                        : 'bg-white border-[#CBD5E1]'
                    }`}
                  >
                    <div className="font-display text-xs font-extrabold text-[#111827]">
                      Super Admin (Full)
                    </div>
                    <div className="text-[10px] text-[#475569] mt-0.5">
                      Full QA suite + team management (cannot alter Protected Root).
                    </div>
                  </button>
                </div>
              </div>

              {grantRole === 'qa_tester' && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-[#475569]">
                    ALLOWED QA CAPABILITIES
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {SCOPED_PERMISSION_OPTIONS.map((perm) => {
                      const checked = grantPerms.includes(perm.id);
                      return (
                        <button
                          key={perm.id}
                          type="button"
                          onClick={() => toggleScopedPerm(perm.id)}
                          className={`p-2 rounded-xl border text-left flex items-start gap-2 cursor-pointer ${
                            checked
                              ? 'bg-[#DCFCE7] border-[#10B981]'
                              : 'bg-white border-[#CBD5E1]'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                              checked
                                ? 'bg-[#059669] border-[#059669] text-white'
                                : 'bg-white border-[#94A3B8]'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-display text-[11px] font-extrabold text-[#111827]">
                              {perm.label}
                            </span>
                            <span className="block text-[10px] text-[#475569]">{perm.hint}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={Boolean(busyAction)}
                className="w-full py-2.5 px-4 rounded-xl game-btn-blue font-display font-extrabold text-xs cursor-pointer"
              >
                {busyAction === 'save_role' ? 'Saving Access...' : 'Grant / Update Team Access'}
              </button>
            </form>

            {/* Current Active Team Roles */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#475569]">
                  Active QA &amp; Admin Team ({teamRoles.length})
                </h3>
                <button
                  type="button"
                  disabled={loadingRoles}
                  onClick={() => void refreshTeamRoles()}
                  className="inline-flex items-center gap-1 text-[11px] font-display font-extrabold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingRoles ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              <div className="space-y-2">
                {teamRoles.map((member) => {
                  const isSelf = member.uid === user?.uid;
                  const canRevoke = !member.isProtectedRoot && !isSelf;
                  return (
                    <div
                      key={member.uid}
                      className="rounded-2xl bg-white border-2 border-[#CBD5E1] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-xs font-extrabold text-[#111827]">
                            {member.displayLabel}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              member.role === 'super_admin'
                                ? 'bg-[#FEF9C3] border-[#D97706] text-[#92400E]'
                                : 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                            }`}
                          >
                            {member.role === 'super_admin' ? 'Super Admin' : 'QA Tester'}
                          </span>
                          {member.isProtectedRoot && (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#DCFCE7] border border-[#10B981] text-[10px] font-extrabold text-[#047857]">
                              <Lock className="w-2.5 h-2.5" />
                              Root
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[10px] text-[#64748B] truncate mt-0.5">
                          UID: {member.uid} ·{' '}
                          {member.role === 'super_admin'
                            ? 'All permissions'
                            : `${member.permissions.length} scoped permissions`}
                        </div>
                      </div>

                      {canRevoke && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setTargetUid(member.uid);
                              setDisplayLabel(member.displayLabel);
                              setGrantRole(member.role);
                              setGrantPerms(member.permissions);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#111827] text-[11px] font-display font-extrabold text-[#111827] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              runAction(`revoke_${member.uid}`, async () => {
                                await superUserRevokeAccess(member.uid);
                                await refreshTeamRoles();
                              })
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] hover:border-[#E11D48] text-[11px] font-display font-extrabold text-[#BE123C] cursor-pointer"
                          >
                            Revoke
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
