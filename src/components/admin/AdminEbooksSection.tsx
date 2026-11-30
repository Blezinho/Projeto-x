import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudCheck,
  CloudUpload,
  Copy,
  Edit3,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { CURRENCY } from '../../config';
import {
  draftStarterEbooks,
  removeStarterEbooks,
  seedStarterEbooksIfEmpty,
} from '../../data/seedCatalog';
import {
  deleteDraftEbook,
  saveEbook,
  slugifyEbookId,
  updateEbookStatus,
  uploadCoverWithFallback,
  uploadPrivateEbookFile,
} from '../../lib/admin';
import {
  fetchCloudSyncedEbookIds,
  STARTER_SAMPLE_IDS,
  uploadEbookBinaryToFirestore,
} from '../../lib/ebookStorage';
import {
  getBookBinaryFromCache,
  getLegacyBookBinaryFromCache,
} from '../../lib/localCache';
import {
  analyzeEpubFile,
  analyzePdfFile,
  extractTitleFromFilename,
  renderTypographicCover,
} from '../../lib/pdfMetadata';
import {
  EBOOK_STATUS_META,
  Ebook,
  EbookFileType,
  EbookStatus,
  formatMZN,
} from '../../types';

interface AdminEbooksSectionProps {
  mode: 'ebooks-list' | 'ebooks-new';
  ebooks: Ebook[];
  niches: string[];
  onAddNiche: (niche: string) => void;
  sellerUid: string;
  onSwitchMode: (mode: 'ebooks-list' | 'ebooks-new') => void;
  onFeedback: (fb: { type: 'success' | 'error' | 'warning'; text: string }) => void;
}

export function AdminEbooksSection({
  mode,
  ebooks,
  niches,
  onAddNiche,
  sellerUid,
  onSwitchMode,
  onFeedback,
}: AdminEbooksSectionProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EbookStatus>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Estado simplificado do formulário "Novo e-book"
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftEbookId, setDraftEbookId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [titleWasAutoFilled, setTitleWasAutoFilled] = useState(false);
  const [price, setPrice] = useState('450');
  const [filePath, setFilePath] = useState('');
  const [fileType, setFileType] = useState<EbookFileType>('pdf');
  const [hasSelectedFile, setHasSelectedFile] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [selectedFileSizeMb, setSelectedFileSizeMb] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number | undefined>(undefined);
  const [analyzingFile, setAnalyzingFile] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [fileProgress, setFileProgress] = useState<number | null>(null);
  const [cloudSyncedIds, setCloudSyncedIds] = useState<Set<string> | null>(null);
  const [syncingBookId, setSyncingBookId] = useState<string | null>(null);

  const [coverUrl, setCoverUrl] = useState('');
  const [coverPreview, setCoverPreview] = useState('');
  const [autoCoverBlob, setAutoCoverBlob] = useState<Blob | null>(null);
  const [hasCustomCover, setHasCustomCover] = useState(false);
  const [coverSourceNote, setCoverSourceNote] = useState<string | null>(null);
  const [coverProgress, setCoverProgress] = useState<number | null>(null);

  // "Mais opções" (recolhido por defeito)
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [author, setAuthor] = useState('');
  const [niche, setNiche] = useState('Geral');
  const [newNicheInput, setNewNicheInput] = useState('');
  const [saveAsDraft, setSaveAsDraft] = useState(false);

  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [savingEbook, setSavingEbook] = useState(false);
  const [publishedResult, setPublishedResult] = useState<{
    id: string;
    title: string;
    status: EbookStatus;
  } | null>(null);

  const refreshCloudSyncStatus = useCallback(async () => {
    const synced = await fetchCloudSyncedEbookIds();
    setCloudSyncedIds(synced);
  }, []);

  useEffect(() => {
    void refreshCloudSyncStatus();
  }, [refreshCloudSyncStatus, mode, ebooks.length]);

  const availableNiches = useMemo(() => {
    const set = new Set<string>(['Geral', ...niches]);
    return Array.from(set);
  }, [niches]);

  const filteredEbooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ebooks.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.niche.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q)
      );
    });
  }, [ebooks, search, statusFilter]);

  function resetForm() {
    setEditingId(null);
    setDraftEbookId(null);
    setTitle('');
    setTitleWasAutoFilled(false);
    setPrice('450');
    setFilePath('');
    setFileType('pdf');
    setHasSelectedFile(false);
    setSelectedFileName('');
    setSelectedFileSizeMb(null);
    setPageCount(undefined);
    setAnalyzingFile(false);
    setUploadingFile(false);
    setFileProgress(null);

    setCoverUrl('');
    setCoverPreview('');
    setAutoCoverBlob(null);
    setHasCustomCover(false);
    setCoverSourceNote(null);
    setCoverProgress(null);

    setMoreOptionsOpen(false);
    setDescription('');
    setAuthor('');
    setNiche('Geral');
    setNewNicheInput('');
    setSaveAsDraft(false);

    setStorageWarning(null);
    setPublishedResult(null);
  }

  function startEditEbook(book: Ebook) {
    setEditingId(book.id);
    setDraftEbookId(book.id);
    setTitle(book.title);
    setTitleWasAutoFilled(false);
    setPrice(String(book.price));
    setFilePath(book.filePath);
    setFileType(book.fileType);
    setHasSelectedFile(Boolean(book.filePath));
    setSelectedFileName(book.filePath.split('/').pop() || book.title);
    setSelectedFileSizeMb(null);
    setPageCount(book.pageCount);
    setFileProgress(100);

    setCoverUrl(book.coverUrl);
    setCoverPreview(book.coverUrl);
    setAutoCoverBlob(null);
    setHasCustomCover(Boolean(book.coverUrl));
    setCoverSourceNote(book.coverUrl ? 'Capa actual carregada' : null);
    setCoverProgress(null);

    setDescription(book.description);
    setAuthor(book.author);
    setNiche(book.niche || 'Geral');
    setSaveAsDraft(book.status === 'draft');
    setMoreOptionsOpen(false);
    setStorageWarning(null);
    setPublishedResult(null);

    onSwitchMode('ebooks-new');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleAddCustomNiche() {
    const trimmed = newNicheInput.trim();
    if (!trimmed) return;
    onAddNiche(trimmed);
    setNiche(trimmed);
    setNewNicheInput('');
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onFeedback({
        type: 'error',
        text: 'Formato de capa inválido. Usa apenas imagens JPG ou PNG.',
      });
      return;
    }

    const previewReader = new FileReader();
    previewReader.onload = () => setCoverPreview(String(previewReader.result));
    previewReader.readAsDataURL(file);

    const targetId = editingId || draftEbookId || slugifyEbookId(title || 'capa');
    if (!editingId && !draftEbookId) {
      setDraftEbookId(targetId);
    }

    setHasCustomCover(true);
    setAutoCoverBlob(null);
    setCoverSourceNote('Capa personalizada carregada');
    setCoverProgress(10);

    const res = await uploadCoverWithFallback(targetId, file, setCoverProgress, file.name);
    setCoverUrl(res.coverUrl);
    setCoverPreview(res.coverUrl);
    setCoverProgress(100);
  }

  async function handleEbookFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const detectedType: EbookFileType | null = lower.endsWith('.pdf')
      ? 'pdf'
      : lower.endsWith('.epub')
        ? 'epub'
        : null;

    if (!detectedType) {
      onFeedback({
        type: 'error',
        text: 'Formato inválido. Carrega apenas ficheiros PDF ou EPUB.',
      });
      return;
    }
    if (file.size > 45_000_000) {
      onFeedback({
        type: 'error',
        text: 'O ficheiro excede o limite de 45 MB suportado para envio seguro.',
      });
      return;
    }

    setPublishedResult(null);
    setStorageWarning(null);
    setHasSelectedFile(true);
    setSelectedFileName(file.name);
    setSelectedFileSizeMb((file.size / (1024 * 1024)).toFixed(2));
    setFileType(detectedType);

    // Preenche título automaticamente a partir do nome do ficheiro (editável)
    const derivedTitle = extractTitleFromFilename(file.name);
    const effectiveTitle = !title.trim() || titleWasAutoFilled ? derivedTitle : title.trim();
    if (!title.trim() || titleWasAutoFilled) {
      setTitle(derivedTitle);
      setTitleWasAutoFilled(true);
    }

    const targetId = editingId || draftEbookId || slugifyEbookId(effectiveTitle || file.name);
    if (!editingId && !draftEbookId) {
      setDraftEbookId(targetId);
    }

    // Inicia leitura automática de páginas/capa em paralelo com o envio real para o Firebase Firestore
    setAnalyzingFile(true);
    setUploadingFile(true);
    setFileProgress(5);

    const analyzePromise = (
      detectedType === 'pdf'
        ? analyzePdfFile(file)
        : analyzeEpubFile(file, effectiveTitle)
    )
      .then((meta) => {
        if (meta.pageCount) {
          setPageCount(meta.pageCount);
        }
        if (!hasCustomCover && meta.coverDataUrl && meta.coverBlob) {
          setCoverPreview(meta.coverDataUrl);
          setAutoCoverBlob(meta.coverBlob);
          setCoverUrl('');
          setCoverSourceNote(
            detectedType === 'pdf'
              ? 'Gerada automaticamente da 1.ª página do PDF'
              : 'Capa extraída/gerada do EPUB'
          );
        }
      })
      .catch(() => undefined)
      .finally(() => setAnalyzingFile(false));

    try {
      const uploadPromise = uploadPrivateEbookFile(
        targetId,
        file,
        sellerUid,
        setFileProgress
      );
      const [res] = await Promise.all([uploadPromise, analyzePromise]);
      setFilePath(res.filePath);
      setFileType(res.fileType);
      setFileProgress(100);
      setCloudSyncedIds((prev) => {
        const next = new Set(prev || []);
        next.add(targetId);
        return next;
      });
    } catch (err) {
      setFileProgress(null);
      setHasSelectedFile(false);
      setFilePath('');
      onFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível enviar o ficheiro do e-book para o Firebase.',
      });
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleSyncLegacyBookToCloud(book: Ebook) {
    setSyncingBookId(book.id);
    try {
      const localV2 = await getBookBinaryFromCache({
        ebookId: book.id,
        filePath: book.filePath,
      });
      const localV1 = localV2
        ? null
        : await getLegacyBookBinaryFromCache({
            ebookId: book.id,
            filePath: book.filePath,
          });
      const found = localV2 || localV1;
      if (!found) {
        onFeedback({
          type: 'warning',
          text: `O PDF/EPUB de "${book.title}" não está em cache local neste navegador. Toca em "Editar" e carrega o ficheiro original novamente.`,
        });
        startEditEbook(book);
        return;
      }

      const mimeType: 'application/pdf' | 'application/epub+zip' =
        book.fileType === 'epub' ? 'application/epub+zip' : 'application/pdf';
      await uploadEbookBinaryToFirestore({
        ebookId: book.id,
        filePath: book.filePath || `ebooks_files/${book.id}/conteudo.${book.fileType}`,
        fileType: book.fileType,
        mimeType,
        bytes: new Uint8Array(found.buffer),
        uploadedBy: sellerUid,
      });
      setCloudSyncedIds((prev) => {
        const next = new Set(prev || []);
        next.add(book.id);
        return next;
      });
      onFeedback({
        type: 'success',
        text: `Ficheiro original de "${book.title}" enviado para o Firebase com sucesso!`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Erro ao sincronizar o ficheiro para o Firebase.',
      });
    } finally {
      setSyncingBookId(null);
    }
  }

  async function handleSaveEbook(e: React.FormEvent) {
    e.preventDefault();

    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      onFeedback({
        type: 'error',
        text: 'Indica o título do e-book (pelo menos 2 caracteres).',
      });
      return;
    }

    const parsedPrice = Number(price);
    if (price === '' || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      onFeedback({ type: 'error', text: 'Indica um preço válido em MZN.' });
      return;
    }

    if (!editingId && !filePath.trim()) {
      onFeedback({
        type: 'error',
        text: 'Escolhe primeiro o ficheiro PDF ou EPUB do e-book.',
      });
      return;
    }

    const idToUse = editingId || draftEbookId || slugifyEbookId(cleanTitle);
    const existing = editingId
      ? ebooks.find((b) => b.id === editingId)
      : undefined;

    setSavingEbook(true);
    try {
      let finalCoverUrl = coverUrl.trim();

      if (!finalCoverUrl) {
        let blobToUpload = autoCoverBlob;
        if (!blobToUpload) {
          const generated = await renderTypographicCover(cleanTitle);
          blobToUpload = generated.coverBlob;
          setCoverPreview(generated.coverDataUrl);
        }
        setCoverProgress(25);
        const uploadedCover = await uploadCoverWithFallback(
          idToUse,
          blobToUpload,
          setCoverProgress,
          'capa_auto.jpg'
        );
        finalCoverUrl = uploadedCover.coverUrl;
        setCoverUrl(finalCoverUrl);
        setCoverProgress(100);
      }

      const finalAuthor = author.trim().length >= 2 ? author.trim() : 'Pagefy';
      const finalNiche = niche.trim().length >= 2 ? niche.trim() : 'Geral';
      const rawDesc = description.trim();
      const finalDescription =
        rawDesc.length >= 10
          ? rawDesc
          : `Edição digital de "${cleanTitle}" disponível para leitura imediata na Pagefy.`;

      const targetStatus: EbookStatus = saveAsDraft
        ? 'draft'
        : existing?.status === 'unlisted' && editingId
          ? 'unlisted'
          : 'published';

      const payload: Omit<Ebook, 'id'> = {
        sellerId: existing?.sellerId || sellerUid || 'pagefy-admin',
        title: cleanTitle,
        author: finalAuthor,
        description: finalDescription,
        niche: finalNiche,
        price: parsedPrice,
        currency: CURRENCY,
        coverUrl: finalCoverUrl,
        filePath: filePath.trim() || `ebooks_files/${idToUse}/conteudo.${fileType}`,
        fileType,
        status: targetStatus,
        salesCount: existing?.salesCount ?? 0,
        ratingAvg: existing?.ratingAvg ?? 0,
        ratingCount: existing?.ratingCount ?? 0,
        pageCount: pageCount ?? existing?.pageCount,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };

      await saveEbook(idToUse, payload, Boolean(editingId));

      setPublishedResult({
        id: idToUse,
        title: cleanTitle,
        status: targetStatus,
      });

      onFeedback({
        type: 'success',
        text: editingId
          ? 'E-book actualizado com sucesso.'
          : targetStatus === 'draft'
            ? 'Rascunho guardado com sucesso.'
            : 'E-book publicado na montra Pagefy!',
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao guardar e-book.',
      });
    } finally {
      setSavingEbook(false);
    }
  }

  async function copySaleLink(ebookId: string) {
    const url = `${window.location.origin}/v/${ebookId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(ebookId);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // Silencioso
    }
  }

  if (mode === 'ebooks-new') {
    const publishedSaleUrl = publishedResult
      ? `${window.location.origin}/v/${publishedResult.id}`
      : '';

    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
              {editingId ? 'Editar e-book' : 'Novo e-book'}
            </h1>
            <p className="text-xs sm:text-sm text-[#526575] dark:text-[#94A3B8] mt-0.5">
              Carrega o ficheiro, confirma o título e preço, e publica num toque.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetForm();
              onSwitchMode('ebooks-list');
            }}
            className="px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] text-xs sm:text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] hover:border-[#25A7E0] cursor-pointer shrink-0"
          >
            Ver todos
          </button>
        </div>

        {/* Cartão de confirmação após publicar com botão Copiar link de venda */}
        {publishedResult ? (
          <div className="rounded-[22px] bg-white dark:bg-[#16222E] border border-[#B8DEC6] dark:border-[#217346] shadow-sm p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#EBF7F0] dark:bg-[#122D1E] flex items-center justify-center shrink-0">
                <CheckCircle2 size={24} className="text-[#217346] dark:text-[#4ADE80]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#217346] dark:text-[#4ADE80]">
                  {publishedResult.status === 'published'
                    ? 'E-book publicado'
                    : 'Rascunho guardado'}
                </p>
                <h2 className="text-lg font-bold text-[#152635] dark:text-[#F1F5F9] truncate">
                  {publishedResult.title}
                </h2>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#F5F8FB] dark:bg-[#0D1720] border border-[#D6E1E9] dark:border-[#243444] space-y-3">
              <p className="text-xs font-semibold text-[#526575] dark:text-[#94A3B8]">
                Link de venda directo para partilhar no WhatsApp:
              </p>
              <p className="text-xs sm:text-sm font-mono text-[#152635] dark:text-[#F1F5F9] break-all">
                {publishedSaleUrl}
              </p>
              <button
                type="button"
                onClick={() => copySaleLink(publishedResult.id)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold cursor-pointer"
              >
                {copiedId === publishedResult.id ? (
                  <Check size={16} />
                ) : (
                  <Copy size={16} />
                )}
                {copiedId === publishedResult.id
                  ? 'Link copiado!'
                  : 'Copiar link de venda'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link
                to={`/ler/${publishedResult.id}`}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#D6E1E9] dark:border-[#243444] text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B]"
              >
                <BookOpen size={15} />
                Pré-visualizar
              </Link>
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/25 text-[#006C98] dark:text-[#66C7F0] text-sm font-semibold cursor-pointer"
              >
                <Plus size={15} />
                Criar outro e-book
              </button>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  onSwitchMode('ebooks-list');
                }}
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-[#D6E1E9] dark:border-[#243444] text-sm font-semibold text-[#526575] dark:text-[#CBD5E1] cursor-pointer"
              >
                Ver todos os e-books
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSaveEbook}
            className="rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9] dark:border-[#243444] shadow-sm p-4 sm:p-6 space-y-5"
          >
            {storageWarning && (
              <div className="p-3.5 rounded-2xl bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] text-xs text-[#8A5700] dark:text-[#FCD34D] leading-relaxed">
                {storageWarning}
              </div>
            )}

            {/* 1. Ficheiro do e-book (PDF ou EPUB) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-semibold text-[#152635] dark:text-[#F1F5F9]">
                  1. Ficheiro do e-book (PDF ou EPUB) *
                </label>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#526575] dark:text-[#94A3B8]">
                  <Lock size={12} color="#25A7E0" />
                  Privado
                </span>
              </div>

              <label className="block rounded-2xl border-2 border-dashed border-[#B7CBD9] dark:border-[#33485C] bg-[#F5F8FB] dark:bg-[#0D1720] hover:border-[#006C98] p-4 sm:p-5 text-center cursor-pointer transition-colors">
                <input
                  type="file"
                  accept=".pdf,.epub,application/pdf,application/epub+zip"
                  onChange={handleEbookFileUpload}
                  className="hidden"
                />
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#EAF7FD] dark:bg-[#006C98]/25 flex items-center justify-center shrink-0">
                    <Upload size={20} color="#006C98" />
                  </div>
                  <div className="text-center sm:text-left min-w-0">
                    <p className="text-sm font-bold text-[#006C98] dark:text-[#66C7F0] truncate">
                      {hasSelectedFile
                        ? selectedFileName
                        : 'Tocar para escolher ficheiro PDF ou EPUB'}
                    </p>
                    <p className="text-xs text-[#526575] dark:text-[#94A3B8] mt-0.5">
                      {analyzingFile
                        ? 'A detectar título, páginas e capa...'
                        : hasSelectedFile
                          ? [
                              fileType.toUpperCase(),
                              pageCount ? `${pageCount} páginas` : null,
                              selectedFileSizeMb ? `${selectedFileSizeMb} MB` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : 'Preenche o título, conta as páginas e gera a capa automaticamente'}
                    </p>
                  </div>
                </div>
              </label>

              {fileProgress !== null && (
                <div className="space-y-1">
                  <div className="h-2 rounded-full bg-[#D6E1E9] dark:bg-[#243444] overflow-hidden">
                    <div
                      className="h-full bg-[#25A7E0] transition-all duration-200"
                      style={{ width: `${fileProgress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#526575] dark:text-[#94A3B8] tabular-nums">
                    <span>
                      {fileProgress < 100
                        ? 'A enviar ficheiro privado...'
                        : 'Ficheiro pronto no cofre privado'}
                    </span>
                    <span>{fileProgress}%</span>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Título & 3. Preço em MZN */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="ebook-title"
                  className="block text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] mb-1.5"
                >
                  2. Título *
                </label>
                <input
                  id="ebook-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTitleWasAutoFilled(false);
                  }}
                  placeholder="Ex.: Guia Prático de Finanças"
                  className="w-full px-4 py-3 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-base sm:text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                />
              </div>

              <div>
                <label
                  htmlFor="ebook-price"
                  className="block text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] mb-1.5"
                >
                  3. Preço em {CURRENCY} *
                </label>
                <input
                  id="ebook-price"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-base sm:text-sm text-[#152635] dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#006C98]"
                />
              </div>
            </div>

            {/* 4. Capa (automática da 1.ª página do PDF ou enviada manualmente) */}
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#152635] dark:text-[#F1F5F9]">
                4. Capa *
              </label>

              <div className="p-3.5 rounded-2xl bg-[#F5F8FB] dark:bg-[#0D1720] border border-[#D6E1E9] dark:border-[#243444] flex items-center gap-4">
                <div className="w-20 sm:w-24 aspect-[2/3] rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] overflow-hidden flex items-center justify-center shrink-0">
                  {coverPreview ? (
                    <img
                      src={coverPreview}
                      alt="Pré-visualização da capa"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <FileText size={22} className="text-[#798B99]" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-xs text-[#526575] dark:text-[#94A3B8] leading-snug">
                    {coverSourceNote ||
                      'Se não enviares imagem, geramos a capa automaticamente a partir da 1.ª página do PDF.'}
                  </p>

                  <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] hover:border-[#006C98] text-xs font-semibold text-[#152635] dark:text-[#F1F5F9] cursor-pointer">
                    <ImageIcon size={14} color="#006C98" />
                    {coverPreview ? 'Trocar imagem (JPG/PNG)' : 'Enviar capa (JPG/PNG)'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      onChange={handleCoverUpload}
                      className="hidden"
                    />
                  </label>

                  {coverProgress !== null && coverProgress < 100 && (
                    <p className="text-[11px] text-[#006C98] tabular-nums">
                      A guardar capa: {coverProgress}%
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Bloco recolhido: Mais opções (fechado por defeito) */}
            <div className="rounded-2xl border border-[#D6E1E9] dark:border-[#243444] overflow-hidden">
              <button
                type="button"
                aria-expanded={moreOptionsOpen}
                onClick={() => setMoreOptionsOpen((v) => !v)}
                className="w-full px-4 py-3.5 bg-[#F5F8FB] dark:bg-[#0D1720] flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div>
                  <span className="text-sm font-semibold text-[#152635] dark:text-[#F1F5F9]">
                    Mais opções
                  </span>
                  <span className="block text-xs text-[#526575] dark:text-[#94A3B8]">
                    Descrição, autor, nicho e rascunho (opcionais)
                  </span>
                </div>
                {moreOptionsOpen ? (
                  <ChevronUp size={18} className="text-[#526575] shrink-0" />
                ) : (
                  <ChevronDown size={18} className="text-[#526575] shrink-0" />
                )}
              </button>

              {moreOptionsOpen && (
                <div className="p-4 space-y-4 bg-white dark:bg-[#16222E] border-t border-[#D6E1E9] dark:border-[#243444]">
                  <div>
                    <label
                      htmlFor="ebook-desc"
                      className="block text-xs font-semibold text-[#152635] dark:text-[#F1F5F9] mb-1.5"
                    >
                      Descrição (opcional)
                    </label>
                    <textarea
                      id="ebook-desc"
                      rows={3}
                      maxLength={4000}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Resumo breve do conteúdo (se vazio, geramos um texto padrão)."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="ebook-author"
                        className="block text-xs font-semibold text-[#152635] dark:text-[#F1F5F9] mb-1.5"
                      >
                        Autor (opcional)
                      </label>
                      <input
                        id="ebook-author"
                        type="text"
                        maxLength={120}
                        value={author}
                        onChange={(e) => setAuthor(e.target.value)}
                        placeholder="Pagefy"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="ebook-niche"
                        className="block text-xs font-semibold text-[#152635] dark:text-[#F1F5F9] mb-1.5"
                      >
                        Nicho (opcional)
                      </label>
                      <select
                        id="ebook-niche"
                        value={niche}
                        onChange={(e) => setNiche(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                      >
                        {availableNiches.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                      <div className="mt-2 flex gap-1.5">
                        <input
                          type="text"
                          value={newNicheInput}
                          onChange={(e) => setNewNicheInput(e.target.value)}
                          placeholder="Novo nicho..."
                          className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#0D1720] text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddCustomNiche}
                          className="px-3 py-2 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/25 text-[#006C98] dark:text-[#66C7F0] text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Adicionar
                        </button>
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={saveAsDraft}
                      onChange={(e) => setSaveAsDraft(e.target.checked)}
                      className="w-4 h-4 accent-[#006C98] rounded"
                    />
                    <span className="text-xs sm:text-sm font-medium text-[#152635] dark:text-[#F1F5F9]">
                      Guardar como rascunho (não publicar já na montra)
                    </span>
                  </label>
                </div>
              )}
            </div>

            {/* Botão principal */}
            <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3">
              <button
                type="submit"
                disabled={savingEbook || analyzingFile || uploadingFile}
                className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#006C98] hover:bg-[#005676] disabled:opacity-60 text-white text-sm font-bold cursor-pointer transition-colors"
              >
                {uploadingFile
                  ? 'A enviar ficheiro para o Firebase...'
                  : savingEbook
                    ? 'A publicar...'
                    : editingId
                      ? 'Guardar alterações'
                      : saveAsDraft
                        ? 'Guardar rascunho'
                        : 'Publicar e-book'}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="w-full sm:w-auto px-5 py-3 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-sm font-semibold text-[#526575] dark:text-[#CBD5E1] cursor-pointer"
                >
                  Cancelar edição
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    );
  }

  // Modo lista: Todos os e-books
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
            Todos os e-books
          </h1>
          <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
            Gere títulos, links de venda directos (/v/...) e pré-visualização no leitor.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            onSwitchMode('ebooks-new');
          }}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus size={16} />
          Novo e-book
        </button>
      </div>

      {/* Ferramenta rápida para e-books de exemplo */}
      <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#152635] dark:text-[#F1F5F9]">
            E-books de teste iniciais
          </p>
          <p className="text-xs text-[#526575] dark:text-[#94A3B8] mt-0.5">
            Publica os 3 títulos iniciais ou passa-os a rascunho quando tiveres os teus próprios e-books.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await seedStarterEbooksIfEmpty(true, sellerUid);
              onFeedback({
                type: 'success',
                text: 'Os 3 e-books de exemplo foram publicados no Firestore.',
              });
            }}
            className="px-3.5 py-2 rounded-full bg-[#EAF7FD] dark:bg-[#006C98]/25 text-[#006C98] dark:text-[#66C7F0] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Publicar 3 exemplos
          </button>
          <button
            type="button"
            onClick={async () => {
              await draftStarterEbooks();
              onFeedback({
                type: 'success',
                text: 'Os e-books de exemplo passaram a rascunho.',
              });
            }}
            className="px-3.5 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Passar a rascunho
          </button>
          <button
            type="button"
            onClick={async () => {
              await removeStarterEbooks();
              onFeedback({
                type: 'success',
                text: 'Os e-books de exemplo foram removidos do Firestore.',
              });
            }}
            className="px-3.5 py-2 rounded-full border border-[#F7C6C2] dark:border-[#7F1D1D] text-[#B42318] dark:text-[#F87171] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Remover exemplos
          </button>
        </div>
      </div>

      {/* Pesquisa e filtros */}
      <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            size={17}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#798B99] pointer-events-none"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por título, autor ou nicho..."
            className="w-full pl-10 pr-4 py-2.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] text-sm focus:outline-none focus:border-[#006C98]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `Todos (${ebooks.length})` },
              { id: 'published', label: 'Publicados' },
              { id: 'draft', label: 'Rascunhos' },
              { id: 'unlisted', label: 'Retirados' },
            ] as { id: 'all' | EbookStatus; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-[#006C98] text-white'
                  : 'bg-[#F5F8FB] dark:bg-[#0D1720] text-[#526575] dark:text-[#CBD5E1] border border-[#D6E1E9] dark:border-[#243444]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filteredEbooks.length === 0 ? (
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-10 text-center text-sm text-[#526575] dark:text-[#94A3B8]">
          Nenhum e-book encontrado com os filtros seleccionados.
        </div>
      ) : (
        <>
          {/* Tabela Desktop */}
          <div className="hidden md:block rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold text-[#526575] dark:text-[#94A3B8]">
                    <th className="py-3.5 px-5">E-book</th>
                    <th className="py-3.5 px-4">Nicho / Formato</th>
                    <th className="py-3.5 px-4 text-right">Preço</th>
                    <th className="py-3.5 px-4 text-right">Vendas</th>
                    <th className="py-3.5 px-4">Estado</th>
                    <th className="py-3.5 px-5 text-right">Acções</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6E1E9]/70 dark:divide-[#243444] text-sm">
                  {filteredEbooks.map((book) => {
                    const meta = EBOOK_STATUS_META[book.status];
                    return (
                      <tr
                        key={book.id}
                        className="hover:bg-[#F5F8FB]/70 dark:hover:bg-[#1C2C3B]/40 transition-colors"
                      >
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-10 aspect-[2/3] rounded-lg border border-[#D6E1E9] dark:border-[#243444] bg-[#EAF7FD] dark:bg-[#1C2C3B] overflow-hidden shrink-0">
                              {book.coverUrl && (
                                <img
                                  src={book.coverUrl}
                                  alt={book.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-[#152635] dark:text-[#F1F5F9] truncate max-w-[240px]">
                                {book.title}
                              </p>
                              <p className="text-xs text-[#526575] dark:text-[#94A3B8] truncate">
                                {book.author}
                                {book.pageCount ? ` · ${book.pageCount} pág.` : ''}
                              </p>
                              {cloudSyncedIds !== null && !STARTER_SAMPLE_IDS.has(book.id) && (
                                cloudSyncedIds.has(book.id) ? (
                                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#217346] dark:text-[#4ADE80]">
                                    <CloudCheck size={12} />
                                    Ficheiro guardado no Firebase
                                  </span>
                                ) : (
                                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#B54708] dark:text-[#FBBF24]">
                                    <AlertTriangle size={12} />
                                    Ficheiro não enviado para a nuvem
                                  </span>
                                )
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4 text-xs text-[#526575] dark:text-[#94A3B8]">
                          {book.niche} · {book.fileType.toUpperCase()}
                        </td>
                        <td className="py-4 px-4 text-right font-bold tabular-nums">
                          {formatMZN(book.price)}
                        </td>
                        <td className="py-4 px-4 text-right font-semibold tabular-nums">
                          {book.salesCount}
                        </td>
                        <td className="py-4 px-4">
                          <span
                            style={{ color: meta.color }}
                            className="text-xs font-semibold"
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-4 px-5">
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            {cloudSyncedIds !== null &&
                              !STARTER_SAMPLE_IDS.has(book.id) &&
                              !cloudSyncedIds.has(book.id) && (
                                <button
                                  type="button"
                                  disabled={syncingBookId === book.id}
                                  onClick={() => void handleSyncLegacyBookToCloud(book)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] text-xs font-semibold text-[#8A5700] dark:text-[#FCD34D] cursor-pointer disabled:opacity-60"
                                >
                                  <CloudUpload size={13} />
                                  {syncingBookId === book.id
                                    ? 'A enviar...'
                                    : 'Enviar ficheiro'}
                                </button>
                              )}
                            <Link
                              to={`/ler/${book.id}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EAF7FD] dark:bg-[#006C98]/25 text-xs font-semibold text-[#006C98] dark:text-[#66C7F0]"
                            >
                              <BookOpen size={13} />
                              Pré-visualizar
                            </Link>
                            <button
                              type="button"
                              onClick={() => copySaleLink(book.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] hover:bg-[#EAF7FD] dark:hover:bg-[#006C98]/20 cursor-pointer"
                            >
                              {copiedId === book.id ? (
                                <Check size={13} />
                              ) : (
                                <Copy size={13} />
                              )}
                              {copiedId === book.id ? 'Copiado' : 'Link'}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditEbook(book)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                            >
                              <Edit3 size={13} />
                              Editar
                            </button>
                            {book.status !== 'published' ? (
                              <button
                                type="button"
                                onClick={() => updateEbookStatus(book.id, 'published')}
                                className="px-3 py-1.5 rounded-full bg-[#217346] text-white text-xs font-semibold cursor-pointer"
                              >
                                Publicar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => updateEbookStatus(book.id, 'unlisted')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold text-[#526575] dark:text-[#CBD5E1] cursor-pointer"
                              >
                                <EyeOff size={13} />
                                Retirar
                              </button>
                            )}
                            {book.status === 'draft' &&
                              (confirmDeleteId === book.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteDraftEbook(book.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2.5 py-1.5 rounded-full bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1.5 text-xs cursor-pointer"
                                  >
                                    Não
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(book.id)}
                                  aria-label="Eliminar rascunho"
                                  className="p-2 rounded-full border border-[#F7C6C2] dark:border-[#7F1D1D] text-[#B42318] dark:text-[#F87171] cursor-pointer"
                                >
                                  <Trash2 size={13} />
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Lista de Cartões Mobile */}
          <div className="md:hidden space-y-4">
            {filteredEbooks.map((book) => {
              const meta = EBOOK_STATUS_META[book.status];
              return (
                <div
                  key={book.id}
                  className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-5 space-y-4"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-14 aspect-[2/3] rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-[#EAF7FD] dark:bg-[#1C2C3B] overflow-hidden shrink-0">
                      {book.coverUrl && (
                        <img
                          src={book.coverUrl}
                          alt={book.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold" style={{ color: meta.color }}>
                        {meta.label} · {book.fileType.toUpperCase()}
                        {book.pageCount ? ` · ${book.pageCount} pág.` : ''}
                      </p>
                      <p className="text-base font-bold text-[#152635] dark:text-[#F1F5F9]">
                        {book.title}
                      </p>
                      <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                        {book.author} · {book.niche}
                      </p>
                      <p className="text-sm font-bold text-[#152635] dark:text-[#F1F5F9] tabular-nums">
                        {formatMZN(book.price)} · {book.salesCount} vendas
                      </p>
                      {cloudSyncedIds !== null && !STARTER_SAMPLE_IDS.has(book.id) && (
                        cloudSyncedIds.has(book.id) ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#217346] dark:text-[#4ADE80]">
                            <CloudCheck size={12} />
                            Ficheiro guardado no Firebase
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B54708] dark:text-[#FBBF24]">
                            <AlertTriangle size={12} />
                            Ficheiro por enviar para a nuvem
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#D6E1E9]/70 dark:border-[#243444] flex flex-wrap gap-2">
                    {cloudSyncedIds !== null &&
                      !STARTER_SAMPLE_IDS.has(book.id) &&
                      !cloudSyncedIds.has(book.id) && (
                        <button
                          type="button"
                          disabled={syncingBookId === book.id}
                          onClick={() => void handleSyncLegacyBookToCloud(book)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] text-xs font-semibold text-[#8A5700] dark:text-[#FCD34D] cursor-pointer disabled:opacity-60"
                        >
                          <CloudUpload size={13} />
                          {syncingBookId === book.id
                            ? 'A enviar...'
                            : 'Enviar ficheiro'}
                        </button>
                      )}
                    <Link
                      to={`/ler/${book.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#EAF7FD] dark:bg-[#006C98]/25 text-xs font-semibold text-[#006C98] dark:text-[#66C7F0]"
                    >
                      <BookOpen size={13} />
                      Pré-visualizar
                    </Link>
                    <button
                      type="button"
                      onClick={() => copySaleLink(book.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] cursor-pointer"
                    >
                      {copiedId === book.id ? <Check size={13} /> : <Copy size={13} />}
                      {copiedId === book.id ? 'Copiado' : 'Copiar link'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditEbook(book)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                    >
                      <Edit3 size={13} />
                      Editar
                    </button>
                    {book.status !== 'published' ? (
                      <button
                        type="button"
                        onClick={() => updateEbookStatus(book.id, 'published')}
                        className="px-3.5 py-2 rounded-full bg-[#217346] text-white text-xs font-semibold cursor-pointer"
                      >
                        Publicar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updateEbookStatus(book.id, 'unlisted')}
                        className="px-3.5 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                      >
                        Retirar da montra
                      </button>
                    )}
                    {book.status === 'draft' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDraftEbook(book.id);
                        }}
                        className="px-3.5 py-2 rounded-full border border-[#F7C6C2] dark:border-[#7F1D1D] text-xs font-semibold text-[#B42318] dark:text-[#F87171] cursor-pointer"
                      >
                        Eliminar rascunho
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
