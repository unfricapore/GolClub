import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Error inesperado en la aplicación.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[Footbito ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--bg-app)] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Algo salió mal en el vestuario
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              No se pudo completar la operación solicitada. Recarga la pantalla para continuar gestionando tu club.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Recargar Footbito
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
