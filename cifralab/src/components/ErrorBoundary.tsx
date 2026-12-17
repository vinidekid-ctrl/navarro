import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  private isEnglish(): boolean {
    try {
      return window.localStorage.getItem('navarro_interface_language') === 'en';
    } catch {
      return false;
    }
  }

  private hasPortuguese(value: string): boolean {
    return /[áàâãéêíóôõúüç]|\b(não|nao|possível|possivel|salvar|salvo|documento|música|musica|acorde|tablatura|projeto|pasta|armazenamento|falha)\b/i.test(value);
  }

  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--studio-bg)] flex items-center justify-center p-6">
          <div className="max-w-lg w-full studio-card p-6 space-y-4">
            <h2 className="text-xl font-semibold text-[var(--studio-text)]">
              {this.isEnglish() ? 'Something interrupted the studio' : 'Algo interrompeu o estúdio'}
            </h2>
            <p className="text-sm text-[var(--studio-muted)] leading-relaxed">
              {this.isEnglish() ? 'The requested operation could not be completed. Reload the page to continue working.' : 'Não foi possível concluir a operação solicitada. Você pode recarregar a página para continuar trabalhando.'}
            </p>
            <div className="p-3 bg-[var(--studio-subtle)] border border-[var(--studio-border)] rounded-lg text-xs font-mono text-[var(--studio-muted)] break-words">
              {this.isEnglish() && this.hasPortuguese(this.state.message) ? 'An unexpected error occurred.' : this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 studio-btn-accent text-sm font-medium rounded-lg transition-colors"
            >
              {this.isEnglish() ? 'Reload app' : 'Recarregar aplicativo'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
