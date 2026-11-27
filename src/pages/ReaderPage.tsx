import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Lock, ShieldAlert } from 'lucide-react';
import { EpubReader } from '../components/EpubReader';
import { PdfReader } from '../components/PdfReader';
import { VerifyEmailScreen } from '../components/VerifyEmailScreen';
import { useAuth } from '../contexts/AuthContext';

export function ReaderPage() {
  const { ebookId } = useParams<{ ebookId: string }>();
  const { firebaseUser, isEmailVerified, loading: authLoading } = useAuth();

  const [verifying, setVerifying] = useState(true);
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
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(
        `/api/reader/verify?ebookId=${encodeURIComponent(ebookId)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setAuthorizedData(null);
        setDeniedMessage(
          body.error || 'Não tens permissão activa para ler este e-book.'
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

  // Revalidar direito ao regressar ao separador
  useEffect(() => {
    function handleReturn() {
      if (document.visibilityState === 'visible') {
        void verifyAccess();
      }
    }
    document.addEventListener('visibilitychange', handleReturn);
    window.addEventListener('focus', handleReturn);
    return () => {
      document.removeEventListener('visibilitychange', handleReturn);
      window.removeEventListener('focus', handleReturn);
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
            A preparar o leitor Pagefy.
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
            <Link
              to="/biblioteca"
              className="px-4 py-2 rounded-lg bg-[#006C98] text-white text-sm font-semibold"
            >
              Ir para biblioteca
            </Link>
            <Link
              to="/"
              className="px-4 py-2 rounded-lg border border-[#D6E1E9] text-[#152635] text-sm font-semibold"
            >
              Marketplace
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (authorizedData.fileType === 'epub') {
    return (
      <EpubReader
        ebookId={ebookId}
        title={authorizedData.title}
        watermarkLabel={authorizedData.watermarkLabel}
        onAccessRevoked={(reason) => {
          setAuthorizedData(null);
          setDeniedMessage(reason);
        }}
      />
    );
  }

  return (
    <PdfReader
      ebookId={ebookId}
      title={authorizedData.title}
      watermarkLabel={authorizedData.watermarkLabel}
      onAccessRevoked={(reason) => {
        setAuthorizedData(null);
        setDeniedMessage(reason);
      }}
    />
  );
}
