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
          const found = await fetchEbookById(id);
          return [id, found] as const;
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
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl border border-[#D6E1E9] p-5 animate-pulse space-y-4"
            >
              <div className="aspect-[2/3] bg-[#EAF7FD] rounded-xl" />
              <div className="h-5 bg-[#D6E1E9] rounded w-3/4" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="bg-white rounded-2xl border border-[#D6E1E9] shadow-sm p-8">
          <div className="w-12 h-12 rounded-xl bg-[#EAF7FD] border border-[#D6E1E9] flex items-center justify-center mx-auto mb-4">
            <BookOpen size={22} color="#006C98" />
          </div>
          <h1 className="text-2xl font-bold text-[#152635]">Minha biblioteca</h1>
          <p className="mt-2 text-sm text-[#526575]">
            Inicia sessão para aceder aos e-books com acesso activo e retomar a leitura onde paraste.
          </p>
          <Link
            to="/entrar?next=/biblioteca"
            className="mt-6 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
          >
            Entrar na conta
          </Link>
        </div>
      </div>
    );
  }

  if (!isEmailVerified) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-10">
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
    <div className="bg-[#F5F8FB] min-h-[calc(100vh-4rem)] py-8 sm:py-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-[26px] sm:text-[32px] font-bold text-[#152635]">
              Minha biblioteca
            </h1>
            <p className="text-sm text-[#526575] mt-1">
              Os teus e-books com acesso activo, sincronizados entre telemóvel, tablet e computador.
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-[#D6E1E9] bg-white hover:bg-[#F5F8FB] text-sm font-semibold text-[#152635] whitespace-nowrap shrink-0"
          >
            Explorar marketplace
          </Link>
        </div>

        {items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#D6E1E9] p-10 text-center">
            <h2 className="text-lg font-bold text-[#152635]">
              A tua biblioteca ainda está vazia
            </h2>
            <p className="mt-1.5 text-sm text-[#526575] max-w-md mx-auto">
              Assim que o pagamento do teu pedido for confirmado (ou activares um link de compra WhatsApp), o e-book aparece aqui automaticamente.
            </p>
            <Link
              to="/"
              className="mt-5 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
            >
              Ver e-books disponíveis
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map(({ entitlement, ebook, progress }) => {
              const pct = progress?.percent ?? 0;
              return (
                <div
                  key={entitlement.id}
                  className="bg-white rounded-2xl border border-[#D6E1E9] shadow-xs overflow-hidden flex flex-col"
                >
                  <EbookCover src={ebook.coverUrl} title={ebook.title} />

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#526575]">
                          {ebook.niche} · <span className="uppercase">{ebook.fileType}</span>
                        </span>
                        <span className="font-semibold text-[#217346]">
                          Acesso activo
                        </span>
                      </div>

                      <h2 className="mt-1.5 text-base font-bold text-[#152635] leading-snug line-clamp-2">
                        {ebook.title}
                      </h2>
                      <p className="mt-1 text-sm text-[#526575]">{ebook.author}</p>

                      {/* Barra de progresso */}
                      <div className="mt-4 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#526575]">Progresso de leitura</span>
                          <span className="font-semibold text-[#152635] tabular-nums">
                            {pct}% lido
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#EAF7FD] border border-[#D6E1E9] overflow-hidden">
                          <div
                            className="h-full bg-[#25A7E0] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <p className="mt-3 text-xs text-[#526575] inline-flex items-center gap-1">
                        <ShieldCheck size={13} color="#217346" />
                        Garantia até {formatDateMZ(entitlement.guaranteeEndsAt)}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#D6E1E9] flex items-center gap-2">
                      <Link
                        to={`/ler/${ebook.id}`}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        <BookOpen size={16} />
                        {pct > 0 ? 'Continuar a ler' : 'Começar a ler'}
                      </Link>
                      <Link
                        to={`/ebook/${ebook.id}#avaliar`}
                        title="Avaliar e-book"
                        className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-lg border border-[#D6E1E9] text-[#152635] hover:bg-[#F5F8FB] text-sm font-semibold whitespace-nowrap"
                      >
                        <Star size={15} color="#152635" fill="#F29A0A" />
                        Avaliar
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
