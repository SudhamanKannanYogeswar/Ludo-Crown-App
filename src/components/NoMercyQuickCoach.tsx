import { useState } from 'react';
import { Flame, Gift, ShieldAlert, Sparkles, X, Zap } from 'lucide-react';

interface NoMercyQuickCoachProps {
  open: boolean;
  onDismiss: (completed: boolean) => void;
}

const COACH_STEPS = [
  {
    icon: Gift,
    iconBg: 'bg-[#FEF08A] text-[#B45309]',
    stepLabel: 'Step 1 of 3',
    title: 'Land on ? Mystery Crates',
    body: 'Golden ? crates sit on the outer track. Land on one to spin and equip a surprise arena power into your dock.',
  },
  {
    icon: Zap,
    iconBg: 'bg-[#DBEAFE] text-[#1D4ED8]',
    stepLabel: 'Step 2 of 3',
    title: 'Cast Powers Before Rolling',
    body: 'On your turn, tap any power card in your dock before rolling the dice—hold up to 3 powers at once.',
  },
  {
    icon: ShieldAlert,
    iconBg: 'bg-[#FFE4E6] text-[#BE123C]',
    stepLabel: 'Step 3 of 3',
    title: 'Break Rivals & Defend Your Lead',
    body: 'Freeze leaders, place blocker walls, swap pins, or activate Shields & Dodges to survive and claim the crown!',
  },
];

/**
 * Lightweight 3-step first-time coach for No Mercy mode.
 * Non-portaled inline bottom sheet for clean mobile rendering and zero unmount races.
 */
export function NoMercyQuickCoach({ open, onDismiss }: NoMercyQuickCoachProps) {
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;

  const step = COACH_STEPS[stepIdx] || COACH_STEPS[0];
  const Icon = step.icon;
  const isLast = stepIdx >= COACH_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[74] bg-[#0F172A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="No Mercy quick guide"
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss(false);
      }}
    >
      <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 animate-pop-in bg-white border-t-2 sm:border-2 border-[#111827] shadow-[0_-4px_24px_rgba(15,23,42,0.28)] sm:shadow-[0_6px_0_#111827] text-[#111827]">
        <div className="mx-auto w-10 h-1.5 rounded-full bg-[#CBD5E1] sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#E11D48] shrink-0" />
            <span className="text-xs font-display font-extrabold text-[#BE123C]">
              No Mercy Quick Guide · {step.stepLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(false)}
            className="min-h-[36px] min-w-[36px] p-1.5 rounded-xl flex items-center justify-center cursor-pointer bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] touch-manipulation"
            aria-label="Skip guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-start gap-3.5 rounded-2xl bg-[#F8FAFC] border-2 border-[#E2E8F0] p-3.5">
          <div
            className={`w-12 h-12 rounded-2xl border-2 border-[#111827] flex items-center justify-center shrink-0 ${step.iconBg}`}
          >
            <Icon className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-extrabold text-[#111827] leading-snug">
              {step.title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#475569]">{step.body}</p>
          </div>
        </div>

        {/* Step progress bar */}
        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {COACH_STEPS.map((_, idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= stepIdx ? 'bg-[#E11D48]' : 'bg-[#E2E8F0]'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onDismiss(false)}
            className="min-h-[46px] px-4 py-2 rounded-2xl border-2 border-[#CBD5E1] hover:border-[#111827] bg-white font-display font-extrabold text-xs text-[#475569] cursor-pointer touch-manipulation"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={() => {
              if (isLast) {
                onDismiss(true);
              } else {
                setStepIdx((prev) => prev + 1);
              }
            }}
            className="min-h-[46px] flex-1 py-2.5 px-4 rounded-2xl game-btn-gold font-display font-extrabold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
          >
            {isLast ? (
              <>
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Got It! (+100 Coins)</span>
              </>
            ) : (
              <span>Next Tip</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
