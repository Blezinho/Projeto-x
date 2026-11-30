import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  limit,
  query,
  where,
} from 'firebase/firestore';
import { EyeOff, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { EpubReader } from '../components/EpubReader';
import { PdfReader } from '../components/PdfReader';
import { VerifyEmailScreen } from '../components/VerifyEmailScreen';
import { STARTER_EBOOKS } from '../data/seedCatalog';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import {
  getCachedEbooks,
  getCachedEntitlements,
  setCachedEntitlements,
} from '../lib/localCache';
import { Ebook, Entitlement } from '../types';

interface FallbackEbookMeta {
  id: string;
  title: string;
  author: string;
  description: string;
  niche: string;
  filePath: string;
  fileType: 'pdf' | 'epub';
}

const VERIFY_RECHECK_TTL_MS = 120_000;

export function ReaderPage() {
  const { ebookId } = useParams<{ ebookId: string }>();
  const { firebaseUser, isAdmin, isEmailVerified, loading: authLoading } = useAuth();
  const lastVerifiedAtRef = useRef<number>(0);

  const [verifying, setVerifying] = useState(true);
  const [isObscured, setIsObscured] = useState(false);
  const [securityReason, setSecurityReason] = useState<string>(
    'O conteúdo foi ocultado porque o separador perdeu o foco ou foi detectada uma tentativa de captura de ecrã.'
  );
  const [authorizedData, setAuthorizedData] = useState<{
    fileType: 'pdf' | 'epub';
    title: string;
    watermarkLabel: string;
    isAdminPreview?: boolean;
    preferFallback?: boolean;
    fallbackEbook?: FallbackEbookMeta;
  } | null>(null);
  const [deniedMessage, setDeniedMessage] = useState<string | null>(null);
  const [loadErrorMessage, setLoadErrorMessage] = useState<string | null>(null);

  const checkClientFirestoreAccess = useCallback(
    async (
      uid: string,
      targetEbookId: string,
      adminUser: boolean
    ): Promise<{
      hasAccess: boolean;
      isAdminPreview: boolean;
      ebook: FallbackEbookMeta | null;
      reason?: string;
    }> => {
      let hasPurchasedEntitlement = false;
      let revokedExplicitly = false;

      const directRef = doc(db, 'entitlements', `${uid}_${targetEbookId}`);
      const directSnap = await getDocFromServer(directRef)
        .catch(() => getDoc(directRef))
        .catch(() => null);

      if (directSnap?.exists()) {
        const entData = directSnap.data() as Omit<Entitlement, 'id'>;
        if (entData.status === 'active') {
          hasPurchasedEntitlement = true;
          const existingCached = getCachedEntitlements(uid).filter(
            (e) => e.id !== directSnap.id
          );
          setCachedEntitlements(uid, [
            ...existingCached,
            { id: directSnap.id, ...entData },
          ]);
        } else {
          revokedExplicitly = true;
        }
      } else {
        const q = query(
          collection(db, 'entitlements'),
          where('userId', '==', uid),
          where('ebookId', '==', targetEbookId),
          where('status', '==', 'active'),
          limit(1)
        );
        const qSnap = await getDocsFromServer(q)
          .catch(() => getDocs(q))
          .catch(() => null);
        if (qSnap && !qSnap.empty) {
          hasPurchasedEntitlement = true;
          const matched = qSnap.docs[0];
          const entData = matched.data() as Omit<Entitlement, 'id'>;
          const existingCached = getCachedEntitlements(uid).filter(
            (e) => e.id !== matched.id
          );
          setCachedEntitlements(uid, [
            ...existingCached,
            { id: matched.id, ...entData },
          ]);
        } else {
          const cachedEnt = getCachedEntitlements(uid).find(
            (e) => e.ebookId === targetEbookId
          );
          if (cachedEnt?.status === 'active') {
            hasPurchasedEntitlement = true;
          } else if (cachedEnt?.status === 'revoked') {
            revokedExplicitly = true;
          }
        }
      }

      const hasAccess = adminUser || hasPurchasedEntitlement;
      const isAdminPreview = adminUser && !hasPurchasedEntitlement;

      if (!hasAccess) {
        return {
          hasAccess: false,
          isAdminPreview: false,
          ebook: null,
          reason: revokedExplicitly
            ? 'O teu direito de leitura foi revogado pelo administrador.'
            : 'Não tens permissão activa para ler este e-book.',
        };
      }

      const ebookRef = doc(db, 'ebooks', targetEbookId);
      const ebookSnap = await getDocFromServer(ebookRef)
        .catch(() => getDoc(ebookRef))
        .catch(() => null);
      const cachedBook =
        getCachedEbooks().find((b) => b.id === targetEbookId) ||
        STARTER_EBOOKS.find((b) => b.id === targetEbookId) ||
        null;

      if (!ebookSnap?.exists() && !cachedBook) {
        return {
          hasAccess: false,
          isAdminPreview: false,
          ebook: null,
          reason: 'Este e-book já não se encontra disponível no sistema.',
        };
      }

      const data = ebookSnap?.exists()
        ? (ebookSnap.data() as Omit<Ebook, 'id'>)
        : cachedBook!;

      return {
        hasAccess: true,
        isAdminPreview,
        ebook: {
          id: ebookSnap?.id || cachedBook!.id,
          title: String(data.title || 'E-book Pagefy'),
          author: String(data.author || 'Autor Pagefy'),
          description: String(data.description || ''),
          niche: String(data.niche || 'Geral'),
          filePath: String(data.filePath || ''),
          fileType: data.fileType === 'epub' ? 'epub' : 'pdf',
        },
      };
    },
    []
  );

  const verifyAccess = useCallback(
    async (force = false) => {
      if (!firebaseUser || !isEmailVerified || !ebookId) {
        setVerifying(false);
        return;
      }

      if (
        !force &&
        authorizedData &&
        Date.now() - lastVerifiedAtRef.current < VERIFY_RECHECK_TTL_MS
      ) {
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

      const clientCheckPromise = checkClientFirestoreAccess(
        firebaseUser.uid,
        ebookId,
        isAdmin
      ).catch(() => null);

      try {
        let res = await callVerify(false);

        if (res.status === 401 || res.status === 403) {
          res = await callVerify(true);
        }

        const contentType = res.headers.get('content-type') || '';
        const isJson = contentType.includes('application/json');
        const clientCheck = await clientCheckPromise;

        if (res.ok && isJson) {
          const data = (await res.json()) as {
            fileType: 'pdf' | 'epub';
            title: string;
            watermarkLabel: string;
            isAdminPreview?: boolean;
          };
          lastVerifiedAtRef.current = Date.now();
          setDeniedMessage(null);
          setLoadErrorMessage(null);
          setAuthorizedData({
            ...data,
            isAdminPreview:
              typeof data.isAdminPreview === 'boolean'
                ? data.isAdminPreview
                : Boolean(clientCheck?.isAdminPreview ?? isAdmin),
            preferFallback: false,
            fallbackEbook: clientCheck?.ebook || undefined,
          });
          return;
        }

        if (clientCheck?.hasAccess && clientCheck.ebook) {
          lastVerifiedAtRef.current = Date.now();
          setDeniedMessage(null);
          setLoadErrorMessage(null);
          setAuthorizedData({
            fileType: clientCheck.ebook.fileType,
            title: clientCheck.ebook.title,
            watermarkLabel: firebaseUser.email || firebaseUser.uid,
            isAdminPreview: clientCheck.isAdminPreview,
            preferFallback: true,
            fallbackEbook: clientCheck.ebook,
          });
          return;
        }

        const body = isJson
          ? ((await res.json().catch(() => ({}))) as { error?: string })
          : {};
        setAuthorizedData(null);
        setLoadErrorMessage(null);
        setDeniedMessage(
          clientCheck?.reason ||
            body.error ||
            'Não tens permissão activa para ler este e-book.'
        );
      } catch {
        const clientCheck = await clientCheckPromise;
        if (clientCheck?.hasAccess && clientCheck.ebook) {
          lastVerifiedAtRef.current = Date.now();
          setDeniedMessage(null);
          setLoadErrorMessage(null);
          setAuthorizedData({
            fileType: clientCheck.ebook.fileType,
            title: clientCheck.ebook.title,
            watermarkLabel: firebaseUser.email || firebaseUser.uid,
            isAdminPreview: clientCheck.isAdminPreview,
            preferFallback: true,
            fallbackEbook: clientCheck.ebook,
          });
          return;
        }

        setDeniedMessage(
          'Não foi possível confirmar o teu acesso neste momento. Verifica a tua ligação e tenta novamente.'
        );
      } finally {
        setVerifying(false);
      }
    },
    [authorizedData, checkClientFirestoreAccess, ebookId, firebaseUser, isAdmin, isEmailVerified]
  );

  useEffect(() => {
    if (!authLoading) {
      void verifyAccess(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, ebookId, firebaseUser?.uid, isEmailVerified, isAdmin]);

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
        void verifyAccess(false);
      }
    }

    function handleBlur() {
      triggerSecurityObscure(
        'O conteúdo foi ocultado porque a janela perdeu o foco ou foi aberta uma ferramenta externa/captura de ecrã.'
      );
    }

    function handleFocus() {
      if (document.visibilityState === 'visible') {
        void verifyAccess(false);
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

  if (deniedMessage || loadErrorMessage || !authorizedData || !ebookId) {
    const isDenied = Boolean(deniedMessage) || !authorizedData;
    return (
      <div className="min-h-screen bg-[#F5F8FB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#F7C6C2] p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#FEF2F2] border border-[#F7C6C2] flex items-center justify-center mx-auto">
            <ShieldAlert size={24} color="#B42318" />
          </div>
          <h1 className="text-xl font-bold text-[#152635]">
            {isDenied ? 'Acesso indisponível' : 'Erro ao abrir o e-book'}
          </h1>
          <p className="text-sm text-[#526575] leading-relaxed">
            {deniedMessage ||
              loadErrorMessage ||
              'Não tens um acesso activo para este título.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setVerifying(true);
                setLoadErrorMessage(null);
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
              preferFallback={authorizedData.preferFallback}
              fallbackEbook={authorizedData.fallbackEbook}
              isAdmin={isAdmin}
              isAdminPreview={Boolean(authorizedData.isAdminPreview)}
              onAccessRevoked={(reason) => {
                setAuthorizedData(null);
                setDeniedMessage(reason);
              }}
              onTechnicalError={(reason) => {
                setLoadErrorMessage(reason);
              }}
            />
          ) : (
            <PdfReader
              ebookId={ebookId}
              title={authorizedData.title}
              watermarkLabel={authorizedData.watermarkLabel}
              preferFallback={authorizedData.preferFallback}
              fallbackEbook={authorizedData.fallbackEbook}
              isAdmin={isAdmin}
              isAdminPreview={Boolean(authorizedData.isAdminPreview)}
              onAccessRevoked={(reason) => {
                setAuthorizedData(null);
                setDeniedMessage(reason);
              }}
              onTechnicalError={(reason) => {
                setLoadErrorMessage(reason);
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
