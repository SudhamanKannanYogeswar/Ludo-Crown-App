import React from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
  resetKey?: string | number | null;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, State> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  componentDidCatch(error: Error) {
    console.error('Ludo Crown ErrorBoundary caught:', error);
  }

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
    try {
      this.props.onReset?.();
    } catch {
      // Fall back safely
    }
  };

  render() {
    if (this.state.hasError) {
      let friendlySummary = 'Something interrupted your current screen, but your profile, coins, and active match are safe.';
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed?.error) {
          const raw = String(parsed.error).toLowerCase();
          if (raw.includes('permission') || raw.includes('denied')) {
            friendlySummary = 'Your table session needs a fresh sync. Tap Try Again or Reload to jump right back in.';
          } else if (raw.includes('network') || raw.includes('offline') || raw.includes('unavailable')) {
            friendlySummary = 'Your internet connection dipped while syncing the table. Reconnect and tap Try Again.';
          }
        }
      } catch {
        // plain error string
      }

      return (
        <div className="min-h-[60dvh] h-full bg-[#E6F4FF] text-[#111827] flex items-center justify-center p-5">
          <div className="max-w-md w-full studio-card rounded-3xl p-6 sm:p-7 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FEF9C3] border-2 border-[#111827] flex items-center justify-center shadow-[0_3px_0_#111827]">
              <RotateCcw className="w-7 h-7 text-[#B45309]" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-[#111827]">
              Table Session Paused
            </h1>
            <p className="mt-2 text-sm font-medium text-[#475569] leading-relaxed">
              {friendlySummary}
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-2.5 justify-center">
              <button
                type="button"
                onClick={this.handleRecover}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl game-btn-blue font-display font-extrabold text-sm cursor-pointer"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '' });
                  window.location.reload();
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl game-btn-white font-display font-extrabold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
