import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, CheckCircle2, Search, ShieldCheck, Smartphone, X } from 'lucide-react';
import { EbookCover } from '../components/EbookCover';
import { LandingPage } from '../components/LandingPage';
import { StarRating } from '../components/StarRating';
import { useAuth } from '../contexts/AuthContext';
import { usePublishedEbooks } from '../hooks/useEbooks';
import { subscribeUserActiveEntitlements } from '../lib/library';
import { formatMZN } from '../types';

type SortTab = 'niche' | 'bestsellers' | 'recent' | 'top_rated';

export function MarketplacePage() {
  const { firebaseUser, profile, isAdmin, loading: authLoading } = useAuth();
  const { ebooks, loading } = usePublishedEbooks();
  const [ownedIds, setOwnedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<SortTab>('niche');
  const [selectedNiche, setSelectedNiche] = useState<string>('Todos');

  useEffect(() => {
    if (!firebaseUser) {
      setOwnedIds(new Set());
      return;
    }
    const unsub = subscribeUserActiveEntitlements(firebaseUser.uid, (list) => {
      setOwnedIds(new Set(list.map((e) => e.ebookId)));
    });
    return () => unsub();
  }, [firebaseUser]);

  const niches = useMemo(() => {
    const unique = Array.from(new Set(ebooks.map((b) => b.niche))).sort((a, b) =>
      a.localeCompare(b, 'pt')
    );
    return ['Todos', ...unique];
  }, [ebooks]);

  const filteredEbooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let result = ebooks.filter((book) => {
      const matchesSearch =
        !q ||
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.niche.toLowerCase().includes(q);
      const matchesNiche =
        activeTab !== 'niche' ||
        selectedNiche === 'Todos' ||
        book.niche === selectedNiche;
      return matchesSearch && matchesNiche;
    });

    if (activeTab === 'bestsellers') {
      result = [...result].sort((a, b) => b.salesCount - a.salesCount);
    } else if (activeTab === 'recent') {
      result = [...result].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } else if (activeTab === 'top_rated') {
      result = [...result].sort((a, b) => {
        if (b.ratingAvg !== a.ratingAvg) return b.ratingAvg - a.ratingAvg;
        return b.ratingCount - a.ratingCount;
      });
    }

    return result;
  }, [ebooks, searchQuery, activeTab, selectedNiche]);

  const tabs: { id: SortTab; label: string }[] = [
    { id: 'niche', label: 'Por nicho' },
    { id: 'bestsellers', label: 'Mais vendidos' },
    { id: 'recent', label: 'Recentes' },
    { id: 'top_rated', label: 'Mais bem classificados' },
  ];

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    (activeTab === 'niche' && selectedNiche !== 'Todos');

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="w-full max-w-5xl space-y-6 animate-pulse">
          <div className="h-44 bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444]" />
          <div className="h-20 bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444]" />
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LandingPage />;
  }

  return (
    <div className="space-y-6">
      {/* Cartão de boas-vindas estilo Tutora */}
      <section className="rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-xl sm:text-2xl font-bold text-[#152635] dark:text-[#F1F5F9] leading-tight tracking-tight">
              Olá, {profile?.name || 'leitor'}! Descobre e-books para ler em qualquer dispositivo
            </h1>
            <p className="mt-1.5 text-sm text-[#526575] dark:text-[#94A3B8] leading-relaxed">
              Solicita acesso pelo WhatsApp com pagamento em M-Pesa ou e-Mola (MZN) e retoma a tua leitura na tua biblioteca pessoal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#526575] dark:text-[#94A3B8] shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone size={15} color="#25A7E0" />
              M-Pesa e e-Mola
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BookOpen size={15} color="#25A7E0" />
              Leitura protegida
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={15} color="#217346" />
              Garantia de 7 dias
            </span>
          </div>
        </div>
      </section>

      {/* Barra de pesquisa e filtros */}
      <section className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="relative w-full lg:max-w-md">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#798B99] pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar por título, autor ou nicho..."
              aria-label="Pesquisar e-books"
              className="w-full pl-10 pr-4 py-2.5 bg-[#F5F8FB] dark:bg-[#0D1720] rounded-full border border-[#D6E1E9] dark:border-[#243444] text-[#152635] dark:text-[#F1F5F9] text-sm placeholder:text-[#526575] dark:placeholder:text-[#94A3B8] focus:outline-none focus:border-[#006C98]"
            />
          </div>

          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
            role="tablist"
            aria-label="Ordenar catálogo"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'bg-[#006C98] text-white'
                      : 'bg-[#F5F8FB] dark:bg-[#0D1720] text-[#526575] dark:text-[#CBD5E1] border border-[#D6E1E9] dark:border-[#243444] hover:text-[#152635] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {activeTab === 'niche' && (
          <div className="flex items-center gap-2 flex-wrap">
            {niches.map((niche) => {
              const active = selectedNiche === niche;
              return (
                <button
                  key={niche}
                  type="button"
                  onClick={() => setSelectedNiche(niche)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#EAF7FD] dark:bg-[#006C98]/30 text-[#006C98] dark:text-[#66C7F0] border border-[#25A7E0]/40'
                      : 'bg-[#F5F8FB] dark:bg-[#0D1720] text-[#526575] dark:text-[#94A3B8] border border-[#D6E1E9] dark:border-[#243444] hover:text-[#152635] dark:hover:text-white'
                  }`}
                >
                  {niche}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Cabeçalho de contagem e grelha organizada de e-books */}
      <section className="space-y-3.5">
        {!loading && ebooks.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <p className="text-xs font-semibold text-[#526575] dark:text-[#94A3B8]">
              {filteredEbooks.length === 1
                ? '1 e-book no catálogo'
                : `${filteredEbooks.length} e-books no catálogo`}
              {activeTab === 'niche' && selectedNiche !== 'Todos'
                ? ` · ${selectedNiche}`
                : ''}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedNiche('Todos');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] hover:underline cursor-pointer"
              >
                <X size={13} />
                Limpar filtros
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="bg-white dark:bg-[#16222E] rounded-2xl border border-[#D6E1E9] dark:border-[#243444] overflow-hidden animate-pulse"
              >
                <div className="w-full aspect-[2/3] bg-[#EAF7FD] dark:bg-[#1C2C3B]" />
                <div className="p-3 space-y-2">
                  <div className="h-3 bg-[#D6E1E9] dark:bg-[#243444] rounded w-1/3" />
                  <div className="h-4 bg-[#D6E1E9] dark:bg-[#243444] rounded w-5/6" />
                  <div className="h-3 bg-[#D6E1E9] dark:bg-[#243444] rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredEbooks.length === 0 ? (
          <div className="bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444] p-10 text-center">
            <h2 className="text-lg font-bold text-[#152635] dark:text-[#F1F5F9]">
              {ebooks.length === 0
                ? 'Ainda não há e-books publicados'
                : 'Nenhum e-book encontrado'}
            </h2>
            <p className="mt-1.5 text-sm text-[#526575] dark:text-[#94A3B8]">
              {ebooks.length === 0
                ? 'O catálogo será actualizado assim que os primeiros títulos forem publicados.'
                : 'Tenta outra palavra-chave ou limpa o filtro de nicho para ver todo o catálogo.'}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              {(searchQuery || selectedNiche !== 'Todos') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedNiche('Todos');
                  }}
                  className="px-4 py-2 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
              {isAdmin && ebooks.length === 0 && (
                <Link
                  to="/admin?sec=ebooks-new"
                  className="px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-[#006C98] dark:text-[#66C7F0] hover:bg-[#EAF7FD] dark:hover:bg-[#1C2C3B] text-sm font-semibold"
                >
                  Publicar primeiro e-book
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
            {filteredEbooks.map((book) => {
              const isOwned = ownedIds.has(book.id);
              return (
                <Link
                  key={book.id}
                  to={`/ebook/${book.id}`}
                  className="group bg-white dark:bg-[#16222E] rounded-2xl border border-[#D6E1E9]/90 dark:border-[#243444] shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 overflow-hidden flex flex-col"
                >
                  <div className="relative">
                    <EbookCover src={book.coverUrl} title={book.title} />
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-[#152635]/80 text-white text-[10px] font-bold uppercase tracking-wide backdrop-blur-xs">
                      {book.fileType}
                    </span>
                    {isOwned && (
                      <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#217346] text-white text-[10px] font-semibold shadow-xs">
                        <CheckCircle2 size={10} />
                        Na biblioteca
                      </span>
                    )}
                  </div>

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#006C98] dark:text-[#66C7F0] truncate">
                        {book.niche}
                      </p>

                      <h2 className="mt-1 text-[13px] font-bold text-[#152635] dark:text-[#F1F5F9] leading-snug group-hover:text-[#006C98] dark:group-hover:text-[#25A7E0] transition-colors line-clamp-2 min-h-[2.35rem]">
                        {book.title}
                      </h2>

                      <p className="mt-0.5 text-[11px] text-[#526575] dark:text-[#94A3B8] truncate">
                        {book.author}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[#D6E1E9]/70 dark:border-[#243444] flex items-center justify-between gap-2">
                      <StarRating
                        rating={book.ratingAvg}
                        count={book.ratingCount}
                        compact
                      />
                      <span className="text-xs sm:text-[13px] font-bold text-[#006C98] dark:text-[#66C7F0] tabular-nums whitespace-nowrap shrink-0">
                        {formatMZN(book.price)}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
