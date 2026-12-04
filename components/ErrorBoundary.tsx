'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected error occurred.';
    let isQuotaError = false;
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        readable = `${parsed.operationType?.toUpperCase() || 'SYNC'} on ${
          parsed.path || 'ledger'
        }: ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    if (readable.toLowerCase().includes('quota exceeded')) {
      isQuotaError = true;
    }
    return {
      hasError: true,
      errorMessage: readable,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error) {
    console.error('KyatLedger ErrorBoundary caught:', error);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '', isQuotaError: false });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F6] text-[#18181B] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#E7E5E0] rounded-2xl p-6 space-y-4">
            <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-serif text-xl font-semibold text-[#18181B]">
                {this.state.isQuotaError
                  ? 'Daily cloud quota reached'
                  : 'Unable to load your ledger'}
              </h1>
              <p className="text-sm text-[#64635E] leading-relaxed">
                {this.state.isQuotaError
                  ? 'Your Firebase Firestore free daily quota was exceeded. Quota resets automatically tomorrow.'
                  : 'Something interrupted cloud synchronization. Your saved data remains safe in Firebase.'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] font-mono text-xs text-[#64635E] break-words">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={this.handleReset}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#18181B] text-white text-sm font-medium hover:bg-[#27272A] transition-colors flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Reload KyatLedger
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
