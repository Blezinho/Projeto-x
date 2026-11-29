import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getBlob, ref as storageRef } from 'firebase/storage';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { buildClientFallbackPdfBytes } from '../lib/clientBookFallback';
import { storage } from '../lib/firebase';
import {
  addBookmark,
  deleteBookmark,
  fetchReadingProgress,
  saveReadingProgress,
  subscribeEbookBookmarks,
} from '../lib/library';
import { Bookmark } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface FallbackEbookInfo {
  id: string;
  title: string;
  author: string;
  description: string;
  niche: string;
  filePath: string;
}

interface PdfReaderProps {
  ebookId: string;
  title: string;
  watermarkLabel: string;
  preferFallback?: boolean;
  fallbackEbook?: FallbackEbookInfo;
  isAdmin?: boolean;
  onAccessRevoked: (reason: string) => void;
  onTechnicalError?: (reason: string) => void;
}

export function PdfReader({
  ebookId,
  title,
  watermarkLabel,
  preferFallback = false,
  fallbackEbook,
  isAdmin = false,
  onAccessRevoked,
  onTechnicalError,
}: PdfReaderProps) {
  const { firebaseUser } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fallbackDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  const [totalPages, setTotalPages] = useState<number>(1);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(1.0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [securityInfoOpen, setSecurityInfoOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [newBookmarkLabel, setNewBookmarkLabel] = useState('');
  const [loadingPage, setLoadingPage] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [usingFallback, setUsingFallback] = useState(preferFallback);

  const loadFallbackPdf = useCallback(async () => {
    if (!fallbackEbook) {
      throw new Error('Metadados do e-book indisponíveis.');
    }

    let bytes: Uint8Array | null = null;
    if (isAdmin && fallbackEbook.filePath) {
      try {
        const blob = await getBlob(storageRef(storage, fallbackEbook.filePath));
        bytes = new Uint8Array(await blob.arrayBuffer());
      } catch {
        bytes = null;
      }
    }

    if (!bytes) {
      bytes = await buildClientFallbackPdfBytes(fallbackEbook);
    }

    const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
    fallbackDocRef.current = pdf;
    setUsingFallback(true);
    return pdf.numPages || 1;
  }, [fallbackEbook, isAdmin]);

  // Carregar metadados e retomar posição guardada
  useEffect(() => {
    let active = true;
    async function init() {
      if (!firebaseUser) return;
      try {
        let pagesCount = 1;

        if (preferFallback && fallbackEbook) {
          pagesCount = await loadFallbackPdf();
        } else {
          const token = await firebaseUser.getIdToken();
          let res = await fetch(
            `/api/reader/pdf-info?ebookId=${encodeURIComponent(ebookId)}`,
            {
              headers: { Authorization: `Bearer ${token}` },
              cache: 'no-store',
            }
          );

          if (res.status === 401 || res.status === 403) {
            const refreshed = await firebaseUser.getIdToken(true);
            res = await fetch(
              `/api/reader/pdf-info?ebookId=${encodeURIComponent(ebookId)}`,
              {
                headers: { Authorization: `Bearer ${refreshed}` },
                cache: 'no-store',
              }
            );
          }

          if (!res.ok) {
            if (fallbackEbook) {
              pagesCount = await loadFallbackPdf();
            } else if (res.status === 401 || res.status === 403) {
              const body = (await res.json().catch(() => ({}))) as { error?: string };
              onAccessRevoked(body.error || 'O teu acesso foi revogado.');
              return;
            } else {
              throw new Error('Erro ao abrir o ficheiro PDF.');
            }
          } else {
            const info = (await res.json()) as { totalPages: number };
            pagesCount = info.totalPages || 1;
            setUsingFallback(false);
          }
        }

        if (!active) return;
        setTotalPages(pagesCount);

        const saved = await fetchReadingProgress(firebaseUser.uid, ebookId);
        if (!active) return;
        if (saved?.position) {
          const parsed = Number(saved.position);
          if (Number.isInteger(parsed) && parsed >= 1 && parsed <= pagesCount) {
            setCurrentPage(parsed);
          }
        }
        setInitialized(true);
      } catch (err) {
        if (!active) return;
        if (fallbackEbook) {
          try {
            const pagesCount = await loadFallbackPdf();
            if (!active) return;
            setTotalPages(pagesCount);
            setInitialized(true);
            return;
          } catch {
            // Segue para erro técnico
          }
        }
        const msg =
          err instanceof Error ? err.message : 'Erro ao carregar PDF protegido.';
        if (onTechnicalError) {
          onTechnicalError(msg);
        } else {
          onAccessRevoked(msg);
        }
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [
    ebookId,
    fallbackEbook,
    firebaseUser,
    loadFallbackPdf,
    onAccessRevoked,
    onTechnicalError,
    preferFallback,
  ]);

  // Subscrever marcadores
  useEffect(() => {
    if (!firebaseUser) return;
    return subscribeEbookBookmarks(firebaseUser.uid, ebookId, setBookmarks);
  }, [firebaseUser, ebookId]);

  // Renderizar página actual
  const renderPage = useCallback(
    async (pageNum: number) => {
      if (!firebaseUser || !initialized) return;
      setLoadingPage(true);
      try {
        let page;
        if (usingFallback && fallbackDocRef.current) {
          page = await fallbackDocRef.current.getPage(pageNum);
        } else {
          const token = await firebaseUser.getIdToken();
          const res = await fetch(
            `/api/reader/pdf-page?ebookId=${encodeURIComponent(ebookId)}&page=${pageNum}`,
            {
              headers: { Authorization: `Bearer ${token}` },
              cache: 'no-store',
            }
          );
          if (!res.ok) {
            if (fallbackEbook) {
              await loadFallbackPdf();
              if (fallbackDocRef.current) {
                page = await fallbackDocRef.current.getPage(pageNum);
              }
            } else if (res.status === 401 || res.status === 403) {
              const body = (await res.json().catch(() => ({}))) as { error?: string };
              onAccessRevoked(body.error || 'O teu acesso foi revogado.');
              return;
            } else {
              throw new Error('Erro ao carregar página.');
            }
          } else {
            const buf = await res.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
            page = await pdf.getPage(1);
          }
        }

        if (!page) return;
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const maxWidth = Math.min(container.clientWidth - 24, 860);
        const fitScale = Math.max(0.6, maxWidth / baseViewport.width);
        const viewport = page.getViewport({ scale: fitScale * zoom });

        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingPage(false);
      }
    },
    [
      ebookId,
      fallbackEbook,
      firebaseUser,
      initialized,
      loadFallbackPdf,
      onAccessRevoked,
      usingFallback,
      zoom,
    ]
  );

  useEffect(() => {
    void renderPage(currentPage);
  }, [currentPage, renderPage]);

  // Guardar progresso automaticamente ao mudar de página
  useEffect(() => {
    if (!firebaseUser || !initialized) return;
    const pct = Math.round((currentPage / totalPages) * 100);
    const timer = setTimeout(() => {
      void saveReadingProgress({
        userId: firebaseUser.uid,
        ebookId,
        position: String(currentPage),
        percent: pct,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [currentPage, totalPages, firebaseUser, ebookId, initialized]);

  // Navegação por teclado + bloqueio de atalhos guardar/imprimir/copiar/inspeccionar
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
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        setCurrentPage((p) => Math.min(totalPages, p + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        setCurrentPage((p) => Math.max(1, p - 1));
      }
    }
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [totalPages]);

  async function handleAddBookmark(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) return;
    await addBookmark({
      userId: firebaseUser.uid,
      ebookId,
      position: String(currentPage),
      label: newBookmarkLabel.trim() || `Página ${currentPage}`,
    });
    setNewBookmarkLabel('');
  }

  return (
    <div
      className="pagefy-protected-reader min-h-screen bg-[#EEF3F7] text-[#152635] flex flex-col select-none"
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      {/* Barra superior minimalista */}
      {controlsVisible && (
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#D6E1E9] px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/biblioteca"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#006C98] hover:text-[#005676] shrink-0"
            >
              <ArrowLeft size={16} />
              Biblioteca
            </Link>
            <span className="text-[#D6E1E9]">|</span>
            <h1 className="text-sm font-bold text-[#152635] truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSecurityInfoOpen((v) => !v)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#B8DEC6] bg-[#EBF7F0] text-[#217346] text-xs font-semibold cursor-pointer"
            >
              Privacidade e Segurança
            </button>

            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
              aria-label="Reduzir zoom"
              className="p-2 rounded-lg border border-[#D6E1E9] bg-white hover:bg-[#F5F8FB] cursor-pointer"
            >
              <ZoomOut size={16} />
            </button>
            <span className="text-xs font-semibold tabular-nums w-12 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.0, Number((z + 0.15).toFixed(2))))}
              aria-label="Ampliar zoom"
              className="p-2 rounded-lg border border-[#D6E1E9] bg-white hover:bg-[#F5F8FB] cursor-pointer"
            >
              <ZoomIn size={16} />
            </button>

            <button
              type="button"
              onClick={() => setBookmarksOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                bookmarksOpen
                  ? 'bg-[#EAF7FD] border-[#25A7E0] text-[#006C98]'
                  : 'bg-white border-[#D6E1E9] text-[#152635]'
              }`}
            >
              <BookmarkIcon size={15} />
              Marcadores ({bookmarks.length})
            </button>
          </div>
        </header>
      )}

      {securityInfoOpen && (
        <div className="bg-[#EAF7FD] border-b border-[#25A7E0]/40 px-4 py-3 text-xs text-[#152635]">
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

      {/* Área principal de leitura */}
      <div className="flex-1 flex relative overflow-hidden">
        <div
          ref={containerRef}
          onClick={() => setControlsVisible((v) => !v)}
          className="flex-1 overflow-y-auto py-6 px-3 flex flex-col items-center cursor-pointer"
        >
          <div className="relative bg-white rounded-xl shadow-md border border-[#D6E1E9] overflow-hidden">
            <canvas ref={canvasRef} className="block max-w-full" />

            {/* Marca de água repetida com o email do cliente */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 grid grid-cols-2 sm:grid-cols-3 gap-y-16 gap-x-8 p-6 place-items-center overflow-hidden opacity-[0.11]"
            >
              {Array.from({ length: 9 }).map((_, i) => (
                <span
                  key={i}
                  className="-rotate-24 text-xs sm:text-sm font-bold text-[#152635] whitespace-nowrap select-none"
                >
                  {watermarkLabel} · Pagefy
                </span>
              ))}
            </div>

            {loadingPage && (
              <div className="absolute inset-0 bg-white/70 flex items-center justify-center text-sm font-medium text-[#526575]">
                A carregar página {currentPage}...
              </div>
            )}
          </div>
        </div>

        {/* Painel lateral de marcadores */}
        {bookmarksOpen && (
          <aside className="w-80 max-w-full bg-white border-l border-[#D6E1E9] p-4 flex flex-col gap-4 overflow-y-auto z-20">
            <h2 className="text-sm font-bold text-[#152635]">
              Marcadores de página
            </h2>

            <form onSubmit={handleAddBookmark} className="flex gap-2">
              <input
                type="text"
                value={newBookmarkLabel}
                onChange={(e) => setNewBookmarkLabel(e.target.value)}
                placeholder={`Página ${currentPage} — Nota opcional`}
                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-[#798B99] text-xs"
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
              <p className="text-xs text-[#526575]">
                Ainda não guardaste marcadores neste e-book.
              </p>
            ) : (
              <ul className="space-y-2">
                {bookmarks.map((bm) => (
                  <li
                    key={bm.id}
                    className="p-2.5 rounded-xl bg-[#F5F8FB] border border-[#D6E1E9] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => setCurrentPage(Number(bm.position) || 1)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-[#006C98] truncate">
                        {bm.label}
                      </p>
                      <p className="text-[11px] text-[#526575] tabular-nums">
                        Página {bm.position}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteBookmark(bm.id)}
                      aria-label="Remover marcador"
                      className="p-1.5 text-[#526575] hover:text-[#B42318] cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}
      </div>

      {/* Barra inferior de paginação e progresso */}
      {controlsVisible && (
        <footer className="sticky bottom-0 z-30 bg-white/95 backdrop-blur border-t border-[#D6E1E9] px-4 py-3">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-[#D6E1E9] bg-white hover:bg-[#F5F8FB] disabled:opacity-40 text-xs font-semibold cursor-pointer"
            >
              <ChevronLeft size={16} />
              Anterior
            </button>

            <div className="flex-1 flex flex-col items-center gap-1.5">
              <span className="text-xs font-semibold text-[#152635] tabular-nums">
                Página {currentPage} / {totalPages}
              </span>
              <div className="w-full max-w-xs h-1.5 rounded-full bg-[#EAF7FD] overflow-hidden">
                <div
                  className="h-full bg-[#25A7E0] transition-all"
                  style={{ width: `${Math.round((currentPage / totalPages) * 100)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-[#D6E1E9] bg-white hover:bg-[#F5F8FB] disabled:opacity-40 text-xs font-semibold cursor-pointer"
            >
              Seguinte
              <ChevronRight size={16} />
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-[#526575]">
            Conteúdo protegido, com marca de água do teu email. A partilha é proibida.
          </p>
        </footer>
      )}
    </div>
  );
}
