import React from 'react';
import { Home, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
  resetKey?: string | number | null;
  /**
   * When true and onReset is provided, a single transient render error (e.g. mid-transition unmount)
   * automatically recovers back to Home without stranding the player on a blocking error screen.
   * Cooldown-guarded (10s) to guarantee zero recovery loops.
   */
  autoRecover?: boolean;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  recovering: boolean;
}

const AUTO_RECOVER_COOLDOWN_MS = 10_000;

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, State> {
  private lastAutoRecoverMs = 0;
  private recoverTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '', recovering: false };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      if (this.recoverTimer) {
        clearTimeout(this.recoverTimer);
        this.recoverTimer = null;
      }
      this.setState({ hasError: false, errorMessage: '', recovering: false });
    }
  }

  componentDidCatch(error: Error) {
    console.error('Ludo Crown ErrorBoundary caught:', error);

    const now = Date.now();
    if (
      this.props.autoRecover &&
      this.props.onReset &&
      now - this.lastAutoRecoverMs > AUTO_RECOVER_COOLDOWN_MS
    ) {
      this.lastAutoRecoverMs = now;
      this.setState({ recovering: true });
      if (this.recoverTimer) clearTimeout(this.recoverTimer);
      this.recoverTimer = setTimeout(() => {
        this.recoverTimer = null;
        this.handleRecover();
      }, 0);
    }
  }

  componentWillUnmount() {
    if (this.recoverTimer) {
      clearTimeout(this.recoverTimer);
      this.recoverTimer = null;
    }
  }

  handleRecover = () => {
    try {
      this.props.onReset?.();
    } catch {
      // Fall back safely
    }
    this.setState({ hasError: false, errorMessage: '', recovering: false });
  };

  render() {
    if (this.state.hasError) {
      if (this.state.recovering) {
        return (
          <div className="min-h-[60dvh] h-full bg-[#E6F4FF] text-[#111827] flex items-center justify-center p-5">
            <div className="max-w-xs w-full studio-card rounded-3xl p-6 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#DBEAFE] border-2 border-[#111827] flex items-center justify-center shadow-[0_3px_0_#111827]">
                <Home className="w-6 h-6 text-[#1D4ED8] animate-pulse" />
              </div>
              <p className="mt-3 font-display text-base font-extrabold text-[#111827]">
                Returning to Home...
              </p>
            </div>
          </div>
        );
      }

      let friendlySummary =
        'We safely returned you from an interrupted screen. Your profile, coins, and any running match are completely safe.';
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed?.error) {
          const raw = String(parsed.error).toLowerCase();
          if (raw.includes('permission') || raw.includes('denied')) {
            friendlySummary =
              'Your table session needs a quick refresh. Tap Back to Home to jump right back in.';
          } else if (
            raw.includes('network') ||
            raw.includes('offline') ||
            raw.includes('unavailable')
          ) {
            friendlySummary =
              'Your internet connection dipped while syncing the table. Tap Back to Home once reconnected.';
          } else if (raw.includes('internal assertion') || raw.includes('unexpected state')) {
            friendlySummary =
              'Live cloud sync hit a temporary connection hiccup. Tap Reload App to refresh your session cleanly.';
          }
        }
      } catch {
        const raw = this.state.errorMessage.toLowerCase();
        if (raw.includes('internal assertion') || raw.includes('unexpected state')) {
          friendlySummary =
            'Live cloud sync hit a temporary connection hiccup. Tap Reload App to refresh your session cleanly.';
        }
      }

      return (
        <div className="min-h-[60dvh] h-full bg-[#E6F4FF] text-[#111827] flex items-center justify-center p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="max-w-sm w-full studio-card rounded-3xl p-6 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FEF9C3] border-2 border-[#111827] flex items-center justify-center shadow-[0_3px_0_#111827]">
              <Home className="w-7 h-7 text-[#B45309]" />
            </div>
            <h1 className="mt-4 font-display text-xl sm:text-2xl font-extrabold text-[#111827]">
              Screen Interrupted
            </h1>
            <p className="mt-2 text-xs sm:text-sm font-medium text-[#475569] leading-relaxed">
              {friendlySummary}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={this.handleRecover}
                className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl game-btn-blue font-display font-extrabold text-sm cursor-pointer touch-manipulation"
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>{this.props.onReset ? 'Back to Home' : 'Try Again'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '', recovering: false });
                  window.location.reload();
                }}
                className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl game-btn-white font-display font-extrabold text-sm cursor-pointer touch-manipulation"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Reload App</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
