import React, { useEffect, useRef, useState } from 'react';
import ePub, { Book, NavItem, Rendition } from 'epubjs';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { getBlob, ref as storageRef } from 'firebase/storage';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { buildClientFallbackEpubBuffer } from '../lib/clientBookFallback';
import {
  downloadEbookBinaryFromFirestore,
  STARTER_SAMPLE_IDS,
} from '../lib/ebookStorage';
import { storage } from '../lib/firebase';
import {
  addBookmark,
  deleteBookmark,
  fetchReadingProgress,
  saveReadingProgress,
  subscribeEbookBookmarks,
} from '../lib/library';
import {
  getBookBinaryFromCache,
  saveBookBinaryToCache,
} from '../lib/localCache';
import { Bookmark } from '../types';

type ReaderTheme = 'light' | 'sepia' | 'dark';
type ReaderFont = 'serif' | 'sans';

const THEME_STYLES: Record<
  ReaderTheme,
  { label: string; bg: string; text: string; barBg: string; border: string }
> = {
  light: {
    label: 'Claro',
    bg: '#FFFFFF',
    text: '#152635',
    barBg: '#FFFFFF',
    border: '#D6E1E9',
  },
  sepia: {
    label: 'Sépia',
    bg: '#F5EBD8',
    text: '#33291F',
    barBg: '#EFE2CB',
    border: '#D7C4A5',
  },
  dark: {
    label: 'Escuro',
    bg: '#111A22',
    text: '#E7EDF2',
    barBg: '#16212C',
    border: '#273847',
  },
};

interface FallbackEbookInfo {
  id: string;
  title: string;
  author: string;
  description: string;
  niche: string;
  filePath: string;
}

interface EpubReaderProps {
  ebookId: string;
  title: string;
  watermarkLabel: string;
  preferFallback?: boolean;
  fallbackEbook?: FallbackEbookInfo;
  isAdmin?: boolean;
  isAdminPreview?: boolean;
  onAccessRevoked: (reason: string) => void;
  onTechnicalError?: (reason: string) => void;
}

export function EpubReader({
  ebookId,
  title,
  watermarkLabel,
  preferFallback = false,
  fallbackEbook,
  isAdmin = false,
  isAdminPreview = false,
  onAccessRevoked,
  onTechnicalError,
}: EpubReaderProps) {
  const { firebaseUser } = useAuth();
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [adminBannerVisible, setAdminBannerVisible] = useState(true);
  const [securityInfoOpen, setSecurityInfoOpen] = useState(false);
  const [drawer, setDrawer] = useState<'none' | 'toc' | 'bookmarks' | 'prefs'>('none');
  const [toc, setToc] = useState<NavItem[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [newBookmarkLabel, setNewBookmarkLabel] = useState('');
  const [currentCfi, setCurrentCfi] = useState<string>('');
  const [percent, setPercent] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  // Preferências EPUB
  const [theme, setTheme] = useState<ReaderTheme>('light');
  const [fontFamily, setFontFamily] = useState<ReaderFont>('serif');
  const [fontSize, setFontSize] = useState<number>(18);
  const [lineHeight, setLineHeight] = useState<number>(1.6);
  const [paddingX, setPaddingX] = useState<number>(28);

  // Inicializar epub.js dando prioridade à cache local em IndexedDB
  useEffect(() => {
    let active = true;
    let book: Book | null = null;
    let rendition: Rendition | null = null;

    async function init() {
      if (!firebaseUser || !viewerRef.current) return;
      setLoading(true);

      const loadLocalFallbackBuffer = async (): Promise<ArrayBuffer> => {
        const cached = await getBookBinaryFromCache({
          ebookId,
          filePath: fallbackEbook?.filePath,
        });
        if (cached) {
          return cached.buffer;
        }
        try {
          const fromCloud = await downloadEbookBinaryFromFirestore(ebookId);
          if (fromCloud) {
            const ab = fromCloud.bytes.buffer.slice(
              fromCloud.bytes.byteOffset,
              fromCloud.bytes.byteOffset + fromCloud.bytes.byteLength
            ) as ArrayBuffer;
            void saveBookBinaryToCache(
              { ebookId, filePath: fromCloud.filePath || fallbackEbook?.filePath },
              ab,
              'application/epub+zip'
            );
            return ab;
          }
        } catch {
          // Segue para verificações seguintes
        }
        if (isAdmin && fallbackEbook?.filePath) {
          try {
            const blob = await getBlob(storageRef(storage, fallbackEbook.filePath));
            const ab = await blob.arrayBuffer();
            void saveBookBinaryToCache(
              { ebookId, filePath: fallbackEbook.filePath },
              ab,
              'application/epub+zip'
            );
            return ab;
          } catch {
            // Storage indisponível
          }
        }
        if (STARTER_SAMPLE_IDS.has(ebookId) && fallbackEbook) {
          return buildClientFallbackEpubBuffer(fallbackEbook);
        }
        throw new Error(
          'O ficheiro EPUB original deste e-book ainda não foi enviado para a nuvem pelo administrador.'
        );
      };

      const authenticatedRequest = async (
        url: string,
        type?: string
      ): Promise<unknown> => {
        const token = await firebaseUser.getIdToken();
        let res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });

        if (res.status === 401 || res.status === 403) {
          const refreshed = await firebaseUser.getIdToken(true);
          res = await fetch(url, {
            headers: { Authorization: `Bearer ${refreshed}` },
            cache: 'no-store',
          });
        }

        if (res.status === 401 || res.status === 403) {
          if (fallbackEbook) {
            throw new Error('FALLBACK_NEEDED');
          }
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          onAccessRevoked(body.error || 'O teu acesso foi revogado.');
          throw new Error('Acesso revogado');
        }
        if (!res.ok) {
          if (fallbackEbook) {
            throw new Error('FALLBACK_NEEDED');
          }
          throw new Error(`Erro ao obter secção (${res.status})`);
        }

        if (type === 'blob') return res.blob();
        if (type === 'binary') return res.arrayBuffer();
        if (type === 'json') return res.json();

        const text = await res.text();
        if (type === 'xml') {
          return new DOMParser().parseFromString(text, 'application/xml');
        }
        if (type === 'xhtml') {
          return new DOMParser().parseFromString(text, 'application/xhtml+xml');
        }
        if (type === 'html') {
          return new DOMParser().parseFromString(text, 'text/html');
        }
        return text;
      };

      const attachAndDisplay = async (targetBook: Book) => {
        if (!viewerRef.current) return;
        book = targetBook;
        bookRef.current = targetBook;

        rendition = targetBook.renderTo(viewerRef.current, {
          width: '100%',
          height: '100%',
          flow: 'scrolled-doc',
          allowScriptedContent: false,
        });
        renditionRef.current = rendition;

        const saved = await fetchReadingProgress(firebaseUser.uid, ebookId);
        if (!active) return;

        await targetBook.ready;
        const nav = await targetBook.loaded.navigation;
        if (active && nav?.toc) {
          setToc(nav.toc);
        }

        await targetBook.locations.generate(800);

        if (saved?.position) {
          await rendition.display(saved.position);
          setCurrentCfi(saved.position);
          setPercent(saved.percent ?? 0);
        } else {
          await rendition.display();
        }

        rendition.on('relocated', (location: { start: { cfi: string } }) => {
          if (!active || !targetBook) return;
          const cfi = location?.start?.cfi;
          if (!cfi) return;
          setCurrentCfi(cfi);
          const pctRaw = targetBook.locations.percentageFromCfi(cfi);
          const pct = Math.max(
            0,
            Math.min(100, Math.round((Number.isFinite(pctRaw) ? pctRaw : 0) * 100))
          );
          setPercent(pct);

          void saveReadingProgress({
            userId: firebaseUser.uid,
            ebookId,
            position: cfi,
            percent: pct,
          });
        });

        rendition.on('click', () => {
          setControlsVisible((v) => !v);
        });

        rendition.on('keydown', (e: KeyboardEvent) => {
          const key = e.key.toLowerCase();
          const ctrlOrMeta = e.ctrlKey || e.metaKey;
          if (
            e.key === 'F12' ||
            e.key === 'PrintScreen' ||
            (ctrlOrMeta && ['s', 'p', 'c', 'x', 'u'].includes(key)) ||
            (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c', 's'].includes(key))
          ) {
            e.preventDefault();
            return;
          }
          if (e.key === 'ArrowRight') void rendition?.next();
          if (e.key === 'ArrowLeft') void rendition?.prev();
        });

        rendition.hooks.content.register((contents: { document?: Document }) => {
          const doc = contents?.document;
          if (!doc) return;
          const stop = (ev: Event) => ev.preventDefault();
          doc.addEventListener('contextmenu', stop);
          doc.addEventListener('copy', stop);
          doc.addEventListener('cut', stop);
          doc.addEventListener('selectstart', stop);
          doc.addEventListener('dragstart', stop);
          doc.addEventListener('keydown', (ev: KeyboardEvent) => {
            const key = ev.key.toLowerCase();
            const ctrlOrMeta = ev.ctrlKey || ev.metaKey;
            if (
              ev.key === 'F12' ||
              ev.key === 'PrintScreen' ||
              (ctrlOrMeta && ['s', 'p', 'c', 'x', 'u'].includes(key)) ||
              (ctrlOrMeta && ev.shiftKey && ['i', 'j', 'c', 's'].includes(key))
            ) {
              ev.preventDefault();
              ev.stopPropagation();
            }
          });
        });
      };

      try {
        const cached = await getBookBinaryFromCache({
          ebookId,
          filePath: fallbackEbook?.filePath,
        });

        if (cached) {
          await attachAndDisplay(ePub(cached.buffer));
        } else {
          const fromCloud = await downloadEbookBinaryFromFirestore(ebookId).catch(
            () => null
          );
          if (fromCloud) {
            const ab = fromCloud.bytes.buffer.slice(
              fromCloud.bytes.byteOffset,
              fromCloud.bytes.byteOffset + fromCloud.bytes.byteLength
            ) as ArrayBuffer;
            void saveBookBinaryToCache(
              { ebookId, filePath: fromCloud.filePath || fallbackEbook?.filePath },
              ab,
              'application/epub+zip'
            );
            await attachAndDisplay(ePub(ab));
          } else if (preferFallback) {
            const ab = await loadLocalFallbackBuffer();
            await attachAndDisplay(ePub(ab));
          } else {
            const token = await firebaseUser.getIdToken();
            let fileRes = await fetch(
              `/api/reader/book-file?ebookId=${encodeURIComponent(ebookId)}`,
              {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
              }
            ).catch(() => null);

            if (fileRes && (fileRes.status === 401 || fileRes.status === 403)) {
              const refreshed = await firebaseUser.getIdToken(true);
              fileRes = await fetch(
                `/api/reader/book-file?ebookId=${encodeURIComponent(ebookId)}`,
                {
                  headers: { Authorization: `Bearer ${refreshed}` },
                  cache: 'no-store',
                }
              ).catch(() => null);
            }

            if (fileRes?.ok) {
              const ab = await fileRes.arrayBuffer();
              void saveBookBinaryToCache(
                { ebookId, filePath: fallbackEbook?.filePath },
                ab,
                'application/epub+zip'
              );
              await attachAndDisplay(ePub(ab));
            } else {
              try {
                const serverBook = ePub(
                  `/api/reader/epub-root/${encodeURIComponent(ebookId)}/`,
                  {
                    requestMethod: authenticatedRequest as never,
                  }
                );
                await attachAndDisplay(serverBook);
              } catch (innerErr) {
                if (active) {
                  try {
                    rendition?.destroy();
                    book?.destroy();
                  } catch {
                    // Limpeza segura
                  }
                  const ab = await loadLocalFallbackBuffer();
                  await attachAndDisplay(ePub(ab));
                } else {
                  throw innerErr;
                }
              }
            }
          }
        }

        if (active) setLoading(false);
      } catch (err) {
        if (active) {
          setLoading(false);
          console.error('Erro no leitor EPUB:', err);
          if (onTechnicalError) {
            onTechnicalError(
              err instanceof Error
                ? err.message
                : 'Não foi possível carregar o ficheiro EPUB deste e-book.'
            );
          }
        }
      }
    }

    void init();

    return () => {
      active = false;
      try {
        rendition?.destroy();
        book?.destroy();
      } catch {
        // Limpeza segura
      }
    };
  }, [
    ebookId,
    fallbackEbook,
    firebaseUser,
    isAdmin,
    onAccessRevoked,
    onTechnicalError,
    preferFallback,
  ]);

  // Aplicar tema, fonte, tamanho, entrelinha e margens dinamicamente mantendo CFI
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition) return;

    const palette = THEME_STYLES[theme];
    const fontCss =
      fontFamily === 'serif'
        ? "'Source Serif 4', Georgia, serif"
        : "'Inter', -apple-system, BlinkMacSystemFont, sans-serif";

    rendition.themes.default({
      'html, body': {
        background: `${palette.bg} !important`,
        color: `${palette.text} !important`,
        'font-family': `${fontCss} !important`,
        'font-size': `${fontSize}px !important`,
        'line-height': `${lineHeight} !important`,
        padding: `20px ${paddingX}px !important`,
        'user-select': 'none !important',
        '-webkit-user-select': 'none !important',
        'max-width': '740px',
        margin: '0 auto !important',
      },
      'h1, h2, h3': {
        color: `${palette.text} !important`,
        'line-height': '1.3 !important',
      },
      p: {
        'margin-bottom': '1em !important',
      },
    });
  }, [theme, fontFamily, fontSize, lineHeight, paddingX, loading]);

  // Subscrever marcadores
  useEffect(() => {
    if (!firebaseUser) return;
    return subscribeEbookBookmarks(firebaseUser.uid, ebookId, setBookmarks);
  }, [firebaseUser, ebookId]);

  // Atalhos de teclado e bloqueio guardar/imprimir/copiar/inspeccionar
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const isBlockedShortcut =
        e.key === 'F12' ||
        e.key === 'PrintScreen' ||
        (ctrlOrMeta && ['s', 'p', 'c', 'x', 'u'].includes(key)) ||
        (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c', 's'].includes(key));

      if (isBlockedShortcut) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'ArrowRight') {
        void renditionRef.current?.next();
      } else if (e.key === 'ArrowLeft') {
        void renditionRef.current?.prev();
      }
    }
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  async function handleAddBookmark(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser || !currentCfi) return;
    await addBookmark({
      userId: firebaseUser.uid,
      ebookId,
      position: currentCfi,
      label: newBookmarkLabel.trim() || `Posição ${percent}%`,
    });
    setNewBookmarkLabel('');
  }

  const palette = THEME_STYLES[theme];

  return (
    <div
      style={{ backgroundColor: palette.bg, color: palette.text }}
      className="pagefy-protected-reader h-screen flex flex-col select-none overflow-hidden"
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      {/* Barra superior */}
      {controlsVisible && (
        <header
          style={{ backgroundColor: palette.barBg, borderColor: palette.border }}
          className="z-30 border-b px-4 py-3 flex items-center justify-between gap-3 shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/biblioteca"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#006C98] shrink-0"
            >
              <ArrowLeft size={16} />
              Biblioteca
            </Link>
            <span className="opacity-30">|</span>
            <h1 className="text-sm font-bold truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isAdminPreview && (
              <button
                type="button"
                onClick={() => setAdminBannerVisible((v) => !v)}
                title="Modo de Visualização do Administrador — acesso com privilégios especiais"
                aria-label="Modo de Visualização do Administrador"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                  theme === 'dark'
                    ? 'border-[#25A7E0]/40 bg-[#006C98]/25 text-[#7DD3FC] hover:bg-[#006C98]/40'
                    : 'border-[#25A7E0]/45 bg-[#EAF7FD] text-[#006C98] hover:bg-[#DCF1FB]'
                }`}
              >
                <ShieldCheck size={14} className="shrink-0" />
                <span className="hidden md:inline">Modo Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSecurityInfoOpen((v) => !v)}
              className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg border border-[#B8DEC6] bg-[#EBF7F0] text-[#217346] text-xs font-semibold cursor-pointer"
            >
              Privacidade e Segurança
            </button>
            <button
              type="button"
              onClick={() => setDrawer((d) => (d === 'toc' ? 'none' : 'toc'))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
              style={{ borderColor: palette.border }}
            >
              <List size={14} />
              Índice
            </button>
            <button
              type="button"
              onClick={() => setDrawer((d) => (d === 'bookmarks' ? 'none' : 'bookmarks'))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
              style={{ borderColor: palette.border }}
            >
              <BookmarkIcon size={14} />
              Marcadores ({bookmarks.length})
            </button>
            <button
              type="button"
              onClick={() => setDrawer((d) => (d === 'prefs' ? 'none' : 'prefs'))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
              style={{ borderColor: palette.border }}
            >
              <Settings size={14} />
              Aparência
            </button>
          </div>
        </header>
      )}

      {isAdminPreview && adminBannerVisible && (
        <div
          role="status"
          className={`border-b px-4 py-2 text-xs shrink-0 ${
            theme === 'dark'
              ? 'bg-[#122636] border-[#25A7E0]/30 text-[#DCEAF4]'
              : 'bg-[#F3FAFE] border-[#25A7E0]/30 text-[#1E3A50]'
          }`}
        >
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
                  theme === 'dark'
                    ? 'bg-[#006C98]/30 border-[#25A7E0]/40 text-[#7DD3FC]'
                    : 'bg-[#EAF7FD] border-[#25A7E0]/35 text-[#006C98]'
                }`}
              >
                <ShieldCheck size={14} />
              </span>
              <p className="truncate sm:whitespace-normal leading-snug">
                <strong
                  className={
                    theme === 'dark' ? 'font-semibold text-[#7DD3FC]' : 'font-semibold text-[#006C98]'
                  }
                >
                  Modo de Visualização do Administrador
                </strong>
                <span className={theme === 'dark' ? 'text-[#9FB8CC]' : 'text-[#526575]'}>
                  {' '}· A ver com privilégios especiais (pré-visualização sem compra; outros utilizadores não têm acesso).
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                to="/admin?sec=ebooks-list"
                className={`font-semibold hover:underline ${
                  theme === 'dark' ? 'text-[#7DD3FC]' : 'text-[#006C98]'
                }`}
              >
                Painel admin
              </Link>
              <button
                type="button"
                onClick={() => setAdminBannerVisible(false)}
                aria-label="Ocultar aviso de visualização do administrador"
                className={`p-1 rounded-md cursor-pointer ${
                  theme === 'dark'
                    ? 'text-[#9FB8CC] hover:bg-[#006C98]/30 hover:text-white'
                    : 'text-[#526575] hover:bg-[#EAF7FD] hover:text-[#006C98]'
                }`}
              >
                <X size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {securityInfoOpen && (
        <div className="bg-[#EAF7FD] border-b border-[#25A7E0]/40 px-4 py-3 text-xs text-[#152635] shrink-0">
          <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Modo de leitura protegida:</strong> Este e-book é pessoal e intransmissível, apresenta marca de água do teu email ({watermarkLabel}), bloqueia cópia/impressão/atalhos de captura de ecrã e oculta o conteúdo se mudares de janela.
            </span>
            <button
              type="button"
              onClick={() => setSecurityInfoOpen(false)}
              className="font-semibold text-[#006C98] underline cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* Área do livro EPUB + gaveta lateral */}
      <div className="flex-1 flex relative overflow-hidden">
        {isAdminPreview && (!controlsVisible || !adminBannerVisible) && (
          <button
            type="button"
            onClick={() => {
              setControlsVisible(true);
              setAdminBannerVisible(true);
            }}
            title="Modo de Visualização do Administrador — clica para ver detalhes"
            className={`absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg backdrop-blur border text-[11px] font-semibold shadow-xs transition-colors cursor-pointer ${
              theme === 'dark'
                ? 'bg-[#122636]/90 border-[#25A7E0]/40 text-[#7DD3FC] hover:bg-[#006C98]/40'
                : 'bg-white/90 border-[#25A7E0]/40 text-[#006C98] hover:bg-[#EAF7FD]'
            }`}
          >
            <ShieldCheck size={13} />
            <span>Modo Admin</span>
          </button>
        )}

        <div className="flex-1 relative overflow-hidden">
          <div ref={viewerRef} className="w-full h-full overflow-y-auto" />

          {/* Marca de água repetida com o email do cliente */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid grid-cols-2 sm:grid-cols-3 gap-y-20 gap-x-8 p-8 place-items-center overflow-hidden opacity-[0.1]"
          >
            {Array.from({ length: 9 }).map((_, i) => (
              <span
                key={i}
                className="-rotate-24 text-xs sm:text-sm font-bold whitespace-nowrap select-none"
              >
                {watermarkLabel} · Pagefy
              </span>
            ))}
          </div>

          {loading && (
            <div className="absolute inset-0 flex items-center justify-center text-sm font-medium opacity-75">
              A carregar capítulo...
            </div>
          )}
        </div>

        {/* Painel lateral (Índice, Marcadores, Preferências) */}
        {drawer !== 'none' && (
          <aside
            style={{ backgroundColor: palette.barBg, borderColor: palette.border }}
            className="w-80 max-w-full border-l p-4 flex flex-col gap-4 overflow-y-auto z-20"
          >
            {drawer === 'toc' && (
              <>
                <h2 className="text-sm font-bold">Índice de capítulos</h2>
                {toc.length === 0 ? (
                  <p className="text-xs opacity-70">Sem índice disponível.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {toc.map((item) => (
                      <li key={item.id || item.href}>
                        <button
                          type="button"
                          onClick={() => {
                            void renditionRef.current?.display(item.href);
                            setDrawer('none');
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-[#EAF7FD] hover:text-[#006C98] transition-colors cursor-pointer"
                        >
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {drawer === 'bookmarks' && (
              <>
                <h2 className="text-sm font-bold">Marcadores</h2>
                <form onSubmit={handleAddBookmark} className="flex gap-2">
                  <input
                    type="text"
                    value={newBookmarkLabel}
                    onChange={(e) => setNewBookmarkLabel(e.target.value)}
                    placeholder={`Passagem (${percent}%)`}
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-[#798B99] bg-white text-[#152635] text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#006C98] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus size={14} />
                    Guardar
                  </button>
                </form>

                {bookmarks.length === 0 ? (
                  <p className="text-xs opacity-70">
                    Os marcadores acompanham a tua conta e permanecem na mesma passagem mesmo ao mudar o tamanho da letra.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {bookmarks.map((bm) => (
                      <li
                        key={bm.id}
                        style={{ borderColor: palette.border }}
                        className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            void renditionRef.current?.display(bm.position);
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <p className="text-xs font-semibold text-[#006C98] truncate">
                            {bm.label}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteBookmark(bm.id)}
                          aria-label="Remover marcador"
                          className="p-1.5 opacity-70 hover:text-[#B42318] cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {drawer === 'prefs' && (
              <div className="space-y-5">
                <h2 className="text-sm font-bold">Preferências de leitura</h2>

                <div>
                  <p className="text-xs font-semibold mb-2">Tema</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['light', 'sepia', 'dark'] as ReaderTheme[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTheme(t)}
                        style={{
                          backgroundColor: THEME_STYLES[t].bg,
                          color: THEME_STYLES[t].text,
                        }}
                        className={`py-2 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                          theme === t
                            ? 'ring-2 ring-[#25A7E0] border-[#006C98]'
                            : 'border-[#D6E1E9]'
                        }`}
                      >
                        {THEME_STYLES[t].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold mb-2">Tipo de letra</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFontFamily('serif')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold font-reader-serif cursor-pointer ${
                        fontFamily === 'serif'
                          ? 'bg-[#EAF7FD] border-[#006C98] text-[#006C98]'
                          : 'border-[#D6E1E9]'
                      }`}
                    >
                      Source Serif 4
                    </button>
                    <button
                      type="button"
                      onClick={() => setFontFamily('sans')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                        fontFamily === 'sans'
                          ? 'bg-[#EAF7FD] border-[#006C98] text-[#006C98]'
                          : 'border-[#D6E1E9]'
                      }`}
                    >
                      Inter
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1.5">
                    <span>Tamanho da letra</span>
                    <span className="tabular-nums">{fontSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={26}
                    step={1}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-full accent-[#006C98]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1.5">
                    <span>Espaçamento</span>
                    <span className="tabular-nums">{lineHeight.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={1.4}
                    max={2.0}
                    step={0.1}
                    value={lineHeight}
                    onChange={(e) => setLineHeight(Number(e.target.value))}
                    className="w-full accent-[#006C98]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1.5">
                    <span>Margens</span>
                    <span className="tabular-nums">{paddingX} px</span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={64}
                    step={4}
                    value={paddingX}
                    onChange={(e) => setPaddingX(Number(e.target.value))}
                    className="w-full accent-[#006C98]"
                  />
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Barra inferior */}
      {controlsVisible && (
        <footer
          style={{ backgroundColor: palette.barBg, borderColor: palette.border }}
          className="z-30 border-t px-4 py-3 shrink-0"
        >
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => void renditionRef.current?.prev()}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
              style={{ borderColor: palette.border }}
            >
              <ChevronLeft size={16} />
              Anterior
            </button>

            <div className="flex-1 flex flex-col items-center gap-1.5">
              <span className="text-xs font-semibold tabular-nums">
                {percent}% concluído
              </span>
              <div className="w-full max-w-xs h-1.5 rounded-full bg-[#D6E1E9]/60 overflow-hidden">
                <div
                  className="h-full bg-[#25A7E0] transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => void renditionRef.current?.next()}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
              style={{ borderColor: palette.border }}
            >
              Seguinte
              <ChevronRight size={16} />
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] opacity-75">
            Conteúdo protegido, com marca de água do teu email. A partilha é proibida.
          </p>
        </footer>
      )}
    </div>
  );
}
