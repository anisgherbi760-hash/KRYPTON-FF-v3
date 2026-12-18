import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('KRYPTON FF UI recovered from error:', error, info);
  }

  private handleResetHome = () => {
    this.setState({ hasError: false, errorMessage: null });
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#080B16] text-[#F8FAFC] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full rounded-2xl border border-[#00E5FF]/30 bg-[#0E1326] p-6 text-center space-y-4 shadow-[0_20px_60px_rgba(0,0,0,0.65),0_0_32px_rgba(0,229,255,0.12)]">
            <h1 className="font-display text-2xl font-bold bg-gradient-to-r from-[#00E5FF] via-[#2563EB] to-[#9333EA] bg-clip-text text-transparent">
              KRYPTON FF
            </h1>
            <p className="text-sm text-[#94A3B8]">
              حدث خطأ غير متوقع في عرض الواجهة. يمكنك إعادة تحميل الصفحة أو العودة للرئيسية للمتابعة.
            </p>
            {this.state.errorMessage && (
              <p className="text-xs font-mono-tabular text-red-300 break-words rounded-lg border border-red-500/25 bg-red-500/10 p-2.5">
                {this.state.errorMessage}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#2563EB] px-5 py-2.5 text-sm font-bold text-[#080B16] cursor-pointer hover:brightness-110 transition"
              >
                إعادة التحميل
              </button>
              <button
                type="button"
                onClick={this.handleResetHome}
                className="rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-[#F8FAFC] cursor-pointer hover:border-[#00E5FF]/50 transition"
              >
                العودة للرئيسية
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
