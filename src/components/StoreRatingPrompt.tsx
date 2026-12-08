import { Star, X } from 'lucide-react';
import {
  getPreferredStoreReviewUrl,
  markStoreRatingCompleted,
  markStoreRatingNeverAsk,
} from '../services/storeRatingService';

interface StoreRatingPromptProps {
  open: boolean;
  totalWins: number;
  onClose: () => void;
}

/**
 * Play Store & App Store policy-compliant rating prompt:
 * - Zero incentivized rewards (no coins/gems offered for rating)
 * - Appears only on Home right after a milestone win (2+ wins)
 * - Clean mobile bottom sheet with generous touch targets and permanent opt-out
 */
export function StoreRatingPrompt({ open, totalWins, onClose }: StoreRatingPromptProps) {
  if (!open) return null;

  const storeUrl = getPreferredStoreReviewUrl();

  const handleOpenStore = () => {
    markStoreRatingCompleted();
    onClose();
    try {
      const link = document.createElement('a');
      link.href = storeUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      // Safe no-op if external navigation blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-[76] bg-[#0F172A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Rate Ludo Crown"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 animate-pop-in bg-white border-t-2 sm:border-2 border-[#111827] shadow-[0_-4px_24px_rgba(15,23,42,0.28)] sm:shadow-[0_6px_0_#111827] text-[#111827]">
        <div className="mx-auto w-10 h-1.5 rounded-full bg-[#CBD5E1] sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#FEF08A] border-2 border-[#111827] flex items-center justify-center text-[#B45309] shrink-0">
              <Star className="w-5 h-5 fill-current" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-extrabold leading-tight text-[#111827]">
                Enjoying Ludo Crown?
              </h2>
              <p className="text-xs font-semibold text-[#475569]">
                {totalWins} victories and counting
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] p-1.5 rounded-xl flex items-center justify-center cursor-pointer bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] touch-manipulation"
            aria-label="Close rating prompt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[#475569]">
          A quick rating on the store helps more players discover Classic &amp; No Mercy tables and keeps online matchmaking fast.
        </p>

        <div className="flex items-center justify-center gap-1.5 py-1" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} className="w-6 h-6 text-[#F59E0B] fill-[#FACC15]" />
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleOpenStore}
            className="min-h-[48px] w-full py-2.5 px-4 rounded-2xl game-btn-blue font-display font-extrabold text-sm cursor-pointer touch-manipulation"
          >
            Rate Ludo Crown
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] py-2 px-3 rounded-2xl border-2 border-[#CBD5E1] hover:border-[#111827] bg-[#F8FAFC] font-display font-extrabold text-xs text-[#334155] cursor-pointer touch-manipulation"
            >
              Not Now
            </button>
            <button
              type="button"
              onClick={() => {
                markStoreRatingNeverAsk();
                onClose();
              }}
              className="min-h-[44px] py-2 px-3 rounded-2xl border-2 border-[#E2E8F0] hover:border-[#111827] bg-white font-display font-bold text-xs text-[#64748B] cursor-pointer touch-manipulation"
            >
              Never Ask
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
