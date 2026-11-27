import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface HudErrorBoundaryProps {
  children: ReactNode;
}

interface HudErrorBoundaryState {
  hasError: boolean;
}

export class HudErrorBoundary extends Component<HudErrorBoundaryProps, HudErrorBoundaryState> {
  state: HudErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): HudErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[hud] crashed', error, errorInfo);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export default HudErrorBoundary;
