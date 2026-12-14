import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onRecordCrash?: (error: Error, componentStack: string) => void;
  onRecoverHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected UI error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    this.props.onRecordCrash?.(error, info.componentStack || '');
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center bg-[#020307] px-6 text-center text-slate-100">
          <div className="max-w-md rounded-3xl border border-rose-500/40 bg-slate-900/90 p-6 shadow-2xl">
            <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-rose-400" />
            <h1 className="text-lg font-semibold text-white">Sara AI Recovered from a Screen Error</h1>
            <p className="mt-2 text-xs text-slate-300">
              Your chats, API connections, and saved Knowledge Base remain safe on this device.
            </p>
            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-rose-300">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                this.props.onRecoverHome?.();
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <RotateCcw className="h-4 w-4" /> Return to Sara Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
