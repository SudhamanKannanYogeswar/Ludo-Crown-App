import { useEffect, useState } from 'react';
import { Bot, Hand } from 'lucide-react';
import { getDiceThemeById, PLAYER_COLOR_META } from '../data/catalog';
import { PlayerColor } from '../types';

interface DiceControlProps {
  value: number;
  rolling: boolean;
  canRoll: boolean;
  diceThemeId: string;
  activeColor?: PlayerColor;
  onRoll: () => void;
  label?: string;
  statusSubtext?: string;
  fullWidth?: boolean;
  noMercyMode?: boolean;
  luckySixPrimed?: boolean;
  autoPlayActive?: boolean;
  autoPlayBusy?: boolean;
  onTakeControl?: () => void;
}

export const PIP_POSITIONS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [26, 26],
    [74, 26],
    [50, 50],
    [26, 74],
    [74, 74],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

interface TactileDieFaceProps {
  value: number;
  rolling?: boolean;
  diceThemeId?: string;
  goldSixHighlight?: boolean;
  size?: 'xs' | 'sm' | 'md';
  readyHop?: boolean;
}

/**
 * Reusable 3D Beveled Tabletop Die — crisp ink outline, subtle inner top highlight,
 * physical 3D bottom lip, and clean dimpled pips (zero fuzzy blur glow).
 * Used consistently in DiceControl AND inside active player seat cards.
 */
export function TactileDieFace({
  value,
  rolling = false,
  diceThemeId = 'dice_ivory',
  goldSixHighlight = false,
  size = 'md',
  readyHop = false,
}: TactileDieFaceProps) {
  const theme = getDiceThemeById(diceThemeId);
  const [tumbleFace, setTumbleFace] = useState(6);

  useEffect(() => {
    if (!rolling) return;
    const id = setInterval(() => {
      setTumbleFace((prev) => ((prev + Math.floor(Math.random() * 5)) % 6) + 1);
    }, 75);
    return () => clearInterval(id);
  }, [rolling]);

  const faceNum = rolling ? tumbleFace : value >= 1 && value <= 6 ? value : 6;
  const pips = PIP_POSITIONS[faceNum];
  const isSixGold = !rolling && goldSixHighlight && faceNum === 6;

  const boxSizeClass =
    size === 'xs'
      ? 'w-7 h-7 rounded-lg border-[1.75px] shadow-[0_2px_0_#111827]'
      : size === 'sm'
        ? 'w-8 h-8 rounded-[10px] border-2 shadow-[0_2px_0_#111827]'
        : 'w-9 h-9 sm:w-10 sm:h-10 rounded-xl border-2 shadow-[0_3px_0_rgba(17,24,39,0.88)]';
  const svgSizeClass =
    size === 'xs' ? 'w-5 h-5' : size === 'sm' ? 'w-6 h-6' : 'w-6 h-6 sm:w-7 sm:h-7';

  return (
    <div
      className={`relative shrink-0 flex items-center justify-center overflow-hidden ${boxSizeClass} ${
        rolling ? 'animate-dice-tumble' : readyHop ? 'animate-die-hop' : ''
      }`}
      style={{
        backgroundColor: isSixGold ? '#FEF08A' : theme.faceBg,
        borderColor: isSixGold ? '#92400E' : '#111827',
        boxShadow: isSixGold
          ? 'inset 0 2px 0 rgba(255,255,255,0.85), 0 2.5px 0 #92400E'
          : 'inset 0 2px 0 rgba(255,255,255,0.65), 0 2.5px 0 rgba(17,24,39,0.88)',
      }}
    >
      {/* Crisp top-edge glass bevel */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[36%] bg-gradient-to-b from-white/40 to-transparent"
      />
      <svg viewBox="0 0 100 100" className={`relative ${svgSizeClass}`} aria-hidden="true">
        {pips.map(([cx, cy], idx) => (
          <g key={idx}>
            <circle cx={cx} cy={cy + 2.4} r="10.2" fill="rgba(255,255,255,0.28)" />
            <circle
              cx={cx}
              cy={cy}
              r="10.2"
              fill={isSixGold ? '#B91C1C' : theme.pipColor}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function DiceControl({
  value,
  rolling,
  canRoll,
  diceThemeId,
  activeColor,
  onRoll,
  label = 'ROLL DICE',
  statusSubtext,
  fullWidth = false,
  noMercyMode = false,
  luckySixPrimed = false,
  autoPlayActive = false,
  autoPlayBusy = false,
  onTakeControl,
}: DiceControlProps) {
  const accentHex = activeColor ? PLAYER_COLOR_META[activeColor].fill : '#FACC15';
  const showLuckyGold = luckySixPrimed && canRoll && !rolling;
  const displayFace = showLuckyGold ? 6 : value >= 1 && value <= 6 ? value : 6;
  const showLiveAutoRoll = rolling || (value >= 1 && value <= 6);

  if (autoPlayActive && onTakeControl) {
    return (
      <button
        type="button"
        disabled={autoPlayBusy}
        onClick={onTakeControl}
        aria-label="Take Control from Auto-Play"
        className={`group relative flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-2xl transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#facc15] min-h-[52px] bg-gradient-to-b from-[#FFF9C4] via-[#FEF08A] to-[#FACC15] border-2 border-[#111827] shadow-[0_3px_0_#111827] active:translate-y-0.5 text-[#111827] cursor-pointer disabled:opacity-70 ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {showLiveAutoRoll ? (
            <div className="relative shrink-0">
              <TactileDieFace
                value={displayFace}
                rolling={rolling}
                diceThemeId={diceThemeId}
                goldSixHighlight={displayFace === 6}
                size="sm"
              />
              {activeColor && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-[1.5px] border-white"
                  style={{ backgroundColor: accentHex }}
                />
              )}
            </div>
          ) : (
            <div className="w-8 h-8 rounded-xl bg-[#111827] text-[#FACC15] flex items-center justify-center shrink-0">
              <Bot className="w-4.5 h-4.5" />
            </div>
          )}
          <div className="text-left min-w-0 flex-1">
            <div className="font-display text-xs sm:text-sm font-black leading-tight text-[#111827] truncate">
              {autoPlayBusy ? 'RESUMING...' : 'TAKE CONTROL'}
            </div>
            <div className="text-[10.5px] font-bold text-[#78350F] truncate mt-0.5">
              {rolling
                ? 'Rolling dice...'
                : value >= 1 && value <= 6 && statusSubtext
                  ? statusSubtext
                  : 'Auto-Play ON · Tap Play to resume'}
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-b from-[#3B82F6] via-[#2563EB] to-[#1D4ED8] text-white text-[11px] font-display font-extrabold shrink-0 border-2 border-[#111827] shadow-[0_2px_0_#111827]">
          <Hand className="w-3.5 h-3.5" />
          <span>Play</span>
        </span>
      </button>
    );
  }

  const activeButtonClass = showLuckyGold
    ? 'btn-gloss-sheen game-btn-gold'
    : 'btn-gloss-sheen game-btn-blue';
  const idleButtonClass =
    'bg-gradient-to-b from-white to-[#F8FAFC] border-2 border-[#111827]/20 shadow-[0_2px_0_rgba(17,24,39,0.12)] text-[#111827] cursor-not-allowed';

  return (
    <button
      type="button"
      onClick={onRoll}
      disabled={!canRoll || rolling}
      aria-label={
        showLuckyGold ? 'Roll guaranteed Lucky 6' : canRoll ? label : `Dice showing ${displayFace}`
      }
      className={`group relative flex items-center justify-center sm:justify-start gap-2.5 px-3.5 py-1.5 rounded-2xl transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#facc15] min-h-[52px] ${
        fullWidth ? 'w-full' : ''
      } ${canRoll && !rolling ? `${activeButtonClass} cursor-pointer` : idleButtonClass}`}
    >
      {/* Crisp Turn Pointer Arrow when it's your turn to roll */}
      {canRoll && !rolling && (
        <span
          aria-hidden="true"
          className={`animate-turn-arrow shrink-0 flex items-center justify-center ${
            showLuckyGold ? 'text-[#111827]' : 'text-[#FDE047]'
          }`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
            <path d="M4 9h9V5l8 7-8 7v-4H4z" />
          </svg>
        </span>
      )}

      {/* Studio-grade 3D Beveled Tabletop Die (Zero odd blur halo) */}
      <TactileDieFace
        value={displayFace}
        rolling={rolling}
        diceThemeId={diceThemeId}
        goldSixHighlight={showLuckyGold || (!canRoll && value === 6)}
        size="md"
        readyHop={canRoll && !rolling}
      />

      <div className="text-left min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {!canRoll && activeColor && (
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#111827]/40"
              style={{ backgroundColor: accentHex }}
            />
          )}
          <div
            className={`font-display text-sm sm:text-base font-extrabold whitespace-nowrap leading-tight tracking-wide ${
              showLuckyGold
                ? 'text-[#111827]'
                : canRoll && !rolling
                  ? 'text-white'
                  : 'text-[#111827]'
            }`}
          >
            {rolling
              ? 'ROLLING...'
              : showLuckyGold
                ? 'LUCKY 6 READY!'
                : canRoll
                  ? label
                  : value > 0
                    ? `ROLLED ${value}!`
                    : 'WAIT TURN'}
          </div>
        </div>
        <div
          className={`text-[11px] font-bold truncate mt-0.5 ${
            showLuckyGold
              ? 'text-[#78350F]'
              : canRoll && !rolling
                ? noMercyMode
                  ? 'text-[#E0F2FE]'
                  : 'text-[#DBEAFE]'
                : 'text-[#64748B]'
          }`}
        >
          {showLuckyGold
            ? 'Guaranteed 6 — Tap to Roll!'
            : statusSubtext ||
              (canRoll
                ? 'Your Turn — Tap to Roll!'
                : value > 0
                  ? 'Tap a bouncing pawn'
                  : 'Opponent playing...')}
        </div>
      </div>
    </button>
  );
}
