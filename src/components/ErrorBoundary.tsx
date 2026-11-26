import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { sanitizeErrorText } from '../lib/errors';

interface ErrorBoundaryProps {
  readonly children: ReactNode;
  readonly onResetSession?: () => void;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly safeMessage: string;
}

/**
 * React Error Boundary guaranteeing safe recovery without leaking raw PII or tokens.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      safeMessage: '',
    };
  }

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      safeMessage: sanitizeErrorText(error.message || 'Unexpected rendering error.'),
    };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[VaultDesk ErrorBoundary]', sanitizeErrorText(error.message), info.componentStack);
  }

  private readonly handleRecover = (): void => {
    this.setState({ hasError: false, safeMessage: '' });
    this.props.onResetSession?.();
  };

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-12 max-w-xl rounded-2xl border border-rose-500/40 bg-slate-900/90 p-6 text-slate-100 shadow-2xl"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" aria-hidden="true" />
            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-white">
                VaultDesk encountered a recoverable interface error
              </h2>
              <p className="text-sm text-slate-300">
                Your session remains in-memory only and no data was persisted externally.
              </p>
              <p className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-rose-300">
                {this.state.safeMessage}
              </p>
              <button
                type="button"
                onClick={this.handleRecover}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset Workspace &amp; Recover
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
