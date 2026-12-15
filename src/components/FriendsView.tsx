import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Gift,
  RefreshCw,
  Search,
  Send,
  Shuffle,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatPlayerTag, FRIENDS_TABLE_STUDIO_IMAGE } from '../data/catalog';
import {
  formatInviteCountdown,
  getInviteRemainingMs,
  resolvePlayerPresence,
} from '../services/firestoreService';
import { PlayerAvatar } from './PlayerAvatar';
import { ReferralInviteCard } from './ReferralInviteCard';

type FriendsSubTab = 'friends' | 'invite' | 'requests' | 'find';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'PL';
}

const AVATAR_TONES = [
  'bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8] text-white',
  'bg-gradient-to-b from-[#1EA84C] to-[#166534] text-white',
  'bg-gradient-to-b from-[#FFF066] to-[#F59E0B] text-[#111827]',
  'bg-gradient-to-b from-[#F43F5E] to-[#BE123C] text-white',
];

export function FriendsView() {
  const {
    isSignedIn,
    profile,
    leaderboard,
    refreshLeaderboard,
    friendships,
    incomingInvites,
    sendFriendRequest,
    acceptFriend,
    removeFriend,
    inviteFriendToPlay,
    acceptRoomInvite,
    declineRoomInvite,
    signingIn,
    signInWithGoogle,
    presenceNowMs,
    referralClaimableCount,
    pendingReferralCode,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<FriendsSubTab>(() =>
    pendingReferralCode ? 'invite' : 'friends'
  );
  const [desktopMode, setDesktopMode] = useState<'squad' | 'invite'>(() =>
    pendingReferralCode ? 'invite' : 'squad'
  );
  const [friendFilter, setFriendFilter] = useState('');
  const [query, setQuery] = useState('');
  const [showAllDirectory, setShowAllDirectory] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(() => Math.floor(Math.random() * 10_000));
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedTag, setCopiedTag] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const myTag = formatPlayerTag(profile.uid, profile.displayName);

  useEffect(() => {
    if (isSignedIn) {
      refreshLeaderboard().catch(() => {});
    }
  }, [isSignedIn, refreshLeaderboard]);

  useEffect(() => {
    if (pendingReferralCode) {
      setActiveTab('invite');
      setDesktopMode('invite');
    }
  }, [pendingReferralCode]);

  const acceptedFriends = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships]
  );

  const incomingFriendRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.recipientUid === profile.uid),
    [friendships, profile.uid]
  );

  const outgoingFriendRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.requesterUid === profile.uid),
    [friendships, profile.uid]
  );

  const totalRequestsCount = incomingFriendRequests.length + outgoingFriendRequests.length;

  const connectedUids = useMemo(() => {
    const set = new Set<string>([profile.uid]);
    friendships.forEach((f) => {
      f.pairUids.forEach((u) => set.add(u));
    });
    return set;
  }, [friendships, profile.uid]);

  const profileLookup = useMemo(() => {
    const map = new Map<string, (typeof leaderboard)[number]>();
    leaderboard.forEach((p) => map.set(p.uid, p));
    return map;
  }, [leaderboard]);

  const acceptedFriendsWithPresence = useMemo(() => {
    return acceptedFriends
      .map((f) => {
        const isRequester = f.requesterUid === profile.uid;
        const friendUid = isRequester ? f.recipientUid : f.requesterUid;
        const friendName = isRequester ? f.recipientName : f.requesterName;
        const friendProfile = profileLookup.get(friendUid);
        const presence = resolvePlayerPresence(friendProfile, presenceNowMs);
        return {
          friendship: f,
          friendUid,
          friendName,
          friendProfile,
          presence,
        };
      })
      .sort((a, b) => {
        const rank = (s: 'online' | 'in_match' | 'offline') =>
          s === 'online' ? 0 : s === 'in_match' ? 1 : 2;
        const diff = rank(a.presence.status) - rank(b.presence.status);
        if (diff !== 0) return diff;
        return (b.friendProfile?.lastActiveMs || 0) - (a.friendProfile?.lastActiveMs || 0);
      });
  }, [acceptedFriends, profile.uid, profileLookup, presenceNowMs]);

  const filteredFriends = useMemo(() => {
    const q = friendFilter.trim().toLowerCase();
    if (!q) return acceptedFriendsWithPresence;
    return acceptedFriendsWithPresence.filter((entry) =>
      entry.friendName.toLowerCase().includes(q)
    );
  }, [acceptedFriendsWithPresence, friendFilter]);

  const onlineFriendsCount = useMemo(
    () => acceptedFriendsWithPresence.filter((e) => e.presence.isOnline).length,
    [acceptedFriendsWithPresence]
  );

  const unconnectedPlayers = useMemo(
    () => leaderboard.filter((p) => !connectedUids.has(p.uid)),
    [leaderboard, connectedUids]
  );

  const discoverResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return unconnectedPlayers;
    return unconnectedPlayers.filter((p) => {
      const tag = formatPlayerTag(p.uid, p.displayName).toLowerCase();
      return p.displayName.toLowerCase().includes(q) || tag.includes(q);
    });
  }, [unconnectedPlayers, query]);

  const suggestedPlayers = useMemo(() => {
    if (unconnectedPlayers.length === 0) return [];
    const copy = [...unconnectedPlayers];
    let s = shuffleSeed || 1;
    for (let i = copy.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const j = s % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, 6);
  }, [unconnectedPlayers, shuffleSeed]);

  const visibleDiscoverList = query.trim()
    ? discoverResults
    : showAllDirectory
      ? unconnectedPlayers
      : suggestedPlayers;

  const handleCopyTag = async () => {
    try {
      await navigator.clipboard.writeText(myTag);
      setCopiedTag(true);
      showToast(`Player tag ${myTag} copied!`, 'success');
      window.setTimeout(() => setCopiedTag(false), 1800);
    } catch {
      showToast(`Your player tag is ${myTag}`, 'info');
    }
  };

  const handleRefreshDirectory = async () => {
    if (!isSignedIn) return;
    setRefreshing(true);
    try {
      await refreshLeaderboard();
    } finally {
      setRefreshing(false);
    }
  };

  const handleShuffleRandom = () => {
    setShowAllDirectory(false);
    setShuffleSeed((prev) => prev + 1 + Math.floor(Math.random() * 997));
  };

  const handleInviteFriend = async (friendUid: string, friendName: string) => {
    setBusyUid(friendUid);
    try {
      await inviteFriendToPlay(friendUid, friendName);
    } finally {
      setBusyUid(null);
    }
  };

  const handleAddPlayer = async (target: (typeof leaderboard)[number]) => {
    setBusyUid(target.uid);
    try {
      await sendFriendRequest(target);
    } finally {
      setBusyUid(null);
    }
  };

  const handleJumpToFindPlayers = () => {
    setActiveTab('find');
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);
  };

  const renderFriendsListPanel = () => (
    <section className="studio-card rounded-3xl overflow-hidden">
      <div className="px-4 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-extrabold text-[#111827]">My Friends</h2>
          <p className="text-xs text-[#64748B]">
            {onlineFriendsCount} online · {acceptedFriendsWithPresence.length}{' '}
            {acceptedFriendsWithPresence.length === 1 ? 'friend' : 'friends'}
          </p>
        </div>

        {acceptedFriendsWithPresence.length > 5 && (
          <div className="relative w-40 sm:w-48">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={friendFilter}
              onChange={(e) => setFriendFilter(e.target.value)}
              placeholder="Filter friends"
              className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-medium text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
            />
            {friendFilter && (
              <button
                type="button"
                onClick={() => setFriendFilter('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#111827] cursor-pointer"
                aria-label="Clear friend filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {acceptedFriendsWithPresence.length === 0 ? (
        <div className="p-7 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] border-2 border-[#111827] mx-auto flex items-center justify-center">
            <Users className="w-5 h-5 text-[#1D4ED8]" />
          </div>
          <div className="space-y-1">
            <div className="font-display text-base font-extrabold text-[#111827]">
              No friends added yet
            </div>
            <p className="text-xs text-[#64748B] max-w-xs mx-auto leading-relaxed">
              Add players by name or #tag to see when they are online and invite them in one tap.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleJumpToFindPlayers}
              className="min-h-[42px] px-4 py-2 rounded-2xl font-display font-extrabold text-xs game-btn-blue inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Find Players</span>
            </button>
            <button
              type="button"
              onClick={handleCopyTag}
              className="min-h-[42px] px-4 py-2 rounded-2xl font-display font-extrabold text-xs game-btn-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedTag ? (
                <Check className="w-3.5 h-3.5 text-[#059669]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#1D4ED8]" />
              )}
              <span>Copy Tag</span>
            </button>
          </div>
        </div>
      ) : filteredFriends.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#64748B]">
          No friends matching &ldquo;{friendFilter}&rdquo;.
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0]">
          {filteredFriends.map((entry, idx) => {
            const { friendship, friendUid, friendName, friendProfile, presence } = entry;
            const winRate =
              friendProfile && friendProfile.gamesPlayed > 0
                ? Math.round((friendProfile.wins / friendProfile.gamesPlayed) * 100)
                : null;
            const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
            const dotClass =
              presence.status === 'online'
                ? 'bg-[#10B981]'
                : presence.status === 'in_match'
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#94A3B8]';

            return (
              <div
                key={friendship.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC]/80 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    {friendProfile?.avatarId ? (
                      <div className={presence.isOnline ? '' : 'opacity-70 grayscale-[25%]'}>
                        <PlayerAvatar
                          avatarId={friendProfile.avatarId}
                          frameId={friendProfile.avatarFrame}
                          size="xs"
                          alt={friendName}
                        />
                      </div>
                    ) : (
                      <div
                        className={`w-10 h-10 rounded-full border-2 border-[#111827] ${tone} font-display font-black text-xs flex items-center justify-center ${
                          presence.isOnline ? '' : 'opacity-65 grayscale-[30%]'
                        }`}
                      >
                        {getInitials(friendName)}
                      </div>
                    )}
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ${dotClass} border-2 border-white`}
                      title={presence.label}
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="font-display text-sm font-extrabold text-[#111827] truncate">
                      {friendName}
                    </div>
                    <div className="text-xs text-[#64748B] truncate tabular-nums">
                      <span
                        className={
                          presence.status === 'online'
                            ? 'font-bold text-[#059669]'
                            : presence.status === 'in_match'
                              ? 'font-bold text-[#D97706]'
                              : 'text-[#94A3B8]'
                        }
                      >
                        {presence.label}
                      </span>
                      {winRate !== null ? ` · ${winRate}% win` : ''}
                      {friendProfile ? ` · ${friendProfile.elo.toLocaleString()} pts` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyUid === friendUid}
                    onClick={() => handleInviteFriend(friendUid, friendName)}
                    title={
                      presence.isOnline
                        ? `Invite ${friendName} to play`
                        : `${friendName} is offline — invite expires in 2 min`
                    }
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl font-display font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap touch-manipulation ${
                      presence.isOnline
                        ? 'game-btn-blue'
                        : 'bg-[#F8FAFC] hover:bg-white text-[#475569] border-2 border-[#CBD5E1]'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>{busyUid === friendUid ? 'Sending...' : 'Invite'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFriend(friendship.id)}
                    className="min-h-[40px] min-w-[40px] rounded-xl text-[#94A3B8] hover:text-[#E11D48] hover:bg-[#FEE2E2] transition-colors inline-flex items-center justify-center cursor-pointer touch-manipulation"
                    aria-label={`Remove ${friendName}`}
                    title="Remove friend"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  const renderRequestsPanel = () => (
    <section className="studio-card rounded-3xl overflow-hidden">
      <div className="px-4 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-extrabold text-[#111827]">Friend Requests</h2>
          <p className="text-xs text-[#64748B]">
            {incomingFriendRequests.length} incoming · {outgoingFriendRequests.length} sent
          </p>
        </div>
      </div>

      {totalRequestsCount === 0 ? (
        <div className="p-7 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-[#F1F5F9] border-2 border-[#CBD5E1] mx-auto flex items-center justify-center">
            <UserCheck className="w-5 h-5 text-[#64748B]" />
          </div>
          <div className="font-display text-sm font-extrabold text-[#111827]">
            No pending requests
          </div>
          <p className="text-xs text-[#64748B] max-w-xs mx-auto">
            When someone sends you a friend request, it will appear right here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0]">
          {incomingFriendRequests.map((req) => (
            <div
              key={req.id}
              className="px-4 py-3 flex items-center justify-between gap-3 bg-[#EFF6FF]/40"
            >
              <div className="flex items-center gap-3 min-w-0">
                <PlayerAvatar
                  avatarId={req.requesterAvatarId}
                  frameId="frame_brass"
                  size="xs"
                  alt={req.requesterName}
                />
                <div className="min-w-0">
                  <div className="font-display text-sm font-extrabold text-[#111827] truncate">
                    {req.requesterName}
                  </div>
                  <div className="text-xs text-[#1D4ED8] font-semibold">Incoming request</div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => acceptFriend(req.id, req.requesterName)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl font-display font-extrabold text-xs game-btn-green inline-flex items-center gap-1 cursor-pointer whitespace-nowrap touch-manipulation"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Accept</span>
                </button>
                <button
                  type="button"
                  onClick={() => removeFriend(req.id)}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white border-2 border-[#CBD5E1] text-[#64748B] hover:border-[#111827] hover:text-[#E11D48] inline-flex items-center justify-center cursor-pointer touch-manipulation"
                  aria-label={`Decline ${req.requesterName}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          {outgoingFriendRequests.map((req) => (
            <div
              key={req.id}
              className="px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[#475569] font-display font-extrabold text-xs flex items-center justify-center shrink-0">
                  {getInitials(req.recipientName)}
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-[#111827] truncate">
                    {req.recipientName}
                  </div>
                  <div className="text-xs text-[#64748B]">Sent · Waiting for reply</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => removeFriend(req.id)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#CBD5E1] hover:border-[#E11D48] text-xs font-bold text-[#64748B] hover:text-[#E11D48] cursor-pointer transition-colors shrink-0 touch-manipulation"
              >
                Cancel
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  const renderFindPlayersPanel = () => (
    <section className="studio-card rounded-3xl overflow-hidden">
      <div className="p-4 border-b border-[#E2E8F0] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-extrabold text-[#111827]">Find Players</h2>
          <button
            type="button"
            onClick={handleRefreshDirectory}
            className="min-h-[36px] min-w-[36px] rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] inline-flex items-center justify-center cursor-pointer transition-colors"
            aria-label="Refresh player list"
            title="Refresh players"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Clean Single Search Field */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or #tag"
            className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] focus:border-[#111827] focus:bg-white text-sm font-medium text-[#111827] placeholder:text-[#94A3B8] focus:outline-none transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] inline-flex items-center justify-center text-[#64748B] hover:text-[#111827] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Quiet Sub-Controls: Suggested vs All + Shuffle */}
        {!query.trim() && unconnectedPlayers.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#64748B]">
              {showAllDirectory
                ? `All players (${unconnectedPlayers.length})`
                : 'Suggested players'}
            </span>
            <div className="flex items-center gap-3">
              {!showAllDirectory && unconnectedPlayers.length > 6 && (
                <button
                  type="button"
                  onClick={handleShuffleRandom}
                  className="inline-flex items-center gap-1 font-bold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Shuffle</span>
                </button>
              )}
              {unconnectedPlayers.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllDirectory((prev) => !prev)}
                  className="font-bold text-[#334155] hover:text-[#111827] hover:underline cursor-pointer"
                >
                  {showAllDirectory ? 'Show fewer' : `View all (${unconnectedPlayers.length})`}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {visibleDiscoverList.length === 0 ? (
        <div className="p-6 text-center space-y-1.5">
          <div className="font-display text-sm font-extrabold text-[#111827]">
            {query.trim() ? 'No matching players' : 'Everyone is already in your squad'}
          </div>
          <p className="text-xs text-[#64748B]">
            Share your tag <span className="font-mono font-bold text-[#111827]">{myTag}</span> so
            friends can find you directly.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#F1F5F9] max-h-[420px] overflow-y-auto">
          {visibleDiscoverList.map((p) => {
            const pTag = formatPlayerTag(p.uid, p.displayName);
            const pRate = p.gamesPlayed > 0 ? Math.round((p.wins / p.gamesPlayed) * 100) : 0;
            return (
              <div
                key={p.uid}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC]/80 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar
                    avatarId={p.avatarId}
                    frameId={p.avatarFrame}
                    size="xs"
                    alt={p.displayName}
                  />
                  <div className="min-w-0">
                    <div className="font-display text-sm font-extrabold text-[#111827] truncate">
                      {p.displayName}
                    </div>
                    <div className="text-[11px] font-mono text-[#64748B] truncate tabular-nums">
                      {pTag} · {p.elo.toLocaleString()} pts · {pRate}% win
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyUid === p.uid}
                  onClick={() => handleAddPlayer(p)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl font-display font-extrabold text-xs game-btn-blue cursor-pointer disabled:opacity-60 shrink-0 whitespace-nowrap touch-manipulation"
                >
                  {busyUid === p.uid ? 'Adding...' : '+ Add'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-4 sm:py-5 pb-8 space-y-4">
      {/* Compact Header + One-Tap Player Tag Copy */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111827] tracking-tight leading-tight">
            Friends
          </h1>
          <p className="text-xs text-[#475569] mt-0.5 truncate">
            {isSignedIn
              ? `${onlineFriendsCount} online · ${acceptedFriendsWithPresence.length} ${
                  acceptedFriendsWithPresence.length === 1 ? 'friend' : 'friends'
                }`
              : 'Add friends and send instant table invites'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyTag}
          className="min-h-[40px] px-3.5 py-1.5 rounded-2xl bg-white border-2 border-[#111827] shadow-[0_2px_0_#111827] hover:bg-[#F8FAFC] active:translate-y-0.5 transition-transform inline-flex items-center gap-1.5 text-xs font-mono font-extrabold text-[#111827] cursor-pointer shrink-0 whitespace-nowrap touch-manipulation"
          title="Copy your Player Tag"
        >
          <span>{myTag}</span>
          {copiedTag ? (
            <Check className="w-3.5 h-3.5 text-[#059669]" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-[#1D4ED8]" />
          )}
        </button>
      </div>

      {/* Guest Sign-In Gate — Illustrated Banner + Clean CTA */}
      {!isSignedIn ? (
        <section className="studio-card rounded-3xl overflow-hidden max-w-xl mx-auto">
          <div className="relative h-36 sm:h-44 w-full overflow-hidden bg-gradient-to-br from-[#38BDF8] via-[#60A5FA] to-[#FACC15] border-b-2 border-[#111827]">
            <img
              src={FRIENDS_TABLE_STUDIO_IMAGE}
              alt="Four cheering Ludo pawns celebrating around a glowing golden die"
              draggable={false}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center select-none animate-art-breathe"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-[45%] opacity-25 mix-blend-soft-light animate-sun-spin"
              style={{
                background:
                  'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.9) 0deg 14deg, transparent 14deg 28deg)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent animate-shine-sweep"
            />
          </div>
          <div className="p-6 text-center space-y-4">
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-extrabold text-[#111827]">
                Sign in to build your squad &amp; Invite Friends
              </h2>
              <p className="text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
                Add friends, send instant table invites, and earn{' '}
                <strong className="text-[#111827]">+2,500 Coins &amp; +15 Gems</strong> for every friend who joins with your invite code!
              </p>
            </div>
            {pendingReferralCode && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF9C3] border-2 border-[#111827] text-xs font-mono font-extrabold text-[#111827]">
                <Gift className="w-3.5 h-3.5 text-[#059669]" />
                <span>Invite Code {pendingReferralCode} Ready (+2,000 Coins &amp; 10 Gems)</span>
              </div>
            )}
            <div>
              <button
                type="button"
                disabled={signingIn}
                onClick={signInWithGoogle}
                className="min-h-[46px] px-6 py-2.5 rounded-2xl font-display font-extrabold text-sm game-btn-blue cursor-pointer disabled:opacity-60 touch-manipulation"
              >
                {signingIn ? 'Signing in...' : 'Sign In with Google'}
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Live Table Invites — Only Shown When Active (Zero Idle Clutter) */}
          {incomingInvites.length > 0 && (
            <section className="space-y-2">
              {incomingInvites.map((invite, idx) => {
                const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
                const remainingMs = getInviteRemainingMs(invite, presenceNowMs);
                return (
                  <div
                    key={invite.id}
                    className="rounded-3xl bg-gradient-to-r from-[#FFF599] via-[#FDE047] to-[#FEF08A] border-2 border-[#111827] shadow-[0_4px_0_#111827] px-4 py-3 flex items-center justify-between gap-3 animate-pop-in"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full border-2 border-[#111827] ${tone} font-display font-black text-xs flex items-center justify-center shrink-0`}
                      >
                        {getInitials(invite.fromName)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm sm:text-base font-extrabold text-[#111827] truncate">
                          {invite.fromName} invited you to play
                        </div>
                        <div className="font-mono text-xs text-[#334155] font-bold truncate tabular-nums">
                          {invite.roomCode} · {invite.seatsCount}/{invite.maxPlayers} seats ·{' '}
                          {formatInviteCountdown(remainingMs)} left
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => acceptRoomInvite(invite)}
                        className="min-h-[42px] px-4 py-2 rounded-2xl font-display font-extrabold text-xs game-btn-blue cursor-pointer whitespace-nowrap touch-manipulation"
                      >
                        Join
                      </button>
                      <button
                        type="button"
                        onClick={() => declineRoomInvite(invite.id)}
                        className="min-h-[42px] min-w-[42px] rounded-2xl bg-white border-2 border-[#111827] text-[#475569] hover:text-[#E11D48] inline-flex items-center justify-center cursor-pointer touch-manipulation"
                        aria-label="Decline table invite"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Clean Illustrated Friends Banner */}
          <div className="studio-card rounded-3xl overflow-hidden bg-gradient-to-br from-[#38BDF8] via-[#60A5FA] to-[#FACC15]">
            <div className="relative h-28 sm:h-36 w-full overflow-hidden">
              <img
                src={FRIENDS_TABLE_STUDIO_IMAGE}
                alt="Four cheering Ludo pawns celebrating around a glowing golden die"
                draggable={false}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center select-none animate-art-breathe"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-[45%] opacity-25 mix-blend-soft-light animate-sun-spin"
                style={{
                  background:
                    'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.9) 0deg 14deg, transparent 14deg 28deg)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent animate-shine-sweep"
              />
            </div>
          </div>

          {/* Invite & Earn Quick Promo Strip when not already viewing Invite & Earn */}
          {(activeTab !== 'invite' || desktopMode !== 'invite') && (
            <div
              className={`rounded-2xl bg-gradient-to-r from-[#ECFDF5] via-[#FEF9C3] to-[#DBEAFE] border-2 border-[#111827] shadow-[0_3px_0_#111827] px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 ${
                activeTab === 'invite' ? 'hidden lg:flex' : desktopMode === 'invite' ? 'flex lg:hidden' : 'flex'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#059669] border-2 border-[#111827] text-white flex items-center justify-center shrink-0">
                  <Gift className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-xs sm:text-sm font-extrabold text-[#111827]">
                    Invite Friends — Earn +2,500 Coins &amp; 15 Gems Each!
                  </div>
                  <div className="text-[11px] font-bold text-[#475569]">
                    Share on WhatsApp · Invite 3 friends for the exclusive Crown Ambassador Pin.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('invite');
                  setDesktopMode('invite');
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl game-btn-green font-display font-extrabold text-xs shrink-0 cursor-pointer inline-flex items-center gap-1.5"
              >
                <span>Open Invite &amp; Earn</span>
                {referralClaimableCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D48] text-white font-mono text-[10px] font-black">
                    {referralClaimableCount}
                  </span>
                )}
              </button>
            </div>
          )}

          {/* Desktop Mode Toggle: Squad vs Invite & Earn */}
          <div className="hidden lg:flex items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Friends view mode"
              className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white border-2 border-[#111827] shadow-[0_3px_0_#111827]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={desktopMode === 'squad'}
                onClick={() => setDesktopMode('squad')}
                className={`min-h-[38px] px-4 py-1.5 rounded-xl font-display text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  desktopMode === 'squad'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-[#475569] hover:text-[#111827]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Squad &amp; Find Players ({acceptedFriendsWithPresence.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={desktopMode === 'invite'}
                onClick={() => setDesktopMode('invite')}
                className={`min-h-[38px] px-4 py-1.5 rounded-xl font-display text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  desktopMode === 'invite'
                    ? 'bg-[#059669] text-white'
                    : 'text-[#475569] hover:text-[#111827]'
                }`}
              >
                <Gift className="w-3.5 h-3.5" />
                <span>Invite &amp; Earn</span>
                {referralClaimableCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D48] text-white font-mono text-[10px] font-black">
                    {referralClaimableCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Mobile 4-Tab Switcher (One Clean Focused Screen at a Time) */}
          <div
            role="tablist"
            aria-label="Friends sections"
            className="lg:hidden grid grid-cols-4 gap-1 p-1 rounded-2xl bg-white border-2 border-[#111827] shadow-[0_3px_0_#111827]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'friends'}
              onClick={() => setActiveTab('friends')}
              className={`min-h-[40px] px-1.5 py-2 rounded-xl font-display text-[11px] font-extrabold transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
                activeTab === 'friends'
                  ? 'bg-[#1D4ED8] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#111827]'
              }`}
            >
              Friends ({acceptedFriendsWithPresence.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'invite'}
              onClick={() => setActiveTab('invite')}
              className={`min-h-[40px] px-1.5 py-2 rounded-xl font-display text-[11px] font-extrabold transition-colors whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1 touch-manipulation ${
                activeTab === 'invite'
                  ? 'bg-[#059669] text-white shadow-xs'
                  : 'text-[#047857] hover:text-[#111827]'
              }`}
            >
              <span>Invite</span>
              {referralClaimableCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-[#E11D48] text-white text-[9px] font-mono font-black">
                  {referralClaimableCount}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'requests'}
              onClick={() => setActiveTab('requests')}
              className={`min-h-[40px] px-1.5 py-2 rounded-xl font-display text-[11px] font-extrabold transition-colors whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1 touch-manipulation ${
                activeTab === 'requests'
                  ? 'bg-[#1D4ED8] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#111827]'
              }`}
            >
              <span>Requests</span>
              {totalRequestsCount > 0 && (
                <span
                  className={`inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-mono font-black ${
                    incomingFriendRequests.length > 0
                      ? 'bg-[#E11D48] text-white'
                      : activeTab === 'requests'
                        ? 'bg-white/25 text-white'
                        : 'bg-[#E2E8F0] text-[#334155]'
                  }`}
                >
                  {totalRequestsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'find'}
              onClick={() => setActiveTab('find')}
              className={`min-h-[40px] px-1.5 py-2 rounded-xl font-display text-[11px] font-extrabold transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
                activeTab === 'find'
                  ? 'bg-[#1D4ED8] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#111827]'
              }`}
            >
              Find
            </button>
          </div>

          {/* Mobile Single-Panel View */}
          <div className="lg:hidden">
            {activeTab === 'friends' && renderFriendsListPanel()}
            {activeTab === 'invite' && <ReferralInviteCard />}
            {activeTab === 'requests' && renderRequestsPanel()}
            {activeTab === 'find' && renderFindPlayersPanel()}
          </div>

          {/* Desktop Layout */}
          {desktopMode === 'invite' ? (
            <div className="hidden lg:block">
              <ReferralInviteCard />
            </div>
          ) : (
            <div className="hidden lg:grid lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-5">
                {incomingFriendRequests.length > 0 && renderRequestsPanel()}
                {renderFriendsListPanel()}
                {incomingFriendRequests.length === 0 &&
                  outgoingFriendRequests.length > 0 &&
                  renderRequestsPanel()}
              </div>
              <div className="lg:col-span-5">{renderFindPlayersPanel()}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
