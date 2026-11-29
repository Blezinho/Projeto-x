import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EyeOff, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { EpubReader } from '../components/EpubReader';
import { PdfReader } from '../components/PdfReader';
import { VerifyEmailScreen } from '../components/VerifyEmailScreen';
import { useAuth } from '../contexts/AuthContext';

export function ReaderPage() {
  const { ebookId } = useParams<{ ebookId: string }>();
  const { firebaseUser, isEmailVerified, loading: authLoading } = useAuth();

  const [verifying, setVerifying] = useState(true);
  const [isObscured, setIsObscured] = useState(false);
  const [securityReason, setSecurityReason] = useState<string>(
    'O conteúdo foi ocultado porque o separador perdeu o foco ou foi detectada uma tentativa de captura de ecrã.'
  );
  const [authorizedData, setAuthorizedData] = useState<{
    fileType: 'pdf' | 'epub';
    title: string;
    watermarkLabel: string;
  } | null>(null);
  const [deniedMessage, setDeniedMessage] = useState<string | null>(null);

  const verifyAccess = useCallback(async () => {
    if (!firebaseUser || !isEmailVerified || !ebookId) {
      setVerifying(false);
      return;
    }

    async function callVerify(forceRefresh: boolean) {
      if (!firebaseUser || !ebookId) {
        throw new Error('Sessão inválida.');
      }
      const token = await firebaseUser.getIdToken(forceRefresh);
      return fetch(`/api/reader/verify?ebookId=${encodeURIComponent(ebookId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
    }

    try {
      let res = await callVerify(false);

      // Se houver falha de permissão com token antigo, actualiza uma vez o ID token
      if (res.status === 401 || res.status === 403) {
        res = await callVerify(true);
      }

      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');

      if (!res.ok) {
        const body = isJson
          ? ((await res.json().catch(() => ({}))) as { error?: string })
          : {};
        setAuthorizedData(null);
        setDeniedMessage(
          body.error ||
            (res.status >= 500 || !isJson
              ? `Não foi possível comunicar com o servidor do leitor (HTTP ${res.status}). Verifica a ligação e tenta novamente.`
              : 'Não tens permissão activa para ler este e-book.')
        );
        return;
      }

      const data = (await res.json()) as {
        fileType: 'pdf' | 'epub';
        title: string;
        watermarkLabel: string;
      };
      setDeniedMessage(null);
      setAuthorizedData(data);
    } catch {
      setDeniedMessage(
        'Leitura disponível apenas com ligação à internet para validar o teu acesso.'
      );
    } finally {
      setVerifying(false);
    }
  }, [ebookId, firebaseUser, isEmailVerified]);

  useEffect(() => {
    if (!authLoading) {
      void verifyAccess();
    }
  }, [authLoading, verifyAccess]);

  // Protecção activa contra captura de ecrã, perda de foco e atalhos não autorizados
  useEffect(() => {
    function triggerSecurityObscure(reason: string) {
      setSecurityReason(reason);
      setIsObscured(true);
    }

    function handleVisibilityChange() {
      if (document.visibilityState !== 'visible') {
        triggerSecurityObscure(
          'O conteúdo foi ocultado automaticamente por privacidade e segurança quando saíste do separador.'
        );
      } else {
        void verifyAccess();
      }
    }

    function handleBlur() {
      triggerSecurityObscure(
        'O conteúdo foi ocultado porque a janela perdeu o foco ou foi aberta uma ferramenta externa/captura de ecrã.'
      );
    }

    function handleFocus() {
      if (document.visibilityState === 'visible') {
        void verifyAccess();
      }
    }

    function isCaptureShortcut(e: KeyboardEvent): boolean {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      return (
        e.key === 'PrintScreen' ||
        e.code === 'PrintScreen' ||
        (e.metaKey && e.shiftKey && ['3', '4', '5', 's'].includes(key)) ||
        (e.ctrlKey && e.shiftKey && ['s', 'i', 'j', 'c'].includes(key)) ||
        (ctrlOrMeta && ['p', 's', 'u'].includes(key)) ||
        e.key === 'F12'
      );
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (isCaptureShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'PrintScreen' || e.shiftKey) {
          triggerSecurityObscure(
            'Captura de ecrã bloqueada. Os e-books da Pagefy têm protecção de privacidade, segurança e marca de água pessoal.'
          );
          try {
            void navigator.clipboard?.writeText('');
          } catch {
            // Sem permissão de escrita na área de transferência
          }
        }
      }
    }

    function handleKeyUp(e: KeyboardEvent) {
      if (isCaptureShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
        triggerSecurityObscure(
          'Captura de ecrã bloqueada. Os e-books da Pagefy têm protecção de privacidade, segurança e marca de água pessoal.'
        );
        try {
          void navigator.clipboard?.writeText('');
        } catch {
          // Sem permissão de escrita na área de transferência
        }
      }
    }

    function handleBeforePrint() {
      triggerSecurityObscure(
        'A impressão de conteúdos da Pagefy está bloqueada por motivos de direitos de autor.'
      );
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pagehide', handleBlur);
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pagehide', handleBlur);
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
    };
  }, [verifyAccess]);

  if (authLoading || verifying) {
    return (
      <div className="min-h-screen bg-[#F5F8FB] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-[#D6E1E9] p-8 text-center max-w-sm w-full">
          <p className="text-sm font-semibold text-[#152635]">
            A validar direito de leitura...
          </p>
          <p className="text-xs text-[#526575] mt-1">
            A preparar o leitor protegido Pagefy.
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="min-h-screen bg-[#F5F8FB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#D6E1E9] p-8 text-center space-y-4">
          <Lock size={26} color="#006C98" className="mx-auto" />
          <h1 className="text-xl font-bold text-[#152635]">
            Inicia sessão para ler
          </h1>
          <p className="text-sm text-[#526575]">
            O conteúdo deste e-book está protegido e associado à tua conta Pagefy.
          </p>
          <Link
            to={`/entrar?next=${encodeURIComponent(`/ler/${ebookId || ''}`)}`}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#006C98] text-white text-sm font-semibold"
          >
            Entrar na conta
          </Link>
        </div>
      </div>
    );
  }

  if (!isEmailVerified) {
    return (
      <div className="min-h-screen bg-[#F5F8FB] flex items-center justify-center p-6">
        <VerifyEmailScreen onVerified={() => void verifyAccess()} />
      </div>
    );
  }

  if (deniedMessage || !authorizedData || !ebookId) {
    return (
      <div className="min-h-screen bg-[#F5F8FB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#F7C6C2] p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#FEF2F2] border border-[#F7C6C2] flex items-center justify-center mx-auto">
            <ShieldAlert size={24} color="#B42318" />
          </div>
          <h1 className="text-xl font-bold text-[#152635]">
            Acesso indisponível
          </h1>
          <p className="text-sm text-[#526575] leading-relaxed">
            {deniedMessage || 'Não tens um acesso activo para este título.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setVerifying(true);
                void verifyAccess();
              }}
              className="px-4 py-2 rounded-lg bg-[#006C98] text-white text-sm font-semibold cursor-pointer"
            >
              Tentar novamente
            </button>
            <Link
              to="/biblioteca"
              className="px-4 py-2 rounded-lg border border-[#D6E1E9] text-[#152635] text-sm font-semibold"
            >
              Ir para biblioteca
            </Link>
            <Link
              to="/"
              className="px-4 py-2 rounded-lg border border-[#D6E1E9] text-[#152635] text-sm font-semibold"
            >
              Catálogo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="pagefy-print-block hidden min-h-screen items-center justify-center p-8 text-center bg-white text-[#152635]">
        <div className="max-w-md space-y-2">
          <p className="text-lg font-bold">Conteúdo protegido</p>
          <p className="text-sm text-[#526575]">
            A impressão e captura de ecrã de e-books da Pagefy não são permitidas. Conteúdo protegido, com marca de água do teu email. A partilha é proibida.
          </p>
        </div>
      </div>

      <div className="relative">
        <div className={isObscured ? 'opacity-0 invisible pointer-events-none select-none' : ''}>
          {authorizedData.fileType === 'epub' ? (
            <EpubReader
              ebookId={ebookId}
              title={authorizedData.title}
              watermarkLabel={authorizedData.watermarkLabel}
              onAccessRevoked={(reason) => {
                setAuthorizedData(null);
                setDeniedMessage(reason);
              }}
            />
          ) : (
            <PdfReader
              ebookId={ebookId}
              title={authorizedData.title}
              watermarkLabel={authorizedData.watermarkLabel}
              onAccessRevoked={(reason) => {
                setAuthorizedData(null);
                setDeniedMessage(reason);
              }}
            />
          )}
        </div>

        {isObscured && (
          <div className="fixed inset-0 z-50 bg-[#152635] text-white flex items-center justify-center p-6 text-center">
            <div className="max-w-md space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center mx-auto">
                <EyeOff size={26} color="#25A7E0" />
              </div>
              <h2 className="text-xl font-bold">Leitura protegida em pausa</h2>
              <p className="text-sm text-[#D6E1E9] leading-relaxed">
                {securityReason}
              </p>
              <p className="text-xs text-[#94A3B8] inline-flex items-center justify-center gap-1.5">
                <ShieldCheck size={14} color="#25A7E0" />
                Licença pessoal associada a {authorizedData.watermarkLabel}
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setIsObscured(false);
                    void verifyAccess();
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#25A7E0] hover:bg-[#006C98] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Retomar leitura
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
