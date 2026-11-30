import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ShieldCheck, Star } from 'lucide-react';
import { EbookCover } from '../components/EbookCover';
import { VerifyEmailScreen } from '../components/VerifyEmailScreen';
import { useAuth } from '../contexts/AuthContext';
import { fetchEbookById } from '../hooks/useEbooks';
import {
  subscribeUserActiveEntitlements,
  subscribeUserReadingProgress,
} from '../lib/library';
import { prefetchEbookDetail, prefetchReader } from '../lib/routePrefetch';
import { Ebook, Entitlement, formatDateMZ, ReadingProgress } from '../types';

interface LibraryItem {
  entitlement: Entitlement;
  ebook: Ebook;
  progress?: ReadingProgress;
}

export function LibraryPage() {
  const { firebaseUser, isEmailVerified, loading: authLoading } = useAuth();
  const [entitlements, setEntitlements] = useState<Entitlement[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>({});
  const [ebooksMap, setEbooksMap] = useState<Record<string, Ebook>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!firebaseUser) {
      setEntitlements([]);
      setProgressMap({});
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubEnt = subscribeUserActiveEntitlements(firebaseUser.uid, (list) => {
      setEntitlements(list);
      setLoading(false);
    });
    const unsubProg = subscribeUserReadingProgress(firebaseUser.uid, setProgressMap);

    return () => {
      unsubEnt();
      unsubProg();
    };
  }, [firebaseUser, authLoading]);

  useEffect(() => {
    let active = true;
    async function loadEbooks() {
      const missingIds = entitlements
        .map((e) => e.ebookId)
        .filter((id) => !ebooksMap[id]);
      if (missingIds.length === 0) return;

      const entries = await Promise.all(
        missingIds.map(async (id) => {
          try {
            const found = await fetchEbookById(id);
            return [id, found] as const;
          } catch {
            return [id, null] as const;
          }
        })
      );

      if (!active) return;
      setEbooksMap((prev) => {
        const next = { ...prev };
        entries.forEach(([id, book]) => {
          if (book) next[id] = book;
        });
        return next;
      });
    }
    void loadEbooks();
    return () => {
      active = false;
    };
  }, [entitlements, ebooksMap]);

  if (authLoading || loading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div
            key={n}
            className="bg-white dark:bg-[#16222E] rounded-2xl border border-[#D6E1E9] dark:border-[#243444] p-3 animate-pulse space-y-3"
          >
            <div className="aspect-[2/3] bg-[#EAF7FD] dark:bg-[#1C2C3B] rounded-xl" />
            <div className="h-4 bg-[#D6E1E9] dark:bg-[#243444] rounded w-3/4" />
          </div>
        ))}
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444] shadow-sm p-8">
          <div className="w-12 h-12 rounded-xl bg-[#EAF7FD] dark:bg-[#1C2C3B] border border-[#D6E1E9] dark:border-[#243444] flex items-center justify-center mx-auto mb-4">
            <BookOpen size={22} color="#006C98" />
          </div>
          <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">Minha biblioteca</h1>
          <p className="mt-2 text-sm text-[#526575] dark:text-[#94A3B8]">
            Inicia sessão para aceder aos e-books com acesso activo e retomar a leitura onde paraste.
          </p>
          <Link
            to="/entrar?next=/biblioteca"
            className="mt-6 inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
          >
            Entrar na conta
          </Link>
        </div>
      </div>
    );
  }

  if (!isEmailVerified) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4 py-10">
        <VerifyEmailScreen />
      </div>
    );
  }

  const items = entitlements.reduce<LibraryItem[]>((acc, ent) => {
    const book = ebooksMap[ent.ebookId];
    if (book) {
      acc.push({
        entitlement: ent,
        ebook: book,
        progress: progressMap[ent.ebookId],
      });
    }
    return acc;
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
              Minha biblioteca
            </h1>
            {items.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#EAF7FD] dark:bg-[#006C98]/30 text-[#006C98] dark:text-[#66C7F0] text-xs font-semibold tabular-nums">
                {items.length === 1 ? '1 título' : `${items.length} títulos`}
              </span>
            )}
          </div>
          <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
            Os teus e-books com acesso activo, sincronizados entre telemóvel, tablet e computador.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center justify-center px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] text-xs font-semibold text-[#152635] dark:text-[#F1F5F9] whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Explorar catálogo
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444] p-10 text-center">
          <h2 className="text-lg font-bold text-[#152635] dark:text-[#F1F5F9]">
            A tua biblioteca ainda está vazia
          </h2>
          <p className="mt-1.5 text-sm text-[#526575] dark:text-[#94A3B8] max-w-md mx-auto">
            Assim que o pagamento do teu pedido for confirmado (ou activares um link de compra WhatsApp), o e-book aparece aqui automaticamente.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
          >
            Ver e-books disponíveis
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
          {items.map(({ entitlement, ebook, progress }) => {
            const pct = progress?.percent ?? 0;
            return (
              <div
                key={entitlement.id}
                className="group bg-white dark:bg-[#16222E] rounded-2xl border border-[#D6E1E9]/90 dark:border-[#243444] shadow-xs hover:shadow-md transition-all duration-150 overflow-hidden flex flex-col"
              >
                <div className="relative">
                  <EbookCover src={ebook.coverUrl} title={ebook.title} />
                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-[#152635]/80 text-white text-[10px] font-bold uppercase tracking-wide backdrop-blur-xs">
                    {ebook.fileType}
                  </span>
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#217346] text-white text-[10px] font-semibold shadow-xs">
                    Activo
                  </span>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#006C98] dark:text-[#66C7F0] truncate">
                      {ebook.niche}
                    </p>

                    <h2 className="mt-1 text-[13px] font-bold text-[#152635] dark:text-[#F1F5F9] leading-snug line-clamp-2 min-h-[2.35rem]">
                      {ebook.title}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[#526575] dark:text-[#94A3B8] truncate">
                      {ebook.author}
                    </p>

                    <div className="mt-2.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#526575] dark:text-[#94A3B8]">Progresso</span>
                        <span className="font-semibold text-[#152635] dark:text-[#F1F5F9] tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#EAF7FD] dark:bg-[#0D1720] border border-[#D6E1E9] dark:border-[#243444] overflow-hidden">
                        <div
                          className="h-full bg-[#25A7E0] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <p className="mt-2 text-[11px] text-[#526575] dark:text-[#94A3B8] inline-flex items-center gap-1 max-w-full">
                      <ShieldCheck size={12} className="text-[#217346] dark:text-[#4ADE80] shrink-0" />
                      <span className="truncate">Garantia {formatDateMZ(entitlement.guaranteeEndsAt)}</span>
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#D6E1E9]/70 dark:border-[#243444] flex items-center gap-1.5">
                    <Link
                      to={`/ler/${ebook.id}`}
                      onMouseEnter={prefetchReader}
                      onPointerDown={prefetchReader}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#006C98] hover:bg-[#005676] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <BookOpen size={14} />
                      {pct > 0 ? 'Continuar' : 'Ler agora'}
                    </Link>
                    <Link
                      to={`/ebook/${ebook.id}#avaliar`}
                      state={{ ebook }}
                      onMouseEnter={prefetchEbookDetail}
                      onPointerDown={prefetchEbookDetail}
                      title="Avaliar e-book"
                      aria-label={`Avaliar ${ebook.title}`}
                      className="inline-flex items-center justify-center p-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] text-[#152635] dark:text-[#F1F5F9] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B]"
                    >
                      <Star size={14} fill="#F29A0A" color="#F29A0A" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
