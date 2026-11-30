import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShieldCheck,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getBlob, ref as storageRef } from 'firebase/storage';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { buildClientFallbackPdfBytes } from '../lib/clientBookFallback';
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
  isAdminPreview?: boolean;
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
  isAdminPreview = false,
  onAccessRevoked,
  onTechnicalError,
}: PdfReaderProps) {
  const { firebaseUser } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const localDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  const [totalPages, setTotalPages] = useState<number>(1);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(1.0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [adminBannerVisible, setAdminBannerVisible] = useState(true);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [securityInfoOpen, setSecurityInfoOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [newBookmarkLabel, setNewBookmarkLabel] = useState('');
  const [loadingPage, setLoadingPage] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [usingLocalDoc, setUsingLocalDoc] = useState(preferFallback);

  const mountPdfBytes = useCallback(
    async (bytes: Uint8Array, persistInCache = true) => {
      const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
      localDocRef.current = pdf;
      setUsingLocalDoc(true);
      if (persistInCache) {
        void saveBookBinaryToCache(
          { ebookId, filePath: fallbackEbook?.filePath },
          bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
          'application/pdf'
        );
      }
      return pdf.numPages || 1;
    },
    [ebookId, fallbackEbook?.filePath]
  );

  const loadFallbackPdf = useCallback(async () => {
    const cached = await getBookBinaryFromCache({
      ebookId,
      filePath: fallbackEbook?.filePath,
    });
    if (cached) {
      return mountPdfBytes(new Uint8Array(cached.buffer), false);
    }

    // Tenta obter directamente do cofre fragmentado do Firestore (funciona acima de 4.5 MB e sem Vercel)
    try {
      const fromCloud = await downloadEbookBinaryFromFirestore(ebookId);
      if (fromCloud) {
        return mountPdfBytes(fromCloud.bytes, true);
      }
    } catch {
      // Continua para verificações seguintes
    }

    if (isAdmin && fallbackEbook?.filePath) {
      try {
        const blob = await getBlob(storageRef(storage, fallbackEbook.filePath));
        const bytes = new Uint8Array(await blob.arrayBuffer());
        return mountPdfBytes(bytes, true);
      } catch {
        // Storage indisponível
      }
    }

    if (STARTER_SAMPLE_IDS.has(ebookId) && fallbackEbook) {
      const sampleBytes = await buildClientFallbackPdfBytes(fallbackEbook);
      return mountPdfBytes(sampleBytes, false);
    }

    throw new Error(
      'O ficheiro PDF original deste e-book ainda não foi enviado para a nuvem pelo administrador.'
    );
  }, [ebookId, fallbackEbook, isAdmin, mountPdfBytes]);

  // Carregar metadados, tentar cache local primeiro, depois cofre Firestore, e por fim API protegida
  useEffect(() => {
    let active = true;
    async function init() {
      if (!firebaseUser) return;
      try {
        let pagesCount = 1;

        const cached = await getBookBinaryFromCache({
          ebookId,
          filePath: fallbackEbook?.filePath,
        });

        if (cached) {
          pagesCount = await mountPdfBytes(new Uint8Array(cached.buffer), false);
        } else {
          // 1. Tenta descarregar directamente do cofre Firestore (/ebookFiles) autenticado
          const fromCloud = await downloadEbookBinaryFromFirestore(ebookId).catch(
            () => null
          );
          if (fromCloud) {
            pagesCount = await mountPdfBytes(fromCloud.bytes, true);
          } else if (preferFallback) {
            pagesCount = await loadFallbackPdf();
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
              const buf = new Uint8Array(await fileRes.arrayBuffer());
              pagesCount = await mountPdfBytes(buf, true);
            } else if (fileRes && (fileRes.status === 401 || fileRes.status === 403)) {
              const body = (await fileRes.json().catch(() => ({}))) as { error?: string };
              onAccessRevoked(body.error || 'O teu acesso foi revogado.');
              return;
            } else {
              let res = await fetch(
                `/api/reader/pdf-info?ebookId=${encodeURIComponent(ebookId)}`,
                {
                  headers: { Authorization: `Bearer ${token}` },
                  cache: 'no-store',
                }
              ).catch(() => null);

              if (res && (res.status === 401 || res.status === 403)) {
                const refreshed = await firebaseUser.getIdToken(true);
                res = await fetch(
                  `/api/reader/pdf-info?ebookId=${encodeURIComponent(ebookId)}`,
                  {
                    headers: { Authorization: `Bearer ${refreshed}` },
                    cache: 'no-store',
                  }
                ).catch(() => null);
              }

              if (!res || !res.ok) {
                if (res && (res.status === 401 || res.status === 403)) {
                  const body = (await res.json().catch(() => ({}))) as { error?: string };
                  onAccessRevoked(body.error || 'O teu acesso foi revogado.');
                  return;
                }
                pagesCount = await loadFallbackPdf();
              } else {
                const info = (await res.json()) as { totalPages: number };
                pagesCount = info.totalPages || 1;
                setUsingLocalDoc(false);
              }
            }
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
    mountPdfBytes,
    onAccessRevoked,
    onTechnicalError,
    preferFallback,
  ]);

  // Subscrever marcadores
  useEffect(() => {
    if (!firebaseUser) return;
    return subscribeEbookBookmarks(firebaseUser.uid, ebookId, setBookmarks);
  }, [firebaseUser, ebookId]);

  // Renderizar página actual (local sempre que possível para zero chamadas repetidas ao servidor)
  const renderPage = useCallback(
    async (pageNum: number) => {
      if (!firebaseUser || !initialized) return;
      setLoadingPage(true);
      try {
        let page;
        if (usingLocalDoc && localDocRef.current) {
          page = await localDocRef.current.getPage(pageNum);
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
              if (localDocRef.current) {
                page = await localDocRef.current.getPage(pageNum);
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
      usingLocalDoc,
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
            {isAdminPreview && (
              <button
                type="button"
                onClick={() => setAdminBannerVisible((v) => !v)}
                title="Modo de Visualização do Administrador — acesso com privilégios especiais"
                aria-label="Modo de Visualização do Administrador"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#25A7E0]/45 bg-[#EAF7FD] text-[#006C98] text-xs font-semibold cursor-pointer hover:bg-[#DCF1FB] transition-colors"
              >
                <ShieldCheck size={14} className="shrink-0 text-[#006C98]" />
                <span className="hidden md:inline">Modo Admin</span>
              </button>
            )}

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

      {isAdminPreview && adminBannerVisible && (
        <div
          role="status"
          className="bg-[#F3FAFE] border-b border-[#25A7E0]/30 px-4 py-2 text-xs text-[#1E3A50]"
        >
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-md bg-[#EAF7FD] border border-[#25A7E0]/35 flex items-center justify-center shrink-0">
                <ShieldCheck size={14} className="text-[#006C98]" />
              </span>
              <p className="truncate sm:whitespace-normal leading-snug">
                <strong className="font-semibold text-[#006C98]">
                  Modo de Visualização do Administrador
                </strong>
                <span className="text-[#526575]">
                  {' '}· A ver com privilégios especiais (pré-visualização sem compra; outros utilizadores não têm acesso).
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                to="/admin?sec=ebooks-list"
                className="font-semibold text-[#006C98] hover:underline"
              >
                Painel admin
              </Link>
              <button
                type="button"
                onClick={() => setAdminBannerVisible(false)}
                aria-label="Ocultar aviso de visualização do administrador"
                className="p-1 rounded-md text-[#526575] hover:bg-[#EAF7FD] hover:text-[#006C98] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        </div>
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
        {isAdminPreview && (!controlsVisible || !adminBannerVisible) && (
          <button
            type="button"
            onClick={() => {
              setControlsVisible(true);
              setAdminBannerVisible(true);
            }}
            title="Modo de Visualização do Administrador — clica para ver detalhes"
            className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/90 backdrop-blur border border-[#25A7E0]/40 text-[#006C98] text-[11px] font-semibold shadow-xs hover:bg-[#EAF7FD] transition-colors cursor-pointer"
          >
            <ShieldCheck size={13} />
            <span>Modo Admin</span>
          </button>
        )}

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
