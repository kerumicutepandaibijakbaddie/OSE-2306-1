import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Portal ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    let displayDetail = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message);
      if (parsed && parsed.error) {
        displayDetail = `${parsed.operationType?.toUpperCase() || 'DATA'} error on ${
          parsed.path || 'database'
        }: ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] p-6">
        <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3 text-red-700">
            <AlertTriangle className="h-6 w-6 shrink-0" />
            <h1 className="text-lg font-semibold text-slate-900">Portal Encountered an Error</h1>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            A database permission or runtime issue prevented this view from loading. Check your
            Firestore security rules and account approval status.
          </p>
          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700 break-words">
            {displayDetail}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#0B192C] px-4 py-2 text-sm font-medium text-white hover:bg-[#132742]"
          >
            <RefreshCw className="h-4 w-4" />
            Reload Portal
          </button>
        </div>
      </div>
    );
  }
}
