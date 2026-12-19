import React, { Component, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home, RotateCcw } from 'lucide-react';
import { navigateTo } from '../utils/router';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isChunkError: boolean;
}

function isDynamicImportError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('loading chunk') ||
    lower.includes('chunkloaderror')
  );
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public declare props: ErrorBoundaryProps;
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    isChunkError: false,
  };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'An unexpected error occurred while displaying this page.';
    let message = raw;
    let isChunkError = isDynamicImportError(raw);

    if (isChunkError) {
      message =
        'A newer version of LoveWish may be available, or your connection dropped while loading this page. Reload to get the latest version.';
    } else {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.error) {
          message = String(parsed.error).toLowerCase().includes('permission')
            ? 'Access denied or session expired. Please sign in again to continue.'
            : String(parsed.error);
        }
      } catch {
        // Keep the original error message so real errors are never hidden
      }
    }

    return {
      hasError: true,
      errorMessage: message,
      isChunkError,
    };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('LoveWish ErrorBoundary caught:', error, errorInfo);
  }

  public componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '', isChunkError: false });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '', isChunkError: false });
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, errorMessage: '', isChunkError: false });
    navigateTo('/');
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FCF7F4] flex items-center justify-center p-6 text-center font-sans-clean">
          <div className="max-w-md w-full bg-white rounded-3xl border border-rose-200/80 shadow-sm p-8 space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                {this.state.isChunkError ? 'Unable to load this page' : 'Something went wrong'}
              </h1>
              <p className="text-sm text-stone-600 leading-relaxed break-words">
                {this.state.errorMessage}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              {!this.state.isChunkError && (
                <button
                  type="button"
                  onClick={this.handleReset}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Try Again</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors ${
                  this.state.isChunkError
                    ? 'bg-rose-700 hover:bg-rose-600 text-white'
                    : 'border border-stone-200 text-stone-700 hover:bg-stone-50'
                }`}
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reload Page</span>
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50 text-sm font-semibold cursor-pointer transition-colors"
              >
                <Home className="w-4 h-4" />
                <span>Home</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
