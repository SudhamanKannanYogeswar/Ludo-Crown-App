import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  CloudDownload,
  Coins,
  Copy,
  Crosshair,
  Eye,
  Flame,
  Gem,
  HardDrive,
  LayoutGrid,
  Lock,
  LogIn,
  LogOut,
  Orbit,
  Play,
  Save,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCircle2,
  Zap,
} from 'lucide-react';
import { FEATURE_FLAGS } from '../config/featureFlags';
import { useApp } from '../contexts/AppContext';
import {
  AVATAR_FRAMES,
  AVATAR_OPTIONS,
  BACKDROP_THEMES,
  BOARD_THEMES,
  DICE_THEMES,
  EXCLUSIVE_PIN_SKINS,
  PIN_SKINS,
  SEASONAL_CHIBI_PIN_SKINS,
  SEASONAL_EVENT_INFO,
  getCaptureFxPackById,
  getMoveFxPackById,
  getSeasonalCountdownLabel,
} from '../data/catalog';
import {
  clearFxCache,
  downloadAllRemotePacks,
  downloadAndCacheFxPack,
  getAllDownloadableRemotePackIds,
  getCachedPackIds,
  getFxCacheStats,
  getMergedCaptureFxCatalog,
  getMergedMoveFxCatalog,
  getRemotePinSkinsCatalog,
  hydrateFxCacheIndex,
  isExternalCdnConfigured,
  resolvePinSkinSpec,
  subscribeFxCacheChanges,
  syncRemoteAddonCatalog,
} from '../services/fxPackService';
import { AtelierSection, FxPackCatalogItem, PinSkinSpec } from '../types';
import { FxLivePreviewStage, PreviewTrigger } from './FxLivePreviewStage';
import { LegalCompliancePanel } from './LegalCompliancePanel';
import { PinSkinEmblem } from './PinSkinEmblem';
import { PlayerAvatar } from './PlayerAvatar';
import { PWAInstallButton } from './PWAControls';

interface AtelierViewProps {
  onOpenAdPolicy: () => void;
}

const ATELIER_TABS: { id: AtelierSection; label: string; icon: typeof UserCircle2 }[] = [
  { id: 'profile', label: 'Profile', icon: UserCircle2 },
  { id: 'pins_fx', label: 'Pins & FX', icon: Sparkles },
  { id: 'board_dice', label: 'Board & Dice', icon: LayoutGrid },
  { id: 'account', label: 'Account', icon: ShieldCheck },
];

function FxPackIcon({ item }: { item: FxPackCatalogItem }) {
  const props = { className: 'w-5 h-5', style: { color: item.swatchPrimary } };
  switch (item.iconKind) {
    case 'flame':
      return <Flame {...props} />;
    case 'portal':
      return <Orbit {...props} />;
    case 'bolt':
      return <Zap {...props} />;
    case 'grenade':
      return <Sparkles {...props} />;
    case 'laser':
      return <Crosshair {...props} />;
    case 'shield':
      return <Shield {...props} />;
    default:
      return <Sparkles className="w-5 h-5 text-[#64748B]" />;
  }
}

function getFxStyleLabel(item: FxPackCatalogItem): string {
  switch (item.iconKind) {
    case 'flame':
      return 'Flame Trail';
    case 'portal':
      return 'Warp Trail';
    case 'bolt':
      return 'Electric Trail';
    case 'grenade':
      return 'Blast Finisher';
    case 'laser':
      return 'Beam Finisher';
    case 'shield':
      return 'Ricochet Finisher';
    default:
      return item.kind === 'capture' ? 'Classic Capture' : 'Classic Hop';
  }
}

function FxPackBannerArt({ item }: { item: FxPackCatalogItem }) {
  const p = item.swatchPrimary;
  const s = item.swatchSecondary;
  return (
    <svg
      viewBox="0 0 240 64"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full opacity-90"
    >
      {item.iconKind === 'flame' && (
        <>
          <path
            d="M 10 46 Q 68 18 128 34 T 226 18"
            fill="none"
            stroke={p}
            strokeWidth="7"
            strokeLinecap="round"
            opacity="0.28"
          />
          <path
            d="M 18 46 Q 74 24 134 36 T 220 22"
            fill="none"
            stroke={s}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray="10 7"
            opacity="0.7"
          />
          <circle cx="96" cy="24" r="3.2" fill={s} opacity="0.8" />
          <circle cx="148" cy="36" r="2.6" fill={p} opacity="0.65" />
          <circle cx="182" cy="19" r="3.5" fill={s} opacity="0.75" />
        </>
      )}
      {item.iconKind === 'portal' && (
        <>
          <ellipse cx="122" cy="32" rx="44" ry="18" fill="none" stroke={p} strokeWidth="2.4" opacity="0.3" />
          <ellipse
            cx="122"
            cy="32"
            rx="28"
            ry="11"
            fill="none"
            stroke={s}
            strokeWidth="2"
            strokeDasharray="6 5"
            opacity="0.65"
          />
          <circle cx="80" cy="24" r="3" fill={p} opacity="0.55" />
          <circle cx="164" cy="40" r="3.4" fill={s} opacity="0.7" />
        </>
      )}
      {item.iconKind === 'bolt' && (
        <>
          <polyline
            points="16,44 64,22 92,38 138,14 166,34 222,16"
            fill="none"
            stroke={p}
            strokeWidth="4.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity="0.3"
          />
          <polyline
            points="16,44 64,22 92,38 138,14 166,34 222,16"
            fill="none"
            stroke={s}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity="0.85"
          />
        </>
      )}
      {item.iconKind === 'grenade' && (
        <>
          <circle cx="126" cy="32" r="24" fill={p} opacity="0.14" />
          <circle cx="126" cy="32" r="15" fill="none" stroke={p} strokeWidth="2.5" strokeDasharray="5 4" opacity="0.45" />
          <circle cx="126" cy="32" r="7" fill={s} opacity="0.55" />
          <circle cx="94" cy="20" r="2.8" fill={p} opacity="0.5" />
          <circle cx="160" cy="44" r="3" fill={s} opacity="0.6" />
        </>
      )}
      {item.iconKind === 'laser' && (
        <>
          <line x1="12" y1="48" x2="226" y2="16" stroke={p} strokeWidth="7" opacity="0.22" strokeLinecap="round" />
          <line x1="12" y1="48" x2="226" y2="16" stroke={s} strokeWidth="2.2" opacity="0.85" strokeLinecap="round" />
          <circle cx="136" cy="30" r="11" fill="none" stroke={p} strokeWidth="2" opacity="0.45" />
          <circle cx="136" cy="30" r="3.5" fill={s} opacity="0.8" />
        </>
      )}
      {item.iconKind === 'shield' && (
        <>
          <path
            d="M 24 46 Q 112 4 148 32 Q 178 52 222 18"
            fill="none"
            stroke={p}
            strokeWidth="4.5"
            strokeLinecap="round"
            opacity="0.28"
          />
          <path
            d="M 24 46 Q 112 4 148 32 Q 178 52 222 18"
            fill="none"
            stroke={s}
            strokeWidth="2"
            strokeDasharray="8 5"
            strokeLinecap="round"
            opacity="0.75"
          />
          <circle cx="148" cy="32" r="9" fill="none" stroke={p} strokeWidth="2" opacity="0.45" />
        </>
      )}
      {item.iconKind === 'classic' && (
        <>
          <circle cx="88" cy="24" r="3" fill={p} opacity="0.3" />
          <circle cx="124" cy="40" r="2.5" fill={s} opacity="0.45" />
          <circle cx="158" cy="22" r="3.5" fill={p} opacity="0.25" />
        </>
      )}
    </svg>
  );
}

export function AtelierView({ onOpenAdPolicy }: AtelierViewProps) {
  const {
    isSignedIn,
    user,
    profile,
    wallet,
    atelierSection,
    setAtelierSection,
    setActiveTab,
    backdropThemeId,
    setBackdropThemeId,
    saveCustomization,
    purchaseCosmetic,
    triggerRewardedAd,
    signingIn,
    signInWithGoogle,
    signOutUser,
    showToast,
  } = useApp();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [avatarId, setAvatarId] = useState(profile.avatarId);
  const [avatarFrame, setAvatarFrame] = useState(profile.avatarFrame);
  const [boardTheme, setBoardTheme] = useState(profile.boardTheme);
  const [diceTheme, setDiceTheme] = useState(profile.diceTheme);
  const [pinSkin, setPinSkin] = useState(profile.pinSkin || 'pin_classic');
  const [moveFxId, setMoveFxId] = useState(profile.moveFxId || 'move_classic');
  const [captureFxId, setCaptureFxId] = useState(profile.captureFxId || 'capture_classic');
  const [saving, setSaving] = useState(false);
  const [uidCopied, setUidCopied] = useState(false);

  const [cachedIds, setCachedIds] = useState<Set<string>>(() => getCachedPackIds());
  const [cacheStats, setCacheStats] = useState<{ count: number; totalBytes: number }>({
    count: 0,
    totalBytes: 0,
  });
  const [moveFxCatalog, setMoveFxCatalog] = useState<FxPackCatalogItem[]>(() =>
    getMergedMoveFxCatalog()
  );
  const [captureFxCatalog, setCaptureFxCatalog] = useState<FxPackCatalogItem[]>(() =>
    getMergedCaptureFxCatalog()
  );
  const [remotePinSkins, setRemotePinSkins] = useState<PinSkinSpec[]>(() =>
    getRemotePinSkinsCatalog()
  );
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [previewPinSkinId, setPreviewPinSkinId] = useState<string>(profile.pinSkin || 'pin_classic');
  const [previewMoveFxId, setPreviewMoveFxId] = useState<string>(profile.moveFxId || 'move_jet_dash');
  const [previewCaptureFxId, setPreviewCaptureFxId] = useState<string>(
    profile.captureFxId || 'capture_plasma_grenade'
  );
  const [focusCategory, setFocusCategory] = useState<'pin' | 'moveFx' | 'captureFx'>('moveFx');
  const [demoTrigger, setDemoTrigger] = useState<PreviewTrigger | null>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setAvatarId(profile.avatarId);
    setAvatarFrame(profile.avatarFrame);
    setBoardTheme(profile.boardTheme);
    setDiceTheme(profile.diceTheme);
    setPinSkin(profile.pinSkin || 'pin_classic');
    setMoveFxId(profile.moveFxId || 'move_classic');
    setCaptureFxId(profile.captureFxId || 'capture_classic');
    setPreviewPinSkinId(profile.pinSkin || 'pin_classic');
    if (profile.moveFxId && profile.moveFxId !== 'move_classic') {
      setPreviewMoveFxId(profile.moveFxId);
    }
    if (profile.captureFxId && profile.captureFxId !== 'capture_classic') {
      setPreviewCaptureFxId(profile.captureFxId);
    }
  }, [
    profile.uid,
    profile.displayName,
    profile.avatarId,
    profile.avatarFrame,
    profile.boardTheme,
    profile.diceTheme,
    profile.pinSkin,
    profile.moveFxId,
    profile.captureFxId,
  ]);

  useEffect(() => {
    if (!FEATURE_FLAGS.HERO_FX_PHASE_1) return;
    let mounted = true;
    const refreshCacheState = () => {
      if (!mounted) return;
      setCachedIds(getCachedPackIds());
      setMoveFxCatalog(getMergedMoveFxCatalog());
      setCaptureFxCatalog(getMergedCaptureFxCatalog());
      setRemotePinSkins(getRemotePinSkinsCatalog());
      getFxCacheStats()
        .then((stats) => {
          if (mounted) {
            setCacheStats({ count: stats.count, totalBytes: stats.totalBytes });
          }
        })
        .catch(() => {});
    };
    hydrateFxCacheIndex()
      .then(() => {
        refreshCacheState();
        // Bundled local FX packs (~6 KB total inside /fx-packs) auto-load silently
        // so players get instant previews without seeing technical CDN/download prompts.
        if (!isExternalCdnConfigured()) {
          void downloadAllRemotePacks().then(refreshCacheState).catch(() => {});
        }
      })
      .catch(() => {});
    syncRemoteAddonCatalog().then(refreshCacheState).catch(() => {});
    const unsub = subscribeFxCacheChanges(refreshCacheState);
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const isOwned = (id: string, price: number) =>
    price === 0 || wallet.unlockedCosmetics.includes(id);

  const visibleTabs = FEATURE_FLAGS.HERO_FX_PHASE_1
    ? ATELIER_TABS
    : ATELIER_TABS.filter((t) => t.id !== 'pins_fx');

  const activeSection: AtelierSection =
    !FEATURE_FLAGS.HERO_FX_PHASE_1 && atelierSection === 'pins_fx'
      ? 'profile'
      : atelierSection;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveCustomization({
        displayName,
        avatarId,
        avatarFrame,
        boardTheme,
        diceTheme,
        pinSkin,
        moveFxId,
        captureFxId,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPack = async (item: { id: string; name: string; isRemote?: boolean }) => {
    if (!item.isRemote) return;
    setDownloadingId(item.id);
    try {
      const res = await downloadAndCacheFxPack(item.id, { pinned: true });
      if (res.ok) {
        setCachedIds(getCachedPackIds());
        showToast(`${item.name} downloaded and saved in the app!`, 'success');
      } else {
        showToast(
          `Using built-in fallback until online: ${res.error || 'Download skipped'}`,
          'info'
        );
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadAllAddons = async () => {
    if (downloadingAll) return;
    setDownloadingAll(true);
    try {
      const { okCount, total } = await downloadAllRemotePacks();
      setCachedIds(getCachedPackIds());
      showToast(
        `Saved ${okCount}/${total} add-on packs in the app for offline use.`,
        okCount > 0 ? 'success' : 'info'
      );
    } finally {
      setDownloadingAll(false);
    }
  };

  const triggerLiveDemo = (
    category: 'pin' | 'moveFx' | 'captureFx',
    itemId: string,
    demoKind: 'move' | 'capture' | 'combo'
  ) => {
    setFocusCategory(category);
    if (category === 'pin') setPreviewPinSkinId(itemId);
    if (category === 'moveFx') setPreviewMoveFxId(itemId);
    if (category === 'captureFx') setPreviewCaptureFxId(itemId);
    setDemoTrigger({ kind: demoKind, nonce: Date.now() + Math.random() });
    previewStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleEquipOrBuy = async (
    category: 'frame' | 'board' | 'dice' | 'pin' | 'moveFx' | 'captureFx',
    id: string,
    price: number,
    currency: 'coins' | 'gems',
    remoteItem?: FxPackCatalogItem
  ) => {
    if (!isOwned(id, price)) {
      const ok = await purchaseCosmetic(id, price, currency);
      if (!ok) return;
    }

    const nextFrame = category === 'frame' ? id : avatarFrame;
    const nextBoard = category === 'board' ? id : boardTheme;
    const nextDice = category === 'dice' ? id : diceTheme;
    const nextPin = category === 'pin' ? id : pinSkin;
    const nextMoveFx = category === 'moveFx' ? id : moveFxId;
    const nextCaptureFx = category === 'captureFx' ? id : captureFxId;

    if (category === 'frame') setAvatarFrame(id);
    if (category === 'board') setBoardTheme(id);
    if (category === 'dice') setDiceTheme(id);
    if (category === 'pin') setPinSkin(id);
    if (category === 'moveFx') setMoveFxId(id);
    if (category === 'captureFx') setCaptureFxId(id);

    if (remoteItem?.isRemote && !cachedIds.has(id)) {
      void handleDownloadPack(remoteItem);
    }

    await saveCustomization({
      displayName,
      avatarId,
      avatarFrame: nextFrame,
      boardTheme: nextBoard,
      diceTheme: nextDice,
      pinSkin: nextPin,
      moveFxId: nextMoveFx,
      captureFxId: nextCaptureFx,
    });
  };

  const handleCopyUid = async () => {
    if (!user?.uid) return;
    try {
      await navigator.clipboard.writeText(user.uid);
      setUidCopied(true);
      showToast('Player ID copied!', 'success');
      setTimeout(() => setUidCopied(false), 2000);
    } catch {
      showToast('Could not copy automatically — select your ID manually.', 'info');
    }
  };

  const hasExternalCdn = isExternalCdnConfigured();

  const renderFxSection = (
    title: string,
    subtitle: string,
    items: FxPackCatalogItem[],
    equippedId: string,
    category: 'moveFx' | 'captureFx'
  ) => (
    <section className="space-y-3">
      <div>
        <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111827]">{title}</h2>
        <p className="text-xs text-[#64748B]">{subtitle}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {items.map((item) => {
          const owned = isOwned(item.id, item.priceCoins);
          const equipped = equippedId === item.id;
          const isCached = !item.isRemote || cachedIds.has(item.id);
          const isDownloading = downloadingId === item.id;
          const showManualDownload = hasExternalCdn && item.isRemote && !isCached;
          const isSpotlighted =
            focusCategory === category &&
            (category === 'moveFx' ? previewMoveFxId === item.id : previewCaptureFxId === item.id);

          return (
            <div
              key={item.id}
              className={`rounded-2xl p-4 border-2 flex flex-col justify-between transition-colors ${
                equipped
                  ? 'bg-[#FEF9C3] border-[#111827] shadow-[0_3px_0_#111827]'
                  : isSpotlighted
                    ? 'bg-[#EFF6FF] border-[#2563EB]'
                    : 'bg-white border-[#CBD5E1]'
              }`}
            >
              <div>
                <div
                  className="relative h-16 rounded-xl border-2 border-[#111827] mb-2.5 overflow-hidden flex items-center justify-between px-3"
                  style={{
                    background:
                      item.iconKind === 'classic'
                        ? 'linear-gradient(135deg, #F8FAFC 0%, #E2E8F0 100%)'
                        : `linear-gradient(135deg, ${item.swatchPrimary}22 0%, #FFFFFF 52%, ${item.swatchSecondary}36 100%)`,
                  }}
                >
                  <FxPackBannerArt item={item} />

                  <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl border-2 border-[#111827] flex items-center justify-center bg-white shadow-[0_2px_0_#111827] shrink-0"
                    >
                      <FxPackIcon item={item} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-display font-extrabold text-[#111827] leading-tight truncate">
                        {getFxStyleLabel(item)}
                      </div>
                      <div className="text-[10px] font-bold text-[#475569] leading-tight mt-0.5 truncate">
                        {!item.isRemote ? (
                          'Included'
                        ) : isCached ? (
                          <span className="inline-flex items-center gap-0.5 text-[#047857]">
                            <Check className="w-3 h-3 shrink-0" />
                            Ready
                          </span>
                        ) : hasExternalCdn ? (
                          'Bonus Pack'
                        ) : (
                          'Ready'
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      triggerLiveDemo(category, item.id, category === 'moveFx' ? 'move' : 'capture')
                    }
                    className="relative z-10 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/95 border-2 border-[#111827] shadow-[0_2px_0_#111827] hover:bg-[#EFF6FF] text-[11px] font-display font-extrabold text-[#111827] cursor-pointer shrink-0"
                    title={`Preview ${item.name} on mini-board`}
                  >
                    <Eye className="w-3 h-3 text-[#2563EB]" />
                    Preview
                  </button>
                </div>

                <div className="font-display text-sm font-extrabold text-[#111827]">
                  {item.name}
                </div>
                <p className="mt-0.5 text-[11px] text-[#64748B] leading-snug">
                  {item.description}
                </p>
              </div>

              <div className="mt-3.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    handleEquipOrBuy(category, item.id, item.priceCoins, item.currency, item)
                  }
                  className={`flex-1 py-2.5 sm:py-2 px-3 rounded-xl font-display font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                    equipped
                      ? 'bg-[#DCFCE7] text-[#047857] border-2 border-[#10B981]'
                      : owned
                        ? 'game-btn-blue'
                        : 'game-btn-gold'
                  }`}
                >
                  {equipped ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Equipped
                    </>
                  ) : owned ? (
                    'Equip'
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      {item.priceCoins.toLocaleString()} {item.currency === 'gems' ? 'Gems' : 'Coins'}
                    </>
                  )}
                </button>

                {showManualDownload && (
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => handleDownloadPack(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-2.5 sm:py-2 rounded-xl bg-[#EFF6FF] border-2 border-[#93C5FD] hover:border-[#1D4ED8] text-[11px] font-display font-extrabold text-[#1D4ED8] cursor-pointer shrink-0"
                    title="Save animation pack on device"
                    aria-label={`Save ${item.name} pack`}
                  >
                    <CloudDownload
                      className={`w-3.5 h-3.5 ${isDownloading ? 'animate-pulse' : ''}`}
                    />
                    <span>{isDownloading ? '...' : 'Save'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );

  const renderPinCard = (skin: PinSkinSpec) => {
    const isExclusiveUnlock = skin.unlockSource === 'crown_pass' || skin.unlockSource === 'referral';
    const owned = isExclusiveUnlock
      ? wallet.unlockedCosmetics.includes(skin.id)
      : isOwned(skin.id, skin.priceCoins);
    const equipped = pinSkin === skin.id;
    const isRemotePin = Boolean(skin.isRemote);
    const isPinCached = !isRemotePin || cachedIds.has(skin.id);
    const isPinDownloading = downloadingId === skin.id;
    const isSpotlighted = focusCategory === 'pin' && previewPinSkinId === skin.id;

    return (
      <div
        key={skin.id}
        className={`rounded-2xl p-3.5 border-2 flex flex-col justify-between transition-colors ${
          equipped
            ? 'bg-[#FEF9C3] border-[#111827] shadow-[0_3px_0_#111827]'
            : isSpotlighted
              ? 'bg-[#EFF6FF] border-[#2563EB]'
              : 'bg-white border-[#CBD5E1]'
        }`}
      >
        <div>
          <div className="relative h-16 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] flex items-center justify-center mb-2.5">
            {isRemotePin && (
              <span
                className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold border ${
                  isPinCached
                    ? 'bg-[#DCFCE7] border-[#10B981] text-[#047857]'
                    : 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                }`}
              >
                {isPinCached ? 'Saved' : 'Bonus'}
              </span>
            )}
            <svg width="46" height="52" viewBox="-22 -38 44 52" aria-hidden="true">
              <ellipse cx="0" cy="10" rx="11" ry="4.5" fill="rgba(15,23,42,0.22)" />
              <path
                d="M 0 9 C -4.4 2 -14.5 -6.4 -14.5 -15.4 C -14.5 -23.8 -8 -30.2 0 -30.2 C 8 -30.2 14.5 -23.8 14.5 -15.4 C 14.5 -6.4 4.4 2 0 9 Z"
                fill="#F8FAFC"
                stroke="#111827"
                strokeWidth="2.1"
              />
              <circle
                cx="0"
                cy="-16"
                r="9.5"
                fill={skin.accentPrimary === '#FFFFFF' ? '#EC1C24' : skin.accentPrimary}
                stroke="#111827"
                strokeWidth="1.5"
              />
              <PinSkinEmblem pinSkinId={skin.id} cx={0} cy={-16} />
            </svg>
            <button
              type="button"
              onClick={() => triggerLiveDemo('pin', skin.id, 'move')}
              className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-white/95 border border-[#CBD5E1] hover:border-[#111827] text-[#2563EB] cursor-pointer"
              title={`Preview ${skin.name} live`}
              aria-label={`Preview ${skin.name} live`}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="font-display text-xs font-extrabold text-[#111827]">{skin.name}</div>
          <p className="mt-0.5 text-[11px] text-[#64748B] leading-snug">{skin.description}</p>
        </div>

        <div className="mt-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (isExclusiveUnlock && !owned) {
                setActiveTab(skin.unlockSource === 'crown_pass' ? 'tournaments' : 'friends');
                return;
              }
              if (isRemotePin && !isPinCached) {
                void handleDownloadPack({ id: skin.id, name: skin.name, isRemote: true });
              }
              void handleEquipOrBuy('pin', skin.id, skin.priceCoins, skin.currency);
            }}
            className={`flex-1 py-2.5 sm:py-2 rounded-xl font-display font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer ${
              equipped
                ? 'bg-[#DCFCE7] text-[#047857] border-2 border-[#10B981]'
                : owned
                  ? 'game-btn-blue'
                  : 'game-btn-gold'
            }`}
          >
            {equipped ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Equipped
              </>
            ) : owned ? (
              'Equip'
            ) : isExclusiveUnlock ? (
              <>
                <Lock className="w-3 h-3" />
                {skin.unlockLabel || 'Exclusive'}
              </>
            ) : (
              <>
                <Lock className="w-3 h-3" />
                {skin.priceCoins.toLocaleString()} {skin.currency === 'gems' ? 'Gems' : 'Coins'}
              </>
            )}
          </button>

          {isRemotePin && !isPinCached && (
            <button
              type="button"
              disabled={isPinDownloading}
              onClick={() =>
                void handleDownloadPack({ id: skin.id, name: skin.name, isRemote: true })
              }
              className="p-2.5 sm:p-2 rounded-xl bg-[#EFF6FF] border-2 border-[#93C5FD] hover:border-[#1D4ED8] text-[#1D4ED8] cursor-pointer shrink-0"
              title="Download and save seasonal pin in app"
              aria-label={`Download ${skin.name}`}
            >
              <CloudDownload
                className={`w-4 h-4 ${isPinDownloading ? 'animate-pulse' : ''}`}
              />
            </button>
          )}
        </div>
      </div>
    );
  };

  const spotlightPin = resolvePinSkinSpec(previewPinSkinId);
  const spotlightMove =
    moveFxCatalog.find((p) => p.id === previewMoveFxId) || getMoveFxPackById(previewMoveFxId);
  const spotlightCapture =
    captureFxCatalog.find((p) => p.id === previewCaptureFxId) ||
    getCaptureFxPackById(previewCaptureFxId);
  const focusItem =
    focusCategory === 'pin'
      ? {
          id: spotlightPin.id,
          name: spotlightPin.name,
          price: spotlightPin.priceCoins,
          currency: spotlightPin.currency,
          equipped: pinSkin === spotlightPin.id,
          remoteItem: undefined as FxPackCatalogItem | undefined,
        }
      : focusCategory === 'moveFx'
        ? {
            id: spotlightMove.id,
            name: spotlightMove.name,
            price: spotlightMove.priceCoins,
            currency: spotlightMove.currency,
            equipped: moveFxId === spotlightMove.id,
            remoteItem: spotlightMove,
          }
        : {
            id: spotlightCapture.id,
            name: spotlightCapture.name,
            price: spotlightCapture.priceCoins,
            currency: spotlightCapture.currency,
            equipped: captureFxId === spotlightCapture.id,
            remoteItem: spotlightCapture,
          };

  const totalRemoteAvailable = getAllDownloadableRemotePackIds().length;
  const allRemoteDownloaded =
    totalRemoteAvailable > 0 &&
    getAllDownloadableRemotePackIds().every((id) => cachedIds.has(id));

  return (
    <div className="max-w-[1040px] mx-auto px-3.5 sm:px-6 py-4 sm:py-5 pb-8 space-y-5">
      {/* Compact Header + Segmented Section Navigation */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#111827] tracking-tight">
              Customize &amp; Shop
            </h1>
            <p className="text-xs text-[#475569] mt-0.5">
              Personalize your profile, seasonal pins, FX finishers, board editions, and account settings.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FEF9C3] border border-[#111827] font-mono text-xs font-extrabold text-[#111827]">
              <Coins className="w-3.5 h-3.5 text-[#B45309]" />
              {wallet.coins.toLocaleString()}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FFE4EC] border border-[#111827] font-mono text-xs font-extrabold text-[#111827]">
              <Gem className="w-3.5 h-3.5 text-[#E11D48]" />
              {wallet.gems}
            </span>
          </div>
        </div>

        {/* Single-line Horizontal Segmented Studio Tabs */}
        <div
          role="tablist"
          aria-label="Customization categories"
          className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white/95 border-2 border-[#111827] shadow-[0_3px_0_#111827] overflow-x-auto no-scrollbar"
        >
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setAtelierSection(tab.id)}
                className={`flex-1 min-w-fit min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl font-display text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                  active
                    ? 'bg-gradient-to-b from-[#38BDF8] to-[#1D4ED8] text-white border border-[#111827] shadow-xs'
                    : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#111827]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: PROFILE & IDENTITY */}
      {activeSection === 'profile' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSave}
            className="studio-card rounded-3xl p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
          >
            <div className="lg:col-span-4 flex items-center gap-3.5">
              <div className="animate-character-idle shrink-0">
                <PlayerAvatar avatarId={avatarId} frameId={avatarFrame} size="lg" alt={displayName} />
              </div>
              <div className="min-w-0 flex-1">
                <label className="block text-xs font-extrabold text-[#475569] mb-1" htmlFor="player-name-input">
                  PLAYER NAME
                </label>
                <input
                  id="player-name-input"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  minLength={2}
                  maxLength={32}
                  className="w-full bg-[#F8FAFC] border-2 border-[#111827] rounded-xl px-3 py-2 text-sm font-bold text-[#111827] focus:outline-none"
                />
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {AVATAR_OPTIONS.map((opt) => {
                const selected = avatarId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAvatarId(opt.id)}
                    className={`p-2.5 rounded-2xl border-2 text-center cursor-pointer flex flex-col items-center gap-1.5 transition-all ${
                      selected
                        ? 'bg-[#FEF9C3] border-[#111827] shadow-[0_3px_0_#111827]'
                        : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#111827]'
                    }`}
                  >
                    <PlayerAvatar avatarId={opt.id} frameId={avatarFrame} size="sm" alt={opt.name} />
                    <div className="font-display text-xs font-extrabold text-[#111827]">{opt.name}</div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl font-display font-extrabold text-xs game-btn-blue whitespace-nowrap cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Look'}
              </button>
            </div>
          </form>

          {/* Session & Device Controls inside Profile (Sign Out / Sign In / App Install) */}
          <section className="studio-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <div className="font-display text-sm font-extrabold text-[#111827]">
                {isSignedIn ? `Signed in as ${profile.displayName}` : 'Playing as Guest'}
              </div>
              <p className="text-xs text-[#64748B] mt-0.5 truncate">
                {isSignedIn && user?.email
                  ? `${user.email} · Cloud saves & live multiplayer active`
                  : 'Sign in with Google to save coins, streaks, and join multiplayer rooms.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <PWAInstallButton />
              {isSignedIn ? (
                <button
                  type="button"
                  onClick={signOutUser}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] border-2 border-[#111827] shadow-[0_2px_0_#111827] font-display font-extrabold text-xs text-[#BE123C] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={signInWithGoogle}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl game-btn-blue font-display font-extrabold text-xs cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>{signingIn ? 'Signing in...' : 'Sign In with Google'}</span>
                </button>
              )}
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111827]">Avatar Frames</h2>
              <p className="text-xs text-[#64748B]">
                Frame your portrait across multiplayer tables, friends lists, and leaderboards.
              </p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {AVATAR_FRAMES.map((item) => {
                const owned = isOwned(item.id, item.priceCoins);
                const equipped = avatarFrame === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-3.5 border-2 flex flex-col justify-between ${
                      equipped
                        ? 'bg-[#FEF9C3] border-[#111827] shadow-[0_3px_0_#111827]'
                        : 'bg-white border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <PlayerAvatar avatarId={avatarId} frameId={item.id} size="xs" alt={item.name} />
                      <div className="font-display text-xs font-extrabold text-[#111827] truncate">
                        {item.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleEquipOrBuy('frame', item.id, item.priceCoins, item.currency)}
                      className={`mt-3 w-full py-2.5 sm:py-2 rounded-xl font-display font-extrabold text-xs cursor-pointer ${
                        equipped
                          ? 'bg-[#DCFCE7] text-[#047857] border-2 border-[#10B981]'
                          : owned
                            ? 'game-btn-blue'
                            : 'game-btn-gold'
                      }`}
                    >
                      {equipped
                        ? 'Equipped'
                        : owned
                          ? 'Equip'
                          : `${item.priceCoins.toLocaleString()} ${item.currency === 'gems' ? 'Gems' : 'Coins'}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SEASONAL PINS, HERO PIN CRESTS & REMOTE FX */}
      {activeSection === 'pins_fx' && FEATURE_FLAGS.HERO_FX_PHASE_1 && (
        <div className="space-y-5">
          <div ref={previewStageRef}>
            <FxLivePreviewStage
              previewPinSkinId={previewPinSkinId}
              previewMoveFxId={previewMoveFxId}
              previewCaptureFxId={previewCaptureFxId}
              focusCategory={focusCategory}
              demoTrigger={demoTrigger}
              focusName={focusItem.name}
              focusOwned={isOwned(focusItem.id, focusItem.price)}
              focusEquipped={focusItem.equipped}
              focusPrice={focusItem.price}
              focusCurrency={focusItem.currency}
              onUnlockOrEquipFocus={() =>
                handleEquipOrBuy(
                  focusCategory,
                  focusItem.id,
                  focusItem.price,
                  focusItem.currency,
                  focusItem.remoteItem
                )
              }
            />
          </div>

          {FEATURE_FLAGS.SEASONAL_SHOWCASE_PHASE_2 && (
            <section className="studio-card rounded-3xl p-4 sm:p-5 space-y-3 border-2 border-[#111827] bg-gradient-to-br from-[#FFFDF5] via-[#FEF9C3]/45 to-[#E0F2FE]/55">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#B45309] uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                  <span>Season 1 Showcase</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="inline-flex items-center gap-1 normal-case text-[#1D4ED8] font-extrabold">
                    <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                    {getSeasonalCountdownLabel()}
                  </span>
                </div>
                <h2 className="font-display text-base sm:text-xl font-extrabold text-[#111827] mt-1">
                  {SEASONAL_EVENT_INFO.title} — Chibi Hero Pins
                </h2>
                <p className="text-xs text-[#475569] mt-0.5">{SEASONAL_EVENT_INFO.subtitle}</p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {SEASONAL_CHIBI_PIN_SKINS.map((skin) => renderPinCard(skin))}
              </div>
            </section>
          )}

          {remotePinSkins.length > 0 && (
            <section className="studio-card rounded-3xl p-4 sm:p-5 space-y-3 border-2 border-[#111827] bg-gradient-to-br from-[#EFF6FF] via-white to-[#F0FDF4]">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1D4ED8] uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Seasonal Bonus Pins</span>
                </div>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111827] mt-0.5">
                  Special Edition Pin Add-Ons
                </h2>
                <p className="text-xs text-[#64748B]">
                  Unlock and save bonus seasonal pins directly inside the app for instant offline play.
                </p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {remotePinSkins.map((skin) => renderPinCard(skin))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111827]">
                Hero Pin Crests
              </h2>
              <p className="text-xs text-[#64748B]">
                Equip tactical emblems onto your board pawns while preserving unmistakable team colors.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {PIN_SKINS.map((skin) => renderPinCard(skin))}
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111827]">
                Crown Pass &amp; Ambassador Exclusives
              </h2>
              <p className="text-xs text-[#64748B]">
                Earned through the 30-Day Crown Pass or by inviting friends — never sold in the shop.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {EXCLUSIVE_PIN_SKINS.map((skin) => renderPinCard(skin))}
            </div>
          </section>

          {renderFxSection(
            'Move Trail FX',
            'Leave custom animated trails behind your pawns on every step across the board.',
            moveFxCatalog,
            moveFxId,
            'moveFx'
          )}

          {renderFxSection(
            'Capture Finisher FX',
            'Trigger bold animated finishers whenever you knock an opponent back to yard.',
            captureFxCatalog,
            captureFxId,
            'captureFx'
          )}

          {hasExternalCdn && (
            <div className="rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-[#475569]">
                <HardDrive className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                <span>
                  <strong className="text-[#111827]">Saved Bonus Packs:</strong> {cacheStats.count}/{totalRemoteAvailable} ready ({(cacheStats.totalBytes / 1024).toFixed(1)} KB) · Available offline.
                </span>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                {!allRemoteDownloaded && (
                  <button
                    type="button"
                    disabled={downloadingAll}
                    onClick={() => void handleDownloadAllAddons()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl bg-[#EFF6FF] border border-[#93C5FD] hover:border-[#1D4ED8] text-xs font-display font-extrabold text-[#1D4ED8] cursor-pointer"
                  >
                    <CloudDownload className={`w-3.5 h-3.5 ${downloadingAll ? 'animate-pulse' : ''}`} />
                    {downloadingAll ? 'Saving...' : 'Save All Packs'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={cacheStats.count === 0}
                  onClick={() => {
                    clearFxCache()
                      .then(() => {
                        showToast('Saved bonus packs cleared. Built-in animations stay active.', 'info');
                      })
                      .catch(() => {});
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#111827] disabled:opacity-50 text-xs font-display font-extrabold text-[#111827] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#E11D48]" />
                  Clear Saved Packs
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BOARD EDITIONS, DICE FINISHES & ARENA BACKDROPS */}
      {activeSection === 'board_dice' && (
        <div className="space-y-6">
          <section className="space-y-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111827]">Board Editions</h2>
              <p className="text-xs text-[#64748B]">
                Transforms your Ludo board&apos;s outer frame, track tile finish, safe stars, and center crown.
              </p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {BOARD_THEMES.map((item) => {
                const owned = isOwned(item.id, item.priceCoins);
                const equipped = boardTheme === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-4 border-2 flex flex-col justify-between ${
                      equipped
                        ? 'bg-[#FEF9C3] border-[#111827] shadow-[0_3px_0_#111827]'
                        : 'bg-white border-[#CBD5E1]'
                    }`}
                  >
                    <div>
                      <div
                        className="h-20 rounded-2xl p-1.5 border-2 border-[#111827] mb-3 shadow-xs"
                        style={{ background: item.outerBezelGradient }}
                      >
                        <div
                          className="w-full h-full rounded-xl p-[2px] flex items-center justify-center"
                          style={{ backgroundColor: item.frameBg }}
                        >
                          <div
                            className="w-full h-full rounded-[8px] grid grid-cols-3 grid-rows-3 overflow-hidden border"
                            style={{ backgroundColor: item.tileBg, borderColor: item.tileBorder }}
                          >
                            <div className="bg-[#EC1C24] p-1">
                              <div className="w-full h-full rounded-[3px]" style={{ backgroundColor: item.yardInnerBg }} />
                            </div>
                            <div className="flex items-center justify-center" style={{ backgroundColor: item.safeBg }}>
                              <span className="text-[10px]" style={{ color: item.starFill }}>★</span>
                            </div>
                            <div className="bg-[#00A844] p-1">
                              <div className="w-full h-full rounded-[3px]" style={{ backgroundColor: item.yardInnerBg }} />
                            </div>
                            <div className="border-y" style={{ borderColor: item.tileBorder }} />
                            <div
                              className="flex items-center justify-center"
                              style={{ background: `linear-gradient(135deg, ${item.centerGradientStart}, ${item.centerBg})` }}
                            >
                              <span className="w-2.5 h-2.5 rounded-full bg-[#FFE047]" />
                            </div>
                            <div className="border-y" style={{ borderColor: item.tileBorder }} />
                            <div className="bg-[#0095EB] p-1">
                              <div className="w-full h-full rounded-[3px]" style={{ backgroundColor: item.yardInnerBg }} />
                            </div>
                            <div className="flex items-center justify-center" style={{ backgroundColor: item.tileBg }} />
                            <div className="bg-[#FFD014] p-1">
                              <div className="w-full h-full rounded-[3px]" style={{ backgroundColor: item.yardInnerBg }} />
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="font-display text-sm font-extrabold text-[#111827]">{item.name}</div>
                      <p className="mt-0.5 text-[11px] text-[#64748B] leading-snug">{item.description}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleEquipOrBuy('board', item.id, item.priceCoins, item.currency)}
                      className={`mt-4 w-full py-2.5 sm:py-2 px-3 rounded-xl font-display font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                        equipped
                          ? 'bg-[#DCFCE7] text-[#047857] border-2 border-[#10B981]'
                          : owned
                            ? 'game-btn-blue'
                            : 'game-btn-gold'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Equipped
                        </>
                      ) : owned ? (
                        'Equip'
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          {item.priceCoins.toLocaleString()} {item.currency === 'gems' ? 'Gems' : 'Coins'}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111827]">Dice Finishes</h2>
              <p className="text-xs text-[#64748B]">
                Choose custom dice materials and pip contrasts for your tabletop rolls.
              </p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {DICE_THEMES.map((item) => {
                const owned = isOwned(item.id, item.priceCoins);
                const equipped = diceTheme === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-3.5 border-2 flex flex-col justify-between ${
                      equipped
                        ? 'bg-[#FEF9C3] border-[#111827] shadow-[0_3px_0_#111827]'
                        : 'bg-white border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl border-2 border-[#111827] shrink-0 flex items-center justify-center"
                        style={{ backgroundColor: item.faceBg }}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: item.pipColor }}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-xs font-extrabold text-[#111827] truncate">
                          {item.name}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleEquipOrBuy('dice', item.id, item.priceCoins, item.currency)}
                      className={`mt-3 w-full py-2.5 sm:py-2 rounded-xl font-display font-extrabold text-xs cursor-pointer ${
                        equipped
                          ? 'bg-[#DCFCE7] text-[#047857] border-2 border-[#10B981]'
                          : owned
                            ? 'game-btn-blue'
                            : 'game-btn-gold'
                      }`}
                    >
                      {equipped
                        ? 'Equipped'
                        : owned
                          ? 'Equip'
                          : `${item.priceCoins.toLocaleString()} ${item.currency === 'gems' ? 'Gems' : 'Coins'}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111827]">
                Arena Backdrops (Free)
              </h2>
              <p className="text-xs text-[#64748B]">
                Switch the subtle colorful atmosphere behind the board — animated dice &amp; stars stay active on every theme.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {BACKDROP_THEMES.map((bg) => {
                const active = backdropThemeId === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => {
                      setBackdropThemeId(bg.id);
                      showToast(`Backdrop set to ${bg.name}!`, 'success');
                    }}
                    className={`rounded-2xl p-3 border-2 text-left flex flex-col justify-between cursor-pointer transition-all ${
                      active
                        ? 'bg-[#FEF9C3] border-[#111827] shadow-[0_3px_0_#111827]'
                        : 'bg-white border-[#CBD5E1] hover:border-[#111827]'
                    }`}
                  >
                    <div>
                      <div
                        className="relative h-14 rounded-xl border-2 border-[#111827] overflow-hidden mb-2.5"
                        style={{ background: bg.canvasGradient }}
                      >
                        <span
                          className="absolute -top-3 -left-3 w-10 h-10 rounded-full blur-md opacity-70"
                          style={{ backgroundColor: bg.bloomColors[0] }}
                        />
                        <span
                          className="absolute -top-3 -right-3 w-10 h-10 rounded-full blur-md opacity-70"
                          style={{ backgroundColor: bg.bloomColors[1] }}
                        />
                        <span
                          className="absolute -bottom-3 -left-3 w-10 h-10 rounded-full blur-md opacity-60"
                          style={{ backgroundColor: bg.bloomColors[2] }}
                        />
                        <span
                          className="absolute -bottom-3 -right-3 w-10 h-10 rounded-full blur-md opacity-60"
                          style={{ backgroundColor: bg.bloomColors[3] }}
                        />
                        <span
                          className="absolute top-1.5 right-2 text-xs font-black"
                          style={{ color: bg.starFill }}
                        >
                          ✦
                        </span>
                        <span
                          className="absolute bottom-1.5 left-2 w-4 h-4 rounded border flex items-center justify-center text-[8px] font-black"
                          style={{
                            backgroundColor: bg.diePrimaryFill,
                            borderColor: bg.diePrimaryStroke,
                            color: bg.diePrimaryPip,
                          }}
                        >
                          ⚄
                        </span>
                      </div>
                      <div className="font-display text-xs font-extrabold text-[#111827]">
                        {bg.name}
                      </div>
                    </div>
                    <div
                      className={`mt-2 text-[11px] font-display font-extrabold ${
                        active ? 'text-[#047857]' : 'text-[#1D4ED8]'
                      }`}
                    >
                      {active ? '✓ Active' : 'Use Backdrop'}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: ACCOUNT, REWARDS TOP-UP & COMPLIANCE */}
      {activeSection === 'account' && (
        <div className="space-y-5">
          {/* Quick Reward Top-Ups */}
          <section className="studio-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-extrabold text-[#111827]">
                Free Bonus Refills
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Watch a short optional video to top up Coins or Gems for skins &amp; FX packs.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  triggerRewardedAd('daily_bonus_coins', () => {
                    showToast('+250 Bonus Coins credited!', 'success');
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl font-display font-extrabold text-xs game-btn-gold cursor-pointer whitespace-nowrap"
              >
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span>+250 Coins (Ad)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerRewardedAd('bonus_gems', () => {
                    showToast('+5 Bonus Gems credited!', 'success');
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl font-display font-extrabold text-xs game-btn-red cursor-pointer whitespace-nowrap"
              >
                <Gem className="w-3.5 h-3.5 shrink-0" />
                <Play className="w-3 h-3 shrink-0" />
                <span>+5 Gems (Ad)</span>
              </button>
            </div>
          </section>

          {/* Signed-in Player UID Reference Card (for Support & Delegated Team Access) */}
          {isSignedIn && user && (
            <section className="studio-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0">
                <div className="font-display text-sm font-extrabold text-[#111827]">
                  Player Account ID
                </div>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Share this ID with support or a Super Admin if they grant you QA tester permissions.
                </p>
                <div className="mt-2 font-mono text-xs font-bold text-[#1D4ED8] bg-[#F1F5F9] border border-[#CBD5E1] rounded-xl px-3 py-1.5 break-all">
                  {user.uid}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyUid()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl game-btn-white font-display font-extrabold text-xs cursor-pointer shrink-0 whitespace-nowrap"
              >
                {uidCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#059669]" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>Copy ID</span>
                  </>
                )}
              </button>
            </section>
          )}

          {/* Sign Out / App Session Quick Card in Account Tab too */}
          <section className="studio-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <div className="font-display text-sm font-extrabold text-[#111827]">
                {isSignedIn ? 'Google Account Session' : 'Sign In to Cloud Save'}
              </div>
              <p className="text-xs text-[#64748B] mt-0.5">
                {isSignedIn
                  ? 'Your Ludo Crown stats, coins, and cosmetics are synced safely to your Google account.'
                  : 'Sign in with Google anytime to back up progress and play live tables.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <PWAInstallButton />
              {isSignedIn ? (
                <button
                  type="button"
                  onClick={signOutUser}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] border-2 border-[#111827] shadow-[0_2px_0_#111827] font-display font-extrabold text-xs text-[#BE123C] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={signInWithGoogle}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl game-btn-blue font-display font-extrabold text-xs cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>{signingIn ? 'Signing in...' : 'Sign In'}</span>
                </button>
              )}
            </div>
          </section>

          {/* Legal, Privacy Policy, Disclaimer & Account Deletion */}
          <LegalCompliancePanel onOpenAdPolicy={onOpenAdPolicy} />
        </div>
      )}
    </div>
  );
}
