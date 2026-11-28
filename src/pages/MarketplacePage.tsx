import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ShieldCheck, Smartphone, BookOpen } from 'lucide-react';
import { EbookCover } from '../components/EbookCover';
import { LandingPage } from '../components/LandingPage';
import { StarRating } from '../components/StarRating';
import { useAuth } from '../contexts/AuthContext';
import { usePublishedEbooks } from '../hooks/useEbooks';
import { formatMZN } from '../types';

type SortTab = 'niche' | 'bestsellers' | 'recent' | 'top_rated';

export function MarketplacePage() {
  const { firebaseUser, profile, loading: authLoading } = useAuth();
  const { ebooks, loading } = usePublishedEbooks();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<SortTab>('niche');
  const [selectedNiche, setSelectedNiche] = useState<string>('Todos');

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

  if (authLoading) {
    return (
      <div className="bg-[#F5F8FB] min-h-[calc(100vh-4rem)] flex items-center justify-center p-6">
        <div className="w-full max-w-5xl space-y-6 animate-pulse">
          <div className="h-64 bg-white rounded-2xl border border-[#D6E1E9]" />
          <div className="h-24 bg-white rounded-2xl border border-[#D6E1E9]" />
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LandingPage />;
  }

  return (
    <div className="bg-[#F5F8FB] min-h-[calc(100vh-4rem)]">
      {/* Secção Hero do catálogo autenticado */}
      <section className="bg-white border-b border-[#D6E1E9]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
          <div className="max-w-3xl">
            <h1 className="text-[26px] sm:text-[38px] font-bold text-[#152635] leading-tight tracking-tight">
              E-books práticos para ler em qualquer dispositivo em Moçambique
            </h1>
            <p className="mt-3 text-base text-[#526575] leading-relaxed max-w-2xl">
              {`Bem-vindo, ${profile?.name || 'leitor'}. Escolhe um título, solicita acesso pelo WhatsApp com pagamento em M-Pesa ou e-Mola e retoma a tua leitura onde paraste.`}
            </p>

            {/* Destaques informativos sem caixas pesadas */}
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#526575]">
              <span className="inline-flex items-center gap-1.5">
                <Smartphone size={16} color="#25A7E0" />
                M-Pesa e e-Mola em MZN
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BookOpen size={16} color="#25A7E0" />
                Retoma de leitura entre dispositivos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={16} color="#25A7E0" />
                Garantia de 7 dias
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Catálogo: pesquisa, separadores e grelha */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {/* Barra de pesquisa + separadores */}
        <div className="flex flex-col gap-5 mb-8">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            {/* Pesquisa */}
            <div className="relative w-full lg:max-w-md">
              <Search
                size={18}
                color="#798B99"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar por título, autor ou nicho..."
                aria-label="Pesquisar e-books"
                className="w-full pl-10 pr-4 py-2.5 bg-white rounded-xl border border-[#798B99] text-[#152635] text-sm placeholder:text-[#526575] focus:outline-none focus:border-[#006C98] focus:ring-2 focus:ring-[#25A7E0]/20"
              />
            </div>

            {/* Separadores */}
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
                    className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selected
                        ? 'bg-[#EAF7FD] text-[#006C98] font-semibold'
                        : 'bg-white text-[#526575] border border-[#D6E1E9] hover:text-[#152635]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sub-filtros por nicho quando separador Nicho está activo */}
          {activeTab === 'niche' && (
            <div className="flex items-center gap-2 flex-wrap">
              {niches.map((niche) => {
                const active = selectedNiche === niche;
                return (
                  <button
                    key={niche}
                    type="button"
                    onClick={() => setSelectedNiche(niche)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#006C98] text-white'
                        : 'bg-white text-[#526575] border border-[#D6E1E9] hover:text-[#152635]'
                    }`}
                  >
                    {niche}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Estado de carregamento / vazio / grelha */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white rounded-xl border border-[#D6E1E9] overflow-hidden animate-pulse"
              >
                <div className="w-full aspect-[2/3] bg-[#EAF7FD]" />
                <div className="p-5 space-y-3">
                  <div className="h-3.5 bg-[#D6E1E9] rounded w-1/3" />
                  <div className="h-5 bg-[#D6E1E9] rounded w-5/6" />
                  <div className="h-4 bg-[#D6E1E9] rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredEbooks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#D6E1E9] p-10 text-center">
            <h2 className="text-lg font-bold text-[#152635]">
              {ebooks.length === 0
                ? 'Ainda não há e-books publicados'
                : 'Nenhum e-book encontrado'}
            </h2>
            <p className="mt-1.5 text-sm text-[#526575]">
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
                  className="px-4 py-2 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
              {ebooks.length === 0 && (
                <Link
                  to="/admin"
                  className="px-4 py-2 rounded-lg border border-[#D6E1E9] text-[#006C98] hover:bg-[#EAF7FD] text-sm font-semibold"
                >
                  Gerir catálogo (Admin)
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredEbooks.map((book) => (
              <Link
                key={book.id}
                to={`/ebook/${book.id}`}
                className="group bg-white rounded-xl border border-[#D6E1E9] shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 overflow-hidden flex flex-col"
              >
                <EbookCover src={book.coverUrl} title={book.title} />

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-[#526575]">
                      <span>{book.niche}</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{book.fileType}</span>
                    </div>

                    <h2 className="mt-1.5 text-base font-bold text-[#152635] leading-snug group-hover:text-[#006C98] transition-colors line-clamp-2">
                      {book.title}
                    </h2>

                    <p className="mt-1 text-sm text-[#526575]">{book.author}</p>
                  </div>

                  <div className="pt-3 border-t border-[#D6E1E9]/70 flex items-center justify-between gap-3">
                    <StarRating
                      rating={book.ratingAvg}
                      count={book.ratingCount}
                      showEmptyLabel
                    />
                    <span className="text-base font-bold text-[#152635] tabular-nums whitespace-nowrap shrink-0">
                      {formatMZN(book.price)}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
