import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { App as CapacitorApp } from '@capacitor/app';
import {
  AlertTriangle,
  BarChart3,
  Coins,
  Crown,
  Flame,
  Gem,
  Gift,
  Home,
  LogOut,
  Play,
  ShieldCheck,
  Users,
  Volume2,
  VolumeX,
  WifiLow,
  WifiOff,
  X,
} from 'lucide-react';
import { AdaptiveBannerAd, AdMobModalHost, AdPolicyModal } from './components/AdMobOverlays';
import { FallingDiceBackdrop } from './components/AmbientPlayfulLayer';
import { AnimatedGameBackdrop } from './components/AnimatedGameBackdrop';
import { AtelierView } from './components/AtelierView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FriendsView } from './components/FriendsView';
import { LeaderboardView } from './components/LeaderboardView';
import { LobbyView } from './components/LobbyView';
import { LuckySpinModal } from './components/LuckySpinModal';
import { MatchArena } from './components/MatchArena';
import { PlayerAvatar } from './components/PlayerAvatar';
import { OfflineIndicator } from './components/PWAControls';
import { RewardsView } from './components/RewardsView';
import { isStandaloneLegalPath, StandaloneLegalPage } from './components/StandaloneLegalPage';
import { StoreRatingPrompt } from './components/StoreRatingPrompt';
import { SuperUserPanel } from './components/SuperUserPanel';
import { TournamentsView } from './components/TournamentsView';
import { AppProvider, useApp } from './contexts/AppContext';
import { isCapacitorNativeApp } from './firebase';
import { setGameplayScreenWakeLock } from './services/wakeLockService';
import { ActiveTab } from './types';

const MENU_TABS: { id: ActiveTab; label: string; icon: typeof Home }[] = [
  { id: 'lobby', label: 'Home', icon: Home },
  { id: 'friends', label: 'Friends', icon: Users },
  { id: 'leaderboard', label: 'Ranks', icon: BarChart3 },
  { id: 'tournaments', label: 'Crown Pass', icon: Crown },
  { id: 'rewards', label: 'Rewards', icon: Gift },
];

function LudoCrownShell() {
  const {
    isSignedIn,
    isSuperUser,
    hasAdminPermission,
    profile,
    wallet,
    activeTab,
    setActiveTab,
    soundMuted,
    toggleSoundMuted,
    backdropThemeId,
    activeRoom,
    myActiveRooms,
    networkQuality,
    lastSteppedOutRoomId,
    cancelRoomConnection,
    activeMatchConflict,
    dismissActiveMatchConflict,
    confirmExitAndStartNewMatch,
    rejoinActiveRoom,
    forfeitActiveRoom,
    offlineMatch,
    pausedOfflineSnapshot,
    resumeOfflineMatch,
    signingIn,
    signInWithGoogle,
    toast,
    friendships,
    incomingInvites,
    crownPassClaimableCount,
    referralClaimableCount,
    pendingStoreRatingPrompt,
    dismissStoreRatingPrompt,
  } = useApp();

  const [wheelOpen, setWheelOpen] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [conflictBusy, setConflictBusy] = useState(false);
  const [resumePromptRoomId, setResumePromptRoomId] = useState<string | null>(null);
  const [resumePromptBusy, setResumePromptBusy] = useState(false);
  const promptedResumeRoomIdsRef = useRef<Set<string>>(new Set());

  const isPlaying = activeTab === 'play';

  // Keep phone screen awake while playing or waiting inside a table so the device never auto-locks mid-match
  useEffect(() => {
    setGameplayScreenWakeLock(isPlaying);
    return () => {
      setGameplayScreenWakeLock(false);
    };
  }, [isPlaying]);

  useEffect(() => {
    if (!activeMatchConflict) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !conflictBusy) {
        dismissActiveMatchConflict();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMatchConflict, conflictBusy, dismissActiveMatchConflict]);

  // Android hardware back button handling when browsing Home, Friends, Ranks, Cups, Rewards, or Atelier
  const shellBackStateRef = useRef({
    isPlaying,
    activeTab,
    wheelOpen,
    policyOpen,
    qaOpen,
    resumePromptRoomId,
    resumePromptBusy,
    activeMatchConflict,
    conflictBusy,
    dismissActiveMatchConflict,
    setActiveTab,
  });
  shellBackStateRef.current = {
    isPlaying,
    activeTab,
    wheelOpen,
    policyOpen,
    qaOpen,
    resumePromptRoomId,
    resumePromptBusy,
    activeMatchConflict,
    conflictBusy,
    dismissActiveMatchConflict,
    setActiveTab,
  };

  useEffect(() => {
    if (!isCapacitorNativeApp()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    CapacitorApp.addListener('backButton', () => {
      const s = shellBackStateRef.current;
      // MatchArena owns the back button whenever the play tab is active
      if (s.isPlaying) return;
      if (s.activeMatchConflict) {
        if (!s.conflictBusy) s.dismissActiveMatchConflict();
        return;
      }
      if (s.resumePromptRoomId) {
        if (!s.resumePromptBusy) setResumePromptRoomId(null);
        return;
      }
      if (s.qaOpen) {
        setQaOpen(false);
        return;
      }
      if (s.policyOpen) {
        setPolicyOpen(false);
        return;
      }
      if (s.wheelOpen) {
        setWheelOpen(false);
        return;
      }
      const childBackEvent = new CustomEvent('ludo:hardware-back', { cancelable: true });
      if (!window.dispatchEvent(childBackEvent)) {
        return;
      }
      if (s.activeTab !== 'lobby') {
        s.setActiveTab('lobby');
        return;
      }
      CapacitorApp.minimizeApp().catch(() => {});
    })
      .then((h) => {
        handle = h;
      })
      .catch(() => {});
    return () => {
      handle?.remove().catch(() => {});
    };
  }, []);

  const primaryRunningRoom = activeRoom || myActiveRooms[0] || null;

  // When the user returns to the app after OS reload / switching away (e.g. sharing on WhatsApp),
  // automatically prompt them to rejoin their active waiting or playing table — except immediately
  // after they intentionally tapped "Step Out" (Home already displays the Rejoin banner cleanly).
  const coldActiveRoom = !isPlaying && !activeRoom ? myActiveRooms[0] || null : null;
  useEffect(() => {
    if (!isSignedIn || !coldActiveRoom || activeMatchConflict) {
      if (!coldActiveRoom && resumePromptRoomId) {
        setResumePromptRoomId(null);
      }
      return;
    }
    if (lastSteppedOutRoomId && coldActiveRoom.id === lastSteppedOutRoomId) {
      promptedResumeRoomIdsRef.current.add(coldActiveRoom.id);
      if (resumePromptRoomId === coldActiveRoom.id) {
        setResumePromptRoomId(null);
      }
      return;
    }
    if (!promptedResumeRoomIdsRef.current.has(coldActiveRoom.id)) {
      promptedResumeRoomIdsRef.current.add(coldActiveRoom.id);
      setResumePromptRoomId(coldActiveRoom.id);
    }
  }, [isSignedIn, coldActiveRoom, activeMatchConflict, resumePromptRoomId, lastSteppedOutRoomId]);

  const resumePromptRoom =
    resumePromptRoomId && !isPlaying && !activeMatchConflict
      ? myActiveRooms.find((r) => r.id === resumePromptRoomId) || null
      : null;

  const hasPausedOffline = Boolean(
    pausedOfflineSnapshot && pausedOfflineSnapshot.status === 'playing'
  );
  const showGlobalResumeStrip =
    !isPlaying &&
    (Boolean(offlineMatch) ||
      ((hasPausedOffline || Boolean(primaryRunningRoom)) && activeTab !== 'lobby'));

  const pendingFriendRequests = friendships.filter(
    (f) => f.status === 'pending' && f.recipientUid === profile.uid
  ).length;
  const friendsBadgeCount = incomingInvites.length + pendingFriendRequests + referralClaimableCount;

  const isWaitingRoom = isPlaying && activeRoom?.status === 'waiting';
  const isLiveMatchPlaying = isPlaying && !isWaitingRoom;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-[#111827] transition-colors duration-300">
      <AnimatedGameBackdrop
        backdropThemeId={backdropThemeId}
        paused={isLiveMatchPlaying}
      />
      <FallingDiceBackdrop paused={isLiveMatchPlaying} />

      {!isPlaying && (
        <div className="shrink-0 z-30">
          <AdaptiveBannerAd
            position="top"
            onInspectPolicy={() => setPolicyOpen(true)}
            onOpenRewards={() => setActiveTab('rewards')}
          />
        </div>
      )}

      {!isPlaying && (
        <header className="shrink-0 z-30 bg-white/98 border-b-2 border-[#BAE6FD] shadow-[0_2px_10px_rgba(37,99,235,0.08)] text-[#111827]">
          <div className="max-w-[1160px] mx-auto px-2.5 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-1.5 sm:gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('atelier')}
              className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 md:flex-initial cursor-pointer group min-h-[42px]"
              title="Customize Profile, Board & Account"
            >
              <PlayerAvatar
                avatarId={profile.avatarId}
                frameId={profile.avatarFrame}
                size="xs"
                alt={profile.displayName}
              />
              <div className="text-left min-w-0 flex-1">
                <div className="font-display text-xs sm:text-sm font-extrabold truncate text-[#111827] group-hover:text-[#2563EB] transition-colors leading-tight sm:max-w-[160px]">
                  {profile.displayName}
                </div>
                <div className="text-[10px] font-mono font-bold tabular-nums leading-none mt-0.5 text-[#2563EB] flex items-center gap-1 min-w-0 overflow-hidden">
                  <span className="truncate">LV.{profile.level} · {profile.elo} pts</span>
                  {profile.winStreak >= 2 && (
                    <span
                      className="inline-flex items-center gap-0.5 text-[#EA580C] font-black shrink-0"
                      title={`${profile.winStreak}-win streak`}
                    >
                      · <Flame className="w-2.5 h-2.5 fill-current" />
                      {profile.winStreak}
                    </span>
                  )}
                </div>
              </div>
            </button>

            <nav
              aria-label="Game menu"
              className="hidden md:flex items-center gap-1 p-1 rounded-2xl border-2 bg-[#E0F2FE] border-[#111827] shadow-[0_2px_0_#111827]"
            >
              {MENU_TABS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const badgeCount =
                  item.id === 'friends'
                    ? friendsBadgeCount
                    : item.id === 'tournaments'
                      ? crownPassClaimableCount
                      : 0;
                const showBadge = badgeCount > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-display font-extrabold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-gradient-to-b from-[#38BDF8] to-[#1D4ED8] text-white border border-[#111827] shadow-xs'
                        : 'text-[#1E293B] hover:text-[#111827] hover:bg-white/90'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                    {showBadge && (
                      <span className="ml-0.5 inline-flex items-center justify-center min-w-[17px] h-[17px] px-1 rounded-full bg-gradient-to-b from-[#F43F5E] to-[#BE123C] text-white text-[10px] font-mono font-extrabold border border-[#111827]">
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('rewards')}
                className="flex items-center gap-1 rounded-xl bg-gradient-to-b from-[#FFF066] to-[#FACC15] border-2 border-[#111827] shadow-[0_2px_0_#111827] text-[11px] sm:text-xs font-mono font-extrabold tabular-nums text-[#111827] cursor-pointer hover:brightness-105 transition-all px-2.5 py-1.5"
                title="Open Rewards & Coin Refill"
              >
                <Coins className="w-3.5 h-3.5 shrink-0 text-[#B45309]" />
                <span>{wallet.coins.toLocaleString()}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('atelier')}
                className="hidden sm:flex px-2.5 py-1.5 text-xs items-center gap-1 rounded-xl bg-gradient-to-b from-[#FFE4EC] to-[#FDA4AF] border-2 border-[#111827] shadow-[0_2px_0_#111827] font-mono font-extrabold tabular-nums text-[#111827] cursor-pointer hover:brightness-105 transition-all"
                title="Open Atelier & Cosmetic Shop"
              >
                <Gem className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
                <span>{wallet.gems}</span>
              </button>

              {isSignedIn &&
                isSuperUser &&
                (hasAdminPermission('qa_studio') || hasAdminPermission('manage_roles')) && (
                <button
                  type="button"
                  onClick={() => setQaOpen(true)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-b from-[#DCFCE7] to-[#86EFAC] border-2 border-[#111827] shadow-[0_2px_0_#111827] text-[11px] font-display font-extrabold text-[#166534] cursor-pointer hover:brightness-105 transition-all"
                  title="Open Super User QA Studio"
                  aria-label="Open Super User QA Studio"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>QA</span>
                </button>
              )}

              {networkQuality !== 'good' && (
                <span
                  role="status"
                  title={
                    networkQuality === 'offline'
                      ? 'Offline — no internet connection'
                      : 'Poor network — live sync may be slower'
                  }
                  aria-label={
                    networkQuality === 'offline' ? 'No internet connection' : 'Poor network connection'
                  }
                  className={`min-h-[34px] px-2 py-1 rounded-xl border-2 inline-flex items-center gap-1 text-[10px] font-display font-extrabold shrink-0 ${
                    networkQuality === 'offline'
                      ? 'bg-[#FEE2E2] border-[#DC2626] text-[#B91C1C]'
                      : 'bg-[#FEF3C7] border-[#D97706] text-[#B45309]'
                  }`}
                >
                  {networkQuality === 'offline' ? (
                    <WifiOff className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <WifiLow className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                  )}
                  <span className="hidden sm:inline">
                    {networkQuality === 'offline' ? 'Offline' : 'Weak Net'}
                  </span>
                </span>
              )}

              <button
                type="button"
                onClick={toggleSoundMuted}
                className="min-h-[38px] min-w-[38px] p-1.5 sm:p-2 rounded-xl border-2 bg-white hover:bg-[#F1F5F9] border-[#CBD5E1] hover:border-[#111827] text-[#111827] cursor-pointer flex items-center justify-center transition-colors"
                aria-label={soundMuted ? 'Unmute game audio' : 'Mute game audio'}
              >
                {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              {!isSignedIn && (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={signInWithGoogle}
                  className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl font-display font-extrabold text-[11px] sm:text-xs whitespace-nowrap cursor-pointer disabled:opacity-60 game-btn-blue"
                >
                  {signingIn ? 'Signing in...' : 'Sign In'}
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {showGlobalResumeStrip && (
        <div className="relative shrink-0 z-20 px-3 py-1.5 bg-[#FEF9C3] border-b-2 border-[#111827] text-[#111827]">
          <div className="max-w-[1160px] mx-auto flex items-center justify-between gap-2 text-xs">
            <span className="font-bold truncate text-[#111827]">
              {primaryRunningRoom
                ? `Live table ${primaryRunningRoom.roomCode} is ${
                    primaryRunningRoom.status === 'playing'
                      ? 'running (Auto-Play active).'
                      : 'waiting for players.'
                  }`
                : hasPausedOffline && pausedOfflineSnapshot
                  ? `Paused ${pausedOfflineSnapshot.noMercy?.enabled ? 'No Mercy ' : ''}match · Turn ${
                      pausedOfflineSnapshot.turnCount + 1
                    }.`
                  : 'Match paused on the board.'}
            </span>
            <button
              type="button"
              onClick={() => {
                if (primaryRunningRoom && !activeRoom) {
                  rejoinActiveRoom(primaryRunningRoom.id);
                } else if (!offlineMatch && hasPausedOffline) {
                  resumeOfflineMatch();
                } else {
                  setActiveTab('play');
                }
              }}
              className="px-3 py-1.5 min-h-[36px] rounded-lg font-display font-extrabold text-[11px] whitespace-nowrap cursor-pointer game-btn-blue"
            >
              {primaryRunningRoom ? 'Rejoin' : 'Resume'}
            </button>
          </div>
        </div>
      )}

      <main className="relative flex-1 min-h-0 w-full overflow-y-auto no-scrollbar">
        <ErrorBoundary
          autoRecover
          resetKey={activeTab}
          onReset={() => {
            cancelRoomConnection();
            setActiveTab('lobby');
          }}
        >
          {activeTab === 'lobby' && (
            <LobbyView
              onOpenWheel={() => setWheelOpen(true)}
              onOpenAdPolicy={() => setPolicyOpen(true)}
            />
          )}
          {activeTab === 'friends' && <FriendsView />}
          {activeTab === 'play' && <MatchArena />}
          {activeTab === 'tournaments' && <TournamentsView />}
          {activeTab === 'leaderboard' && <LeaderboardView />}
          {activeTab === 'rewards' && <RewardsView />}
          {activeTab === 'atelier' && <AtelierView onOpenAdPolicy={() => setPolicyOpen(true)} />}
        </ErrorBoundary>
      </main>

      {!isPlaying && (
        <nav
          aria-label="Mobile game navigation"
          className="md:hidden shrink-0 z-30 h-14 grid grid-cols-5 bg-white border-t-2 border-[#BAE6FD] text-[#64748B]"
        >
          {MENU_TABS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badgeCount =
              item.id === 'friends'
                ? friendsBadgeCount
                : item.id === 'tournaments'
                  ? crownPassClaimableCount
                  : 0;
            const showBadge = badgeCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-display font-extrabold cursor-pointer transition-colors ${
                  active ? 'text-[#2563EB]' : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                <span
                  className={`relative px-2.5 py-0.5 rounded-xl transition-colors ${
                    active ? 'bg-[#DBEAFE] border border-[#60A5FA]' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {showBadge && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-gradient-to-b from-[#F43F5E] to-[#BE123C] text-white text-[9px] font-mono font-extrabold flex items-center justify-center border border-[#111827]">
                      {badgeCount}
                    </span>
                  )}
                </span>
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-14 left-3 right-3 sm:left-auto sm:right-6 z-50 sm:max-w-xs px-4 py-2.5 rounded-2xl border-2 border-[#111827] shadow-[0_4px_0_#111827] text-xs font-extrabold animate-pop-in ${
            toast.tone === 'error'
              ? 'bg-[#E11D48] text-white'
              : toast.tone === 'success'
                ? 'bg-[#FACC15] text-[#111827]'
                : 'bg-[#1D4ED8] text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      {!(isPlaying && activeRoom) && <OfflineIndicator />}
      <LuckySpinModal open={wheelOpen} onClose={() => setWheelOpen(false)} />
      <AdPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
      <AdMobModalHost />
      {isSignedIn &&
        isSuperUser &&
        (hasAdminPermission('qa_studio') || hasAdminPermission('manage_roles')) && (
          <SuperUserPanel open={qaOpen} onClose={() => setQaOpen(false)} />
        )}

      {activeMatchConflict &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] bg-[#0F172A]/70 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Active match already running"
            onClick={(e) => {
              if (e.target === e.currentTarget && !conflictBusy) {
                dismissActiveMatchConflict();
              }
            }}
          >
            <div className="w-full max-w-sm rounded-3xl p-5 space-y-4 animate-pop-in bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] text-[#111827]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-[#FEF3C7] border-2 border-[#111827] flex items-center justify-center text-[#D97706] shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold leading-tight text-[#111827]">
                      Active Match Running
                    </h2>
                    <p className="text-[11px] font-mono font-bold text-[#1D4ED8]">
                      Room {activeMatchConflict.room.roomCode} · {activeMatchConflict.room.maxPlayers}P{' '}
                      {activeMatchConflict.room.mode === 'quick' ? 'Quick' : 'Classic'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={conflictBusy}
                  onClick={dismissActiveMatchConflict}
                  className="min-h-[38px] min-w-[38px] p-1.5 rounded-xl border bg-[#F1F5F9] border-[#CBD5E1] text-[#334155] cursor-pointer disabled:opacity-50 flex items-center justify-center"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl p-3 text-xs leading-relaxed border bg-[#FEF9C3] border-[#FACC15] text-[#713F12]">
                You can only play <strong>one match at a time</strong>. Rejoin your current table,
                or permanently exit it to start a new game.{' '}
                {activeMatchConflict.room.status === 'playing' && (
                  <strong>Exiting forfeits all rewards from the current match.</strong>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={conflictBusy}
                  onClick={async () => {
                    const roomId = activeMatchConflict.room.id;
                    dismissActiveMatchConflict();
                    await rejoinActiveRoom(roomId);
                  }}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl btn-gloss-sheen font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 game-btn-blue"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Rejoin Table {activeMatchConflict.room.roomCode}</span>
                </button>
                <button
                  type="button"
                  disabled={conflictBusy}
                  onClick={async () => {
                    setConflictBusy(true);
                    try {
                      await confirmExitAndStartNewMatch();
                    } finally {
                      setConflictBusy(false);
                    }
                  }}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl border-2 font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] border-[#111827] shadow-[0_3px_0_#111827]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>
                    {conflictBusy
                      ? 'Exiting & Starting...'
                      : `Exit Current Match & ${activeMatchConflict.actionLabel}`}
                  </span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {resumePromptRoom &&
        createPortal(
          <div
            className="fixed inset-0 z-[78] bg-[#0F172A]/70 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Active table available to rejoin"
            onClick={(e) => {
              if (e.target === e.currentTarget && !resumePromptBusy) {
                setResumePromptRoomId(null);
              }
            }}
          >
            <div className="w-full max-w-sm rounded-3xl p-5 space-y-4 animate-pop-in bg-white border-2 border-[#111827] shadow-[0_6px_0_#111827] text-[#111827]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-b from-[#1EA84C] to-[#166534] border-2 border-[#111827] flex items-center justify-center text-white shrink-0">
                    <Play className="w-5 h-5 fill-current" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold leading-tight text-[#111827]">
                      {resumePromptRoom.status === 'waiting'
                        ? 'Your Table Is Still Open'
                        : 'Active Match Running'}
                    </h2>
                    <p className="text-[11px] font-mono font-bold text-[#1D4ED8]">
                      Table {resumePromptRoom.roomCode} · {resumePromptRoom.maxPlayers}P{' '}
                      {resumePromptRoom.mode === 'quick' ? 'Quick' : 'Classic'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={resumePromptBusy}
                  onClick={() => setResumePromptRoomId(null)}
                  className="min-h-[38px] min-w-[38px] p-1.5 rounded-xl border bg-[#F1F5F9] border-[#CBD5E1] text-[#334155] cursor-pointer disabled:opacity-50 flex items-center justify-center"
                  aria-label="Dismiss"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl p-3 text-xs leading-relaxed border bg-[#ECFDF5] border-[#34D399] text-[#065F46]">
                {resumePromptRoom.status === 'waiting' ? (
                  <>
                    Table <strong>{resumePromptRoom.roomCode}</strong> is waiting with{' '}
                    <strong>
                      {resumePromptRoom.seats.length}/{resumePromptRoom.maxPlayers}
                    </strong>{' '}
                    seats joined. Jump back in to invite friends or start playing!
                  </>
                ) : (
                  <>
                    Your live match in table <strong>{resumePromptRoom.roomCode}</strong> is still
                    in progress (Turn {resumePromptRoom.turnCount + 1}). Tap Rejoin to take back
                    control!
                  </>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={resumePromptBusy}
                  onClick={async () => {
                    const roomId = resumePromptRoom.id;
                    setResumePromptBusy(true);
                    try {
                      setResumePromptRoomId(null);
                      await rejoinActiveRoom(roomId);
                    } finally {
                      setResumePromptBusy(false);
                    }
                  }}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl btn-gloss-sheen font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 game-btn-blue"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {resumePromptBusy
                      ? 'Rejoining...'
                      : `Rejoin Table ${resumePromptRoom.roomCode}`}
                  </span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={resumePromptBusy}
                    onClick={() => setResumePromptRoomId(null)}
                    className="min-h-[40px] py-2 px-3 rounded-2xl border-2 border-[#CBD5E1] hover:border-[#111827] bg-[#F8FAFC] font-display font-extrabold text-xs text-[#334155] cursor-pointer disabled:opacity-60"
                  >
                    Stay on Home
                  </button>
                  <button
                    type="button"
                    disabled={resumePromptBusy}
                    onClick={async () => {
                      const roomId = resumePromptRoom.id;
                      setResumePromptBusy(true);
                      try {
                        await forfeitActiveRoom(roomId);
                        setResumePromptRoomId(null);
                      } finally {
                        setResumePromptBusy(false);
                      }
                    }}
                    className="min-h-[40px] py-2 px-3 rounded-2xl border-2 border-[#111827] bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] font-display font-extrabold text-xs inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>
                      {resumePromptRoom.status === 'waiting' ? 'Close Table' : 'Exit Match'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      <StoreRatingPrompt
        open={
          pendingStoreRatingPrompt &&
          activeTab === 'lobby' &&
          !isPlaying &&
          !activeMatchConflict &&
          !resumePromptRoom
        }
        totalWins={profile.wins}
        onClose={dismissStoreRatingPrompt}
      />
    </div>
  );
}

export default function App() {
  if (typeof window !== 'undefined' && isStandaloneLegalPath(window.location.pathname)) {
    return (
      <ErrorBoundary>
        <StandaloneLegalPage />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <AppProvider>
        <LudoCrownShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
