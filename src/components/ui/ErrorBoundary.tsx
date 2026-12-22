import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let message = 'Something went wrong while loading this section.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) message = String(parsed.error);
    } catch {
      if (error.message && error.message.length < 180) message = error.message;
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('BINGO ErrorBoundary:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-white dark:bg-[#0B0D11]">
        <div className="max-w-md w-full text-center space-y-4">
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Unable to display BINGO
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1877F2] text-white text-sm font-medium hover:bg-[#1464D0] transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Reload app
          </button>
        </div>
      </div>
    );
  }
}
