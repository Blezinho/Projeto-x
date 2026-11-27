import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Ocorreu um erro inesperado.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      if (friendly.startsWith('{') && friendly.includes('operationType')) {
        friendly =
          'Sem permissão para aceder a estes dados ou sessão expirada. Tenta iniciar sessão novamente.';
      }
      return (
        <div className="min-h-screen bg-[#F5F8FB] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-xl border border-[#D6E1E9] shadow-sm p-6 text-center">
            <h1 className="text-xl font-bold text-[#152635] mb-2">
              Algo correu mal
            </h1>
            <p className="text-sm text-[#526575] mb-6">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
