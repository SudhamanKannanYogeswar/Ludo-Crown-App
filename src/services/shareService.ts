import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { GameMode, MatchSummary } from '../types';

export const PLAY_STORE_URL =
  (import.meta.env.VITE_PLAY_STORE_URL as string | undefined)?.trim() ||
  'https://play.google.com/store/apps/details?id=com.ludocrown.game';

export const DEEP_LINK_BASE_URL = (
  (import.meta.env.VITE_DEEP_LINK_BASE_URL as string | undefined)?.trim() ||
  'https://gen-lang-client-0829075952.web.app'
).replace(/\/+$/, '');

export function buildRoomDeepLinkUrl(roomCode: string): string {
  const clean = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return `${DEEP_LINK_BASE_URL}/join/${clean}`;
}

export function extractRoomCodeFromUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  // Match /join/XXXXXX or ludocrown://join/XXXXXX or ludocrown://room/XXXXXX
  const pathMatch = rawUrl.match(/(?:\/|\/\/)(?:join|room)\/([A-Za-z0-9]{6})(?:[/?#]|$)/i);
  if (pathMatch?.[1]) {
    return pathMatch[1].toUpperCase();
  }

  // Match query params ?room=XXXXXX, ?join=XXXXXX, ?code=XXXXXX
  try {
    const parsed = new URL(rawUrl);
    const param =
      parsed.searchParams.get('room') ||
      parsed.searchParams.get('join') ||
      parsed.searchParams.get('code');
    if (param) {
      const cleaned = param.trim().toUpperCase();
      if (/^[A-Z0-9]{6}$/.test(cleaned)) {
        return cleaned;
      }
    }
  } catch {
    // ignore malformed URLs
  }

  return null;
}

export function buildReferralDeepLinkUrl(referralCode: string): string {
  const clean = referralCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  return `${DEEP_LINK_BASE_URL}/?ref=${clean}`;
}

export function extractReferralCodeFromUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  const pathMatch = rawUrl.match(/(?:\/|\/\/)(?:ref|invite)\/([A-Za-z0-9]{6,10})(?:[/?#]|$)/i);
  if (pathMatch?.[1]) {
    return pathMatch[1].toUpperCase();
  }

  try {
    const parsed = new URL(rawUrl);
    const param = parsed.searchParams.get('ref') || parsed.searchParams.get('referral');
    if (param) {
      const cleaned = param.trim().toUpperCase();
      if (/^[A-Z0-9]{6,10}$/.test(cleaned)) {
        return cleaned;
      }
    }
  } catch {
    // ignore malformed URLs
  }

  return null;
}

export function listenForIncomingDeepLinks(
  onRoomCode: (code: string) => void,
  onReferralCode?: (code: string) => void
): () => void {
  let active = true;

  const handleUrl = (url?: string | null) => {
    if (!active || !url) return;
    const code = extractRoomCodeFromUrl(url);
    if (code) {
      onRoomCode(code);
    }
    const refCode = extractReferralCodeFromUrl(url);
    if (refCode && onReferralCode) {
      onReferralCode(refCode);
    }
  };

  // 1. Check current web browser URL (e.g. /join/K7M4P2, ?room=K7M4P2, or ?ref=LC4K9P2X)
  if (typeof window !== 'undefined' && window.location?.href) {
    const webCode = extractRoomCodeFromUrl(window.location.href);
    const webRef = extractReferralCodeFromUrl(window.location.href);
    if (webCode || webRef) {
      handleUrl(window.location.href);
      // Clean URL without reloading so page refreshes don't re-trigger old joins/referrals
      try {
        window.history.replaceState({}, document.title, '/');
      } catch {
        // ignore history API errors in restricted iframes
      }
    }
  }

  // 2. Native Android / iOS deep link handling (cold launch + warm resume)
  let removeNativeListener: (() => void) | null = null;
  if (Capacitor.isNativePlatform()) {
    CapacitorApp.getLaunchUrl()
      .then((launch) => {
        if (launch?.url) handleUrl(launch.url);
      })
      .catch(() => {});

    CapacitorApp.addListener('appUrlOpen', (event) => {
      handleUrl(event?.url);
    })
      .then((handle) => {
        if (!active) {
          handle.remove().catch(() => {});
        } else {
          removeNativeListener = () => {
            handle.remove().catch(() => {});
          };
        }
      })
      .catch(() => {});
  }

  return () => {
    active = false;
    if (removeNativeListener) removeNativeListener();
  };
}

export function buildRoomInviteShareText(opts: {
  roomCode: string;
  hostName: string;
  maxPlayers: 2 | 3 | 4;
  mode: GameMode;
  teamMode?: boolean;
}): string {
  const modeLabel = opts.teamMode
    ? '2v2 Team Up'
    : `${opts.maxPlayers}P ${opts.mode === 'quick' ? 'Quick' : 'Classic'}`;
  const joinUrl = buildRoomDeepLinkUrl(opts.roomCode);
  return [
    `🎲 ${opts.hostName} invited you to a ${modeLabel} Ludo Crown match!`,
    '',
    `👉 Tap to join directly:`,
    joinUrl,
    '',
    `🔑 Room Code: ${opts.roomCode}`,
    `📲 Get Ludo Crown on Google Play: ${PLAY_STORE_URL}`,
  ].join('\n');
}

export function buildReferralInviteShareText(opts: {
  referralCode: string;
  playerName: string;
}): string {
  const cleanCode = opts.referralCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  const refUrl = buildReferralDeepLinkUrl(cleanCode);
  return [
    `👑 ${opts.playerName} invited you to play Ludo Crown (Classic + No Mercy Arena)!`,
    '',
    `🎁 Claim +2,000 FREE Coins & 10 Gems when you join with my invite code:`,
    `🔑 Invite Code: ${cleanCode}`,
    '',
    `👉 Tap to claim & play:`,
    refUrl,
    '',
    `📲 Google Play: ${PLAY_STORE_URL}`,
  ].join('\n');
}

export function buildPostMatchShareText(opts: {
  summary: MatchSummary;
  playerName: string;
  isPassAndPlay?: boolean;
  roomCode?: string;
}): string {
  const { summary, playerName, isPassAndPlay, roomCode } = opts;
  const headline = isPassAndPlay
    ? `👑 ${summary.winnerName} won our Ludo Crown Pass & Play match in ${summary.turnsPlayed} turns!`
    : summary.won
      ? `👑 ${playerName} just won a Ludo Crown match in ${summary.turnsPlayed} turns (${summary.capturesByPlayer} captures)!`
      : `🎲 Great Ludo Crown battle (${summary.turnsPlayed} turns) — think you can beat me next round?`;

  const lines = [headline];
  if (roomCode) {
    lines.push(`Join my next table: ${buildRoomDeepLinkUrl(roomCode)}`);
  }
  lines.push('', 'Play Ludo Crown on Google Play:', PLAY_STORE_URL);
  return lines.join('\n');
}

export function buildCupInviteShareText(opts: {
  cupTitle: string;
  hostName: string;
  prizePool: number;
  openSeats: number;
  referralCode?: string;
}): string {
  const link = opts.referralCode
    ? buildReferralDeepLinkUrl(opts.referralCode)
    : DEEP_LINK_BASE_URL;
  return [
    `🏆 ${opts.hostName} invited you to join "${opts.cupTitle}" in Ludo Crown!`,
    `🪙 Prize Pool: ${opts.prizePool.toLocaleString()} Coins · ${opts.openSeats} open human seat${opts.openSeats === 1 ? '' : 's'} left`,
    '',
    `👉 Tap to join & claim your seat:`,
    link,
    opts.referralCode ? `🎁 Referral Code: ${opts.referralCode}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Safely shares an invite or match result to WhatsApp without unloading Android/iOS WebViews.
 * On Capacitor native apps, invokes the OS native Share sheet (with WhatsApp pinned at the top)
 * so the WebView never navigates away or triggers beforeunload. On web browsers, opens wa.me in a new tab.
 */
export async function shareViaWhatsApp(opts: {
  title: string;
  text: string;
  dialogTitle?: string;
}): Promise<'shared' | 'copied' | 'cancelled'> {
  if (Capacitor.isNativePlatform()) {
    return shareInviteOrResult({
      title: opts.title,
      text: opts.text,
      dialogTitle: opts.dialogTitle || 'Share via WhatsApp or Chat',
    });
  }
  try {
    const a = document.createElement('a');
    a.href = buildWhatsAppShareUrl(opts.text);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return 'shared';
  } catch {
    return shareInviteOrResult(opts);
  }
}

export async function shareInviteOrResult(opts: {
  title: string;
  text: string;
  dialogTitle?: string;
}): Promise<'shared' | 'copied' | 'cancelled'> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({
        title: opts.title,
        text: opts.text,
        dialogTitle: opts.dialogTitle || opts.title,
      });
      return 'shared';
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('cancel') || msg.includes('dismiss')) {
        return 'cancelled';
      }
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: opts.title,
        text: opts.text,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  try {
    await navigator.clipboard?.writeText(opts.text);
    return 'copied';
  } catch {
    return 'cancelled';
  }
}
