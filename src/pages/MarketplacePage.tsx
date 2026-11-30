import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  CheckCircle2,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import { EbookCover } from '../components/EbookCover';
import { LandingPage } from '../components/LandingPage';
import { StarRating } from '../components/StarRating';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { usePublishedEbooks } from '../hooks/useEbooks';
import { getGreetingPeriod } from '../lib/i18n';
import {
  subscribeUserActiveEntitlements,
  subscribeUserReadingProgress,
} from '../lib/library';
import { resolveCoverPreset } from '../lib/profileMedia';
import {
  prefetchEbookDetail,
  prefetchLibrary,
  prefetchReader,
  prefetchRoute,
} from '../lib/routePrefetch';
import { Ebook, formatMZN, ReadingProgress } from '../types';

type SortTab = 'niche' | 'bestsellers' | 'recent' | 'top_rated';
const ALL_NICHES_KEY = '__ALL__';

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildNormalizedIndex(original: string): {
  norm: string;
  toOrigStart: number[];
  toOrigEnd: number[];
} {
  let norm = '';
  const toOrigStart: number[] = [];
  const toOrigEnd: number[] = [];

  for (let i = 0; i < original.length; ) {
    const codePoint = original.codePointAt(i)!;
    const charLen = codePoint > 0xffff ? 2 : 1;
    const rawChar = original.slice(i, i + charLen);
    const stripped = rawChar
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    for (let j = 0; j < stripped.length; j += 1) {
      norm += stripped[j];
      toOrigStart.push(i);
      toOrigEnd.push(i + charLen);
    }
    i += charLen;
  }

  return { norm, toOrigStart, toOrigEnd };
}

function HighlightMatch({ text, tokens }: { text: string; tokens: string[] }) {
  if (tokens.length === 0 || !text) {
    return <>{text}</>;
  }

  const { norm, toOrigStart, toOrigEnd } = buildNormalizedIndex(text);
  const ranges: Array<[number, number]> = [];

  for (const token of tokens) {
    if (!token) continue;
    let from = 0;
    while (from < norm.length) {
      const idx = norm.indexOf(token, from);
      if (idx === -1) break;
      const start = toOrigStart[idx];
      const end = toOrigEnd[idx + token.length - 1];
      if (start !== undefined && end !== undefined) {
        ranges.push([start, end]);
      }
      from = idx + token.length;
    }
  }

  if (ranges.length === 0) {
    return <>{text}</>;
  }

  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const r of ranges) {
    const prev = merged[merged.length - 1];
    if (prev && r[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], r[1]);
    } else {
      merged.push([...r]);
    }
  }

  const parts: Array<{ value: string; hit: boolean }> = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      parts.push({ value: text.slice(cursor, start), hit: false });
    }
    parts.push({ value: text.slice(start, end), hit: true });
    cursor = end;
  }
  if (cursor < text.length) {
    parts.push({ value: text.slice(cursor), hit: false });
  }

  return (
    <>
      {parts.map((part, idx) =>
        part.hit ? (
          <mark
            key={idx}
            className="bg-[#EAF7FD] dark:bg-[#006C98]/40 text-[#006C98] dark:text-[#66C7F0] rounded-[3px] px-0.5 font-semibold"
          >
            {part.value}
          </mark>
        ) : (
          <span key={idx}>{part.value}</span>
        )
      )}
    </>
  );
}

interface IndexedEbook {
  book: Ebook;
  titleNorm: string;
  authorNorm: string;
  createdAtMs: number;
}

export function MarketplacePage() {
  const {
    firebaseUser,
    profile,
    isAdmin,
    loading: authLoading,
    hasSessionHint,
  } = useAuth();
  const { t, locale } = useLanguage();
  const { ebooks, loading } = usePublishedEbooks();
  const [ownedIds, setOwnedIds] = useState<Set<string>>(new Set());
  const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const deferredQuery = useDeferredValue(searchQuery);
  const [activeTab, setActiveTab] = useState<SortTab>('niche');
  const [selectedNiche, setSelectedNiche] = useState<string>(ALL_NICHES_KEY);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!firebaseUser) {
      setOwnedIds(new Set());
      setProgressMap({});
      return;
    }
    const unsubEnt = subscribeUserActiveEntitlements(firebaseUser.uid, (list) => {
      setOwnedIds(new Set(list.map((e) => e.ebookId)));
    });
    const unsubProg = subscribeUserReadingProgress(firebaseUser.uid, setProgressMap);
    return () => {
      unsubEnt();
      unsubProg();
    };
  }, [firebaseUser]);

  // Atalho "/" no teclado para focar instantaneamente a pesquisa
  useEffect(() => {
    if (!firebaseUser) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [firebaseUser]);

  const niches = useMemo(() => {
    const unique = Array.from(new Set(ebooks.map((b) => b.niche))).sort((a, b) =>
      a.localeCompare(b, locale)
    );
    return [ALL_NICHES_KEY, ...unique];
  }, [ebooks, locale]);

  const indexedEbooks = useMemo<IndexedEbook[]>(
    () =>
      ebooks.map((book) => ({
        book,
        titleNorm: normalizeSearchText(book.title),
        authorNorm: normalizeSearchText(book.author),
        createdAtMs: new Date(book.createdAt).getTime() || 0,
      })),
    [ebooks]
  );

  const searchTokens = useMemo(() => {
    const norm = normalizeSearchText(deferredQuery).trim();
    if (!norm) return [];
    return Array.from(new Set(norm.split(/\s+/).filter(Boolean)));
  }, [deferredQuery]);

  const hasSearchQuery = searchTokens.length > 0;

  const filteredEbooks = useMemo(() => {
    const fullNorm = normalizeSearchText(deferredQuery).trim();

    const matched: Array<{ item: IndexedEbook; score: number }> = [];

    for (const item of indexedEbooks) {
      if (
        !hasSearchQuery &&
        activeTab === 'niche' &&
        selectedNiche !== ALL_NICHES_KEY &&
        item.book.niche !== selectedNiche
      ) {
        continue;
      }

      if (!hasSearchQuery) {
        matched.push({ item, score: 0 });
        continue;
      }

      const matchesAllTokens = searchTokens.every(
        (token) =>
          item.titleNorm.includes(token) || item.authorNorm.includes(token)
      );

      if (!matchesAllTokens) continue;

      let score = 0;
      if (item.titleNorm.startsWith(fullNorm)) score += 100;
      else if (item.titleNorm.includes(fullNorm)) score += 60;
      else if (item.authorNorm.startsWith(fullNorm)) score += 45;
      else if (item.authorNorm.includes(fullNorm)) score += 30;
      else {
        for (const token of searchTokens) {
          if (item.titleNorm.includes(token)) score += 10;
          else if (item.authorNorm.includes(token)) score += 5;
        }
      }

      matched.push({ item, score });
    }

    matched.sort((a, b) => {
      if (hasSearchQuery && b.score !== a.score) {
        return b.score - a.score;
      }
      if (activeTab === 'bestsellers') {
        return b.item.book.salesCount - a.item.book.salesCount;
      }
      if (activeTab === 'recent') {
        return b.item.createdAtMs - a.item.createdAtMs;
      }
      if (activeTab === 'top_rated') {
        if (b.item.book.ratingAvg !== a.item.book.ratingAvg) {
          return b.item.book.ratingAvg - a.item.book.ratingAvg;
        }
        return b.item.book.ratingCount - a.item.book.ratingCount;
      }
      return b.item.createdAtMs - a.item.createdAtMs;
    });

    return matched.map((m) => m.item.book);
  }, [
    indexedEbooks,
    deferredQuery,
    hasSearchQuery,
    searchTokens,
    activeTab,
    selectedNiche,
  ]);

  const lastReadEntry = useMemo(() => {
    if (ownedIds.size === 0 || ebooks.length === 0) return null;
    const ebookById = new Map(ebooks.map((b) => [b.id, b]));
    let best: { ebook: Ebook; percent: number; updatedAtMs: number } | null = null;

    for (const prog of Object.values(progressMap)) {
      if (!ownedIds.has(prog.ebookId)) continue;
      const book = ebookById.get(prog.ebookId);
      if (!book) continue;
      const updatedAtMs = new Date(prog.updatedAt).getTime() || 0;
      if (!best || updatedAtMs > best.updatedAtMs) {
        best = { ebook: book, percent: prog.percent, updatedAtMs };
      }
    }

    if (best) return best;

    const firstOwned = ebooks.find((b) => ownedIds.has(b.id));
    return firstOwned ? { ebook: firstOwned, percent: 0, updatedAtMs: 0 } : null;
  }, [ownedIds, ebooks, progressMap]);

  const tabs: { id: SortTab; label: string }[] = [
    { id: 'niche', label: t('tabNiche') },
    { id: 'bestsellers', label: t('tabBestsellers') },
    { id: 'recent', label: t('tabRecent') },
    { id: 'top_rated', label: t('tabTopRated') },
  ];

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    (activeTab === 'niche' && selectedNiche !== ALL_NICHES_KEY);

  // Visitante sem sessão anterior vê a LandingPage imediatamente sem esperar pelo Firebase Auth
  if (authLoading && !hasSessionHint) {
    return <LandingPage />;
  }

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="w-full max-w-5xl space-y-5 animate-pulse">
          <div className="h-28 bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444]" />
          <div className="h-20 bg-white dark:bg-[#16222E] rounded-[20px] border border-[#D6E1E9] dark:border-[#243444]" />
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LandingPage />;
  }

  const displayName =
    profile?.name?.trim() ||
    firebaseUser.displayName?.trim() ||
    firebaseUser.email?.split('@')[0] ||
    t('readerDefaultName');
  const firstName = displayName.split(/\s+/)[0] || displayName;
  const period = getGreetingPeriod();
  const greetingText =
    period === 'morning'
      ? t('greetingMorning', { name: firstName })
      : period === 'afternoon'
        ? t('greetingAfternoon', { name: firstName })
        : t('greetingEvening', { name: firstName });

  const avatarSrc = profile?.avatarUrl || firebaseUser.photoURL || undefined;
  const initials = displayName.slice(0, 2).toUpperCase();
  const coverPreset = resolveCoverPreset(profile?.coverPhotoUrl);
  const hasCustomCoverImage = Boolean(profile?.coverPhotoUrl && !coverPreset);
  const needsProfileCompletion = !profile?.fullName || !profile?.birthDate;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Boas-vindas editorial leve e personalizada */}
      <section className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/90 dark:border-[#243444] shadow-xs overflow-hidden">
        {hasCustomCoverImage && (
          <div className="relative h-20 sm:h-24 w-full overflow-hidden border-b border-[#D6E1E9]/70 dark:border-[#243444]">
            <img
              src={profile?.coverPhotoUrl}
              alt=""
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#152635]/35 via-transparent to-transparent" />
          </div>
        )}
        {!hasCustomCoverImage && (
          <div
            className="h-1.5 w-full"
            style={{
              background: coverPreset?.previewStyle || '#006C98',
            }}
            aria-hidden="true"
          />
        )}

        <div className="px-4 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <Link
              to="/perfil"
              onMouseEnter={() => prefetchRoute('/perfil')}
              onPointerDown={() => prefetchRoute('/perfil')}
              aria-label={t('navProfile')}
              className="w-12 h-12 rounded-full overflow-hidden shrink-0 border border-[#D6E1E9] dark:border-[#2C3E50] bg-[#EAF7FD] dark:bg-[#1C2C3B] text-[#006C98] dark:text-[#66C7F0] flex items-center justify-center font-bold text-sm hover:opacity-90 transition-opacity"
            >
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </Link>

            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold text-[#152635] dark:text-[#F1F5F9] leading-tight tracking-tight truncate">
                {greetingText}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#526575] dark:text-[#94A3B8] leading-relaxed">
                {lastReadEntry ? t('welcomeSubtitleWithBook') : t('welcomeSubtitleNew')}
              </p>
              <p className="mt-1.5 text-[11px] font-medium text-[#798B99] dark:text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>{t('paymentMeta')}</span>
                <span aria-hidden="true">·</span>
                <span>{t('protectedMeta')}</span>
                <span aria-hidden="true">·</span>
                <span>{t('guaranteeMeta')}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {lastReadEntry && (
              <Link
                to={`/ler/${lastReadEntry.ebook.id}`}
                onMouseEnter={prefetchReader}
                onPointerDown={prefetchReader}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-xs font-semibold transition-colors max-w-[260px]"
              >
                <BookOpen size={14} className="shrink-0" />
                <span className="truncate">
                  {lastReadEntry.percent > 0
                    ? `${t('continueReading')} (${lastReadEntry.percent}%)`
                    : t('continueReading')}
                </span>
                <ArrowRight size={13} className="shrink-0" />
              </Link>
            )}

            {ownedIds.size > 0 && (
              <Link
                to="/biblioteca"
                onMouseEnter={prefetchLibrary}
                onPointerDown={prefetchLibrary}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-[#F5F8FB] dark:bg-[#0D1720] text-[#152635] dark:text-[#F1F5F9] border border-[#D6E1E9] dark:border-[#243444] hover:border-[#006C98] text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <BookMarked size={14} className="text-[#006C98] dark:text-[#66C7F0]" />
                {t('openLibrary')} ({ownedIds.size})
              </Link>
            )}

            <Link
              to="/perfil"
              onMouseEnter={() => prefetchRoute('/perfil')}
              onPointerDown={() => prefetchRoute('/perfil')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-[#F5F8FB] dark:bg-[#0D1720] text-[#526575] dark:text-[#CBD5E1] border border-[#D6E1E9] dark:border-[#243444] hover:text-[#152635] dark:hover:text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <UserRound size={14} />
              {needsProfileCompletion ? t('completeProfileHint') : t('editProfile')}
            </Link>
          </div>
        </div>
      </section>

      {/* Barra de pesquisa dinâmica e filtros */}
      <section className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/90 dark:border-[#243444] shadow-xs p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="relative w-full lg:max-w-lg">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#006C98] dark:text-[#66C7F0] pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.preventDefault();
                  setSearchQuery('');
                }
              }}
              placeholder={t('searchPlaceholder')}
              aria-label={t('searchAria')}
              className="w-full min-h-[46px] pl-10 pr-12 py-2.5 bg-[#F5F8FB] dark:bg-[#0D1720] rounded-full border border-[#D6E1E9] dark:border-[#243444] text-[#152635] dark:text-[#F1F5F9] text-sm placeholder:text-[#526575] dark:placeholder:text-[#94A3B8] focus:outline-none focus:border-[#006C98] focus:ring-2 focus:ring-[#25A7E0]/20 transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label={t('clearSearch')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-[#526575] dark:text-[#94A3B8] hover:text-[#152635] dark:hover:text-white hover:bg-[#E2ECF3] dark:hover:bg-[#1C2C3B] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center absolute right-3.5 top-1/2 -translate-y-1/2 px-2 py-0.5 text-[11px] font-semibold text-[#798B99] dark:text-[#64748B] bg-white dark:bg-[#16222E] border border-[#D6E1E9] dark:border-[#243444] rounded-md pointer-events-none"
              >
                /
              </kbd>
            )}
          </div>

          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0"
            role="tablist"
            aria-label={t('sortAria')}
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

        {activeTab === 'niche' && niches.length > 2 && (
          <div className="flex items-center gap-2 overflow-x-auto sm:flex-wrap pb-0.5 sm:pb-0">
            {niches.map((niche) => {
              const active = !hasSearchQuery && selectedNiche === niche;
              return (
                <button
                  key={niche}
                  type="button"
                  onClick={() => {
                    setSelectedNiche(niche);
                    if (hasSearchQuery) setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#EAF7FD] dark:bg-[#006C98]/30 text-[#006C98] dark:text-[#66C7F0] border border-[#25A7E0]/40'
                      : 'bg-[#F5F8FB] dark:bg-[#0D1720] text-[#526575] dark:text-[#94A3B8] border border-[#D6E1E9] dark:border-[#243444] hover:text-[#152635] dark:hover:text-white'
                  }`}
                >
                  {niche === ALL_NICHES_KEY ? t('allNiches') : niche}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Cabeçalho de contagem e grelha organizada de e-books */}
      <section className="space-y-3">
        {!loading && ebooks.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <p className="text-xs font-semibold text-[#526575] dark:text-[#94A3B8] tabular-nums">
              {hasSearchQuery ? (
                <>
                  {filteredEbooks.length === 1
                    ? t('resultsOne')
                    : t('resultsMany', { count: filteredEbooks.length })}{' '}
                  {t('resultsFor', { query: searchQuery.trim() })}
                  {activeTab === 'niche' && selectedNiche !== ALL_NICHES_KEY
                    ? ` · ${t('inAllCatalog')}`
                    : ''}
                </>
              ) : (
                <>
                  {filteredEbooks.length === 1
                    ? t('catalogCountOne')
                    : t('catalogCountMany', { count: filteredEbooks.length })}
                  {activeTab === 'niche' && selectedNiche !== ALL_NICHES_KEY
                    ? ` · ${selectedNiche}`
                    : ''}
                </>
              )}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedNiche(ALL_NICHES_KEY);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] hover:underline cursor-pointer"
              >
                <X size={13} />
                {t('clearFilters')}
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
          <div className="bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444] p-8 sm:p-10 text-center">
            <h2 className="text-lg font-bold text-[#152635] dark:text-[#F1F5F9]">
              {ebooks.length === 0 ? t('noPublishedEbooks') : t('noSearchMatches')}
            </h2>
            <p className="mt-1.5 text-sm text-[#526575] dark:text-[#94A3B8]">
              {ebooks.length === 0 ? t('noPublishedHint') : t('noSearchHint')}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              {(searchQuery || selectedNiche !== ALL_NICHES_KEY) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedNiche(ALL_NICHES_KEY);
                    searchInputRef.current?.focus();
                  }}
                  className="px-4 py-2 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {t('clearSearch')}
                </button>
              )}
              {isAdmin && ebooks.length === 0 && (
                <Link
                  to="/admin?sec=ebooks-new"
                  className="px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-[#006C98] dark:text-[#66C7F0] hover:bg-[#EAF7FD] dark:hover:bg-[#1C2C3B] text-sm font-semibold"
                >
                  {t('publishFirstEbook')}
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
            {filteredEbooks.map((book, idx) => {
              const isOwned = ownedIds.has(book.id);
              return (
                <Link
                  key={book.id}
                  to={`/ebook/${book.id}`}
                  state={{ ebook: book }}
                  onMouseEnter={prefetchEbookDetail}
                  onPointerDown={prefetchEbookDetail}
                  onFocus={prefetchEbookDetail}
                  className="group bg-white dark:bg-[#16222E] rounded-2xl border border-[#D6E1E9]/90 dark:border-[#243444] shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 overflow-hidden flex flex-col"
                >
                  <div className="relative">
                    <EbookCover
                      src={book.coverUrl}
                      title={book.title}
                      loading={idx < 6 ? 'eager' : 'lazy'}
                    />
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-[#152635]/80 text-white text-[10px] font-bold uppercase tracking-wide backdrop-blur-xs">
                      {book.fileType}
                    </span>
                    {isOwned && (
                      <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#217346] text-white text-[10px] font-semibold shadow-xs">
                        <CheckCircle2 size={10} />
                        {t('inLibraryBadge')}
                      </span>
                    )}
                  </div>

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#006C98] dark:text-[#66C7F0] truncate">
                        {book.niche}
                      </p>

                      <h2 className="mt-1 text-[13px] font-bold text-[#152635] dark:text-[#F1F5F9] leading-snug group-hover:text-[#006C98] dark:group-hover:text-[#25A7E0] transition-colors line-clamp-2 min-h-[2.35rem]">
                        <HighlightMatch text={book.title} tokens={searchTokens} />
                      </h2>

                      <p className="mt-0.5 text-[11px] text-[#526575] dark:text-[#94A3B8] truncate">
                        <HighlightMatch text={book.author} tokens={searchTokens} />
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
