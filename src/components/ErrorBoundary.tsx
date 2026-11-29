import { Component, type ErrorInfo, type ReactNode } from 'react';
import { getFriendlyErrorMessage } from '../utils/firestoreErrors';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: getFriendlyErrorMessage(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application boundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0D0E11] text-[#F3F2EE] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-[#14161B] border border-[#2A2E3A] rounded-lg p-6 space-y-4">
            <p className="font-serif text-xl font-medium text-[#F3F2EE]">
              Canon 250 encountered an error
            </p>
            <p className="text-sm text-[#B7B9C2] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] rounded-md transition-colors cursor-pointer"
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
