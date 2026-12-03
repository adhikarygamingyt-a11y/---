import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AG BATTLE ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          friendly = `Database ${parsed.operationType || 'request'} failed on ${parsed.path || 'path'}: ${parsed.error}`;
        }
      } catch {
        // Keep plain message
      }

      return (
        <div className="ag-wrap" style={{ paddingTop: 48 }}>
          <div className="ag-card" style={{ borderColor: '#ef4444' }}>
            <h2 className="ag-h2" style={{ color: '#ef4444' }}>
              Something went wrong
            </h2>
            <p style={{ color: '#e9eefb', fontSize: 13, marginBottom: 14, wordBreak: 'break-word' }}>
              {friendly}
            </p>
            <button
              type="button"
              className="ag-btn"
              onClick={() => window.location.reload()}
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
