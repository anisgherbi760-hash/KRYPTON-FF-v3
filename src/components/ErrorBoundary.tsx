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

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#06090D] text-[#F8FAFC] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full rounded-2xl border border-white/15 bg-[#111820] p-6 text-center space-y-4">
            <h1 className="font-display text-xl font-bold text-[#18B982]">
              KRYPTON FF
            </h1>
            <p className="text-sm text-[#94A3B8]">
              حدث خطأ غير متوقع في عرض الواجهة. يمكنك إعادة تحميل الصفحة للمتابعة.
            </p>
            {this.state.errorMessage && (
              <p className="text-xs font-mono-tabular text-red-300 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-[#18B982] px-6 py-2.5 text-sm font-bold text-[#06090D] cursor-pointer"
            >
              إعادة التحميل
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
