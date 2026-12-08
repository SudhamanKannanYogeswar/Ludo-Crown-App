import { Capacitor } from '@capacitor/core';
import { getNoMercyVariantMeta } from '../data/noMercyCatalog';
import { MatchSummary } from '../types';
import { buildPostMatchShareText, shareInviteOrResult } from './shareService';

export interface VictoryCardInput {
  summary: MatchSummary;
  playerName: string;
  winStreak?: number;
  isPassAndPlay?: boolean;
  roomCode?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function formatOrdinal(rank: number): string {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

/**
 * Generates a crisp 1080x1350 (4:5 mobile story/status) branded PNG Victory Highlight Card
 * entirely on-device using HTML5 Canvas so it works offline and on low-bandwidth mobile networks.
 */
export async function renderVictoryCardBlob(input: VictoryCardInput): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const { summary, playerName, isPassAndPlay, roomCode } = input;
  const isNoMercy = Boolean(summary.noMercy?.enabled);
  const rank = summary.finishRank || (summary.won ? 1 : 2);
  const streak = Math.max(0, input.winStreak ?? summary.winStreakAfter ?? 0);

  // 1. Vibrant royal tabletop gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  if (isNoMercy) {
    bg.addColorStop(0, '#0F172A');
    bg.addColorStop(0.45, '#4C0519');
    bg.addColorStop(1, '#1E1B4B');
  } else {
    bg.addColorStop(0, '#0C4A6E');
    bg.addColorStop(0.5, '#1D4ED8');
    bg.addColorStop(1, '#0F172A');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative radial highlights
  const glow = ctx.createRadialGradient(width / 2, 290, 40, width / 2, 290, 520);
  glow.addColorStop(0, isNoMercy ? 'rgba(251, 113, 133, 0.34)' : 'rgba(250, 204, 21, 0.32)');
  glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric board dots
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  for (let gx = 60; gx < width; gx += 72) {
    for (let gy = 60; gy < height; gy += 72) {
      ctx.beginPath();
      ctx.arc(gx, gy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Main framed card surface
  const cardX = 64;
  const cardY = 64;
  const cardW = width - 128;
  const cardH = height - 128;

  // Hard offset card shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  drawRoundedRect(ctx, cardX + 10, cardY + 14, cardW, cardH, 48);
  ctx.fill();

  // Crisp ivory-white body
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#111827';
  ctx.stroke();

  // 3. Top Arena Header Band
  const headerH = 290;
  ctx.save();
  drawRoundedRect(ctx, cardX + 4, cardY + 4, cardW - 8, headerH, 42);
  ctx.clip();
  const headerGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  if (isNoMercy) {
    headerGrad.addColorStop(0, '#E11D48');
    headerGrad.addColorStop(0.6, '#BE123C');
    headerGrad.addColorStop(1, '#F59E0B');
  } else {
    headerGrad.addColorStop(0, '#2563EB');
    headerGrad.addColorStop(0.65, '#1D4ED8');
    headerGrad.addColorStop(1, '#0284C7');
  }
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);
  ctx.restore();

  // Brand title
  ctx.fillStyle = '#FEF08A';
  ctx.font = '800 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LUDO CROWN', width / 2, cardY + 72);

  // Mode descriptor line
  const modeLabel = isNoMercy && summary.noMercy
    ? `NO MERCY · ${getNoMercyVariantMeta(summary.noMercy.variant).name.toUpperCase()}`
    : isPassAndPlay
      ? 'PASS & PLAY MATCH'
      : summary.isTournament
        ? 'CHAMPIONSHIP CUP'
        : summary.isOnline
          ? 'LIVE MULTIPLAYER ARENA'
          : 'SOLO ARENA MATCH';

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(modeLabel, width / 2, cardY + 114);

  // Crown / Trophy Emblem Circle
  const emblemY = cardY + 225;
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(width / 2, emblemY, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#111827';
  ctx.stroke();

  // Draw crisp vector crown inside emblem
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 38, emblemY + 20);
  ctx.lineTo(width / 2 - 44, emblemY - 18);
  ctx.lineTo(width / 2 - 16, emblemY + 2);
  ctx.lineTo(width / 2, emblemY - 28);
  ctx.lineTo(width / 2 + 16, emblemY + 2);
  ctx.lineTo(width / 2 + 44, emblemY - 18);
  ctx.lineTo(width / 2 + 38, emblemY + 20);
  ctx.closePath();
  ctx.fill();

  // 4. Headline & Player Name
  const headline = isPassAndPlay
    ? `${summary.winnerName.toUpperCase()} WINS!`
    : summary.won
      ? 'CROWN VICTORY!'
      : `${formatOrdinal(rank).toUpperCase()} PLACE FINISH`;

  ctx.fillStyle = '#111827';
  ctx.font = '900 58px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(headline.slice(0, 24), width / 2, cardY + 372);

  const subName = isPassAndPlay
    ? `Played in ${summary.turnsPlayed} turns`
    : `${playerName} · Completed in ${summary.turnsPlayed} turns`;
  ctx.fillStyle = '#475569';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(subName.slice(0, 40), width / 2, cardY + 422);

  // Optional Win-Streak highlight line
  let nextY = cardY + 472;
  if (streak >= 2 && summary.won && !isPassAndPlay) {
    const streakLabel = `${streak}-WIN HOT STREAK ACTIVE`;
    ctx.fillStyle = '#FFF7ED';
    drawRoundedRect(ctx, width / 2 - 220, nextY - 34, 440, 54, 27);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#EA580C';
    ctx.stroke();

    ctx.fillStyle = '#C2410C';
    ctx.font = '800 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(streakLabel, width / 2, nextY + 2);
    nextY += 54;
  }

  // 5. Key Match Metrics Row (3 cards)
  const metricsY = nextY + 18;
  const boxGap = 24;
  const boxW = (cardW - 112 - boxGap * 2) / 3;
  const boxH = 152;
  const startX = cardX + 56;
  const finalCoins = summary.doubledWithAd ? summary.coinsEarned * 2 : summary.coinsEarned;

  const statItems = [
    {
      label: 'CAPTURES',
      value: String(summary.capturesByPlayer),
      bg: '#ECFDF5',
      border: '#10B981',
      labelColor: '#047857',
    },
    {
      label: 'SIXES ROLLED',
      value: String(summary.sixesByPlayer),
      bg: '#EFF6FF',
      border: '#3B82F6',
      labelColor: '#1D4ED8',
    },
    {
      label: finalCoins > 0 ? 'COINS WON' : 'TURNS',
      value: finalCoins > 0 ? `+${finalCoins}` : String(summary.turnsPlayed),
      bg: '#FEF9C3',
      border: '#EAB308',
      labelColor: '#854D0E',
    },
  ];

  statItems.forEach((item, idx) => {
    const bx = startX + idx * (boxW + boxGap);
    ctx.fillStyle = item.bg;
    drawRoundedRect(ctx, bx, metricsY, boxW, boxH, 26);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = item.border;
    ctx.stroke();

    ctx.fillStyle = item.labelColor;
    ctx.font = '800 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.label, bx + boxW / 2, metricsY + 48);

    ctx.fillStyle = '#111827';
    ctx.font = '900 54px system-ui, -apple-system, sans-serif';
    ctx.fillText(item.value, bx + boxW / 2, metricsY + 118);
  });

  // 6. Standings Table (up to 4 players)
  const standings = (summary.standings || []).slice(0, 4);
  let footerTopY = metricsY + boxH + 44;

  if (standings.length > 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('MATCH STANDINGS', startX, footerTopY);
    footerTopY += 20;

    const rowH = 66;
    const rowGap = 12;
    const colorDots: Record<string, string> = {
      red: '#EC1C24',
      green: '#10B981',
      blue: '#2563EB',
      yellow: '#F59E0B',
    };

    standings.forEach((entry, idx) => {
      const ry = footerTopY + idx * (rowH + rowGap);
      const isWinnerRow = entry.rank === 1;
      ctx.fillStyle = isWinnerRow ? '#FFFBEB' : '#F8FAFC';
      drawRoundedRect(ctx, startX, ry, cardW - 112, rowH, 18);
      ctx.fill();
      ctx.lineWidth = isWinnerRow ? 3 : 2;
      ctx.strokeStyle = isWinnerRow ? '#F59E0B' : '#CBD5E1';
      ctx.stroke();

      // Rank label
      ctx.fillStyle = isWinnerRow ? '#B45309' : '#475569';
      ctx.font = '900 26px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`#${entry.rank}`, startX + 24, ry + 42);

      // Color marker
      ctx.fillStyle = colorDots[entry.color] || '#1D4ED8';
      ctx.beginPath();
      ctx.arc(startX + 94, ry + 33, 12, 0, Math.PI * 2);
      ctx.fill();

      // Player name
      ctx.fillStyle = '#111827';
      ctx.font = '800 26px system-ui, -apple-system, sans-serif';
      const cleanName = entry.name.replace(/\s*\(Bot\)\s*/gi, '').slice(0, 18);
      ctx.fillText(cleanName, startX + 124, ry + 42);

      // Pawns finished
      ctx.fillStyle = entry.finishedTokens === 4 ? '#059669' : '#64748B';
      ctx.font = '800 24px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${entry.finishedTokens}/4 Home`, startX + cardW - 136, ry + 42);
    });
  }

  // 7. Footer Call-to-Action Strip
  const footBarH = 112;
  const footBarY = cardY + cardH - footBarH - 32;
  ctx.fillStyle = '#0F172A';
  drawRoundedRect(ctx, startX, footBarY, cardW - 112, footBarH, 24);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FEF08A';
  ctx.font = '900 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('Think you can beat me?', startX + 28, footBarY + 46);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 21px system-ui, -apple-system, sans-serif';
  const footerSub = roomCode
    ? `Room ${roomCode} · Download Ludo Crown on Google Play`
    : 'Classic & No Mercy 12-Power Ludo · Play Free';
  ctx.fillText(footerSub, startX + 28, footBarY + 82);

  return new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png', 0.94);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Shares the generated Victory Highlight Card PNG via native Web Share API (files)
 * where supported, or downloads the PNG card cleanly and triggers fallback share text.
 */
export async function shareVictoryHighlightCard(
  input: VictoryCardInput
): Promise<'shared_image' | 'downloaded_and_copied' | 'shared_text' | 'cancelled'> {
  const shareText = buildPostMatchShareText({
    summary: input.summary,
    playerName: input.playerName,
    isPassAndPlay: input.isPassAndPlay,
    roomCode: input.roomCode,
  });
  const title = input.summary.won ? 'Ludo Crown Victory!' : 'Ludo Crown Match Result';

  const blob = await renderVictoryCardBlob(input);
  if (blob && typeof File !== 'undefined') {
    const file = new File([blob], `ludo-crown-result-${Date.now()}.png`, {
      type: 'image/png',
    });

    // 1. Mobile browsers & modern WebViews supporting navigator.share({ files })
    if (
      !Capacitor.isNativePlatform() &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    ) {
      try {
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title,
            text: shareText,
            files: [file],
          });
          return 'shared_image';
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return 'cancelled';
        }
      }
    }

    // 2. Native Capacitor or desktop browser: trigger instant image save + share text
    if (!Capacitor.isNativePlatform()) {
      try {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `ludo-crown-victory.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        try {
          await navigator.clipboard?.writeText(shareText);
        } catch {
          // ignore clipboard denial
        }
        return 'downloaded_and_copied';
      } catch {
        // fall through to text share
      }
    }
  }

  const res = await shareInviteOrResult({
    title,
    text: shareText,
    dialogTitle: 'Share Ludo Crown Victory Card',
  });
  return res === 'cancelled' ? 'cancelled' : 'shared_text';
}
