import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  EyeOff,
  FileText,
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

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [description, setDescription] = useState('');
  const [niche, setNiche] = useState(niches[0] || 'Finanças Pessoais');
  const [newNicheInput, setNewNicheInput] = useState('');
  const [price, setPrice] = useState('450');
  const [currency, setCurrency] = useState<'MZN'>(CURRENCY);
  const [status, setStatus] = useState<EbookStatus>('draft');
  const [coverUrl, setCoverUrl] = useState('');
  const [coverPreview, setCoverPreview] = useState('');
  const [coverProgress, setCoverProgress] = useState<number | null>(null);
  const [filePath, setFilePath] = useState('');
  const [fileType, setFileType] = useState<EbookFileType>('pdf');
  const [fileProgress, setFileProgress] = useState<number | null>(null);
  const [fileResultMsg, setFileResultMsg] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [savingEbook, setSavingEbook] = useState(false);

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
    setTitle('');
    setAuthor('');
    setDescription('');
    setNiche(niches[0] || 'Finanças Pessoais');
    setPrice('450');
    setCurrency(CURRENCY);
    setStatus('draft');
    setCoverUrl('');
    setCoverPreview('');
    setCoverProgress(null);
    setFilePath('');
    setFileType('pdf');
    setFileProgress(null);
    setFileResultMsg(null);
    setStorageWarning(null);
  }

  function startEditEbook(book: Ebook) {
    setEditingId(book.id);
    setTitle(book.title);
    setAuthor(book.author);
    setDescription(book.description);
    setNiche(book.niche);
    setPrice(String(book.price));
    setCurrency(book.currency);
    setStatus(book.status);
    setCoverUrl(book.coverUrl);
    setCoverPreview(book.coverUrl);
    setFilePath(book.filePath);
    setFileType(book.fileType);
    setFileResultMsg(
      `Ficheiro actual: ${book.filePath} (${book.fileType.toUpperCase()})`
    );
    setStorageWarning(null);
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
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      onFeedback({
        type: 'error',
        text: 'Formato de capa inválido. Usa apenas imagens JPG ou PNG.',
      });
      return;
    }

    const previewReader = new FileReader();
    previewReader.onload = () => setCoverPreview(String(previewReader.result));
    previewReader.readAsDataURL(file);

    const targetId = editingId || slugifyEbookId(title || 'capa');
    setCoverProgress(5);
    const res = await uploadCoverWithFallback(targetId, file, setCoverProgress);
    setCoverUrl(res.coverUrl);
    setCoverPreview(res.coverUrl);
    setCoverProgress(100);

    if (res.usedFallback) {
      setStorageWarning(
        `Firebase Storage indisponível (${res.storageError}). A capa foi optimizada localmente em 2:3 para poder ser guardada no catálogo.`
      );
    }
  }

  async function handleEbookFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileResultMsg(null);
    setStorageWarning(null);
    const targetId = editingId || slugifyEbookId(title || file.name);
    setFileProgress(5);

    try {
      const res = await uploadPrivateEbookFile(targetId, file, setFileProgress);
      setFilePath(res.filePath);
      setFileType(res.fileType);

      if (res.storageUploaded) {
        setFileResultMsg(
          `Ficheiro ${res.fileType.toUpperCase()} validado (${(
            file.size /
            (1024 * 1024)
          ).toFixed(2)} MB) e guardado em armazenamento privado: ${res.filePath}`
        );
      } else {
        setFileResultMsg(
          `Ficheiro ${res.fileType.toUpperCase()} validado localmente (${(
            file.size /
            (1024 * 1024)
          ).toFixed(2)} MB). Caminho privado atribuído: ${res.filePath}`
        );
        setStorageWarning(
          `Não foi possível enviar o ficheiro para o Firebase Storage (${res.storageWarning}).`
        );
      }
    } catch (err) {
      setFileProgress(null);
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao validar ficheiro.',
      });
    }
  }

  async function handleSaveEbook(e: React.FormEvent) {
    e.preventDefault();

    const parsedPrice = Number(price);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      onFeedback({ type: 'error', text: 'Indica um preço válido em MZN.' });
      return;
    }
    if (description.trim().length < 10) {
      onFeedback({
        type: 'error',
        text: 'A descrição deve ter pelo menos 10 caracteres.',
      });
      return;
    }

    const idToUse = editingId || slugifyEbookId(title);
    const existing = editingId
      ? ebooks.find((b) => b.id === editingId)
      : undefined;

    const payload: Omit<Ebook, 'id'> = {
      sellerId: existing?.sellerId || sellerUid || 'pagefy-admin',
      title: title.trim(),
      author: author.trim(),
      description: description.trim(),
      niche: niche.trim(),
      price: parsedPrice,
      currency,
      coverUrl: coverUrl.trim(),
      filePath: filePath.trim() || `ebooks_files/${idToUse}/conteudo.${fileType}`,
      fileType,
      status,
      salesCount: existing?.salesCount ?? 0,
      ratingAvg: existing?.ratingAvg ?? 0,
      ratingCount: existing?.ratingCount ?? 0,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };

    setSavingEbook(true);
    try {
      await saveEbook(idToUse, payload, Boolean(editingId));
      onFeedback({
        type: 'success',
        text: editingId
          ? 'E-book actualizado com sucesso.'
          : 'E-book criado e guardado no Firestore.',
      });
      resetForm();
      onSwitchMode('ebooks-list');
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
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Silencioso
    }
  }

  if (mode === 'ebooks-new') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
              {editingId ? 'Editar e-book' : 'Novo e-book'}
            </h1>
            <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
              Carrega a capa 2:3, define o preço em MZN e associa o ficheiro PDF ou EPUB privado.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetForm();
              onSwitchMode('ebooks-list');
            }}
            className="px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] hover:border-[#25A7E0] cursor-pointer self-start sm:self-auto"
          >
            Voltar à lista
          </button>
        </div>

        <form
          onSubmit={handleSaveEbook}
          className="rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9] dark:border-[#243444] shadow-sm p-6 space-y-6"
        >
          {storageWarning && (
            <div className="p-4 rounded-2xl bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] text-xs text-[#8A5700] dark:text-[#FCD34D] leading-relaxed">
              <strong>Nota sobre Firebase Storage:</strong> {storageWarning}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#152635] dark:text-[#F1F5F9] mb-1.5">
                    Título do e-book
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex.: Guia Prático de Finanças"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#152635] dark:text-[#F1F5F9] mb-1.5">
                    Autor
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="Ex.: Mateus Chissano"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#152635] dark:text-[#F1F5F9] mb-1.5">
                  Descrição
                </label>
                <textarea
                  required
                  minLength={10}
                  maxLength={4000}
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Descreve o que o leitor vai aprender neste e-book..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#152635] dark:text-[#F1F5F9] mb-1.5">
                    Nicho
                  </label>
                  <select
                    value={niche}
                    onChange={(e) => setNiche(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                  >
                    {niches.map((n) => (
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
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#0D1720] text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomNiche}
                      className="px-3 py-1.5 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/25 text-[#006C98] dark:text-[#66C7F0] text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#152635] dark:text-[#F1F5F9] mb-1.5">
                    Preço ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] tabular-nums focus:outline-none focus:border-[#006C98]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#152635] dark:text-[#F1F5F9] mb-1.5">
                    Estado na montra
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as EbookStatus)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                  >
                    <option value="draft">Rascunho</option>
                    <option value="published">Publicado</option>
                    <option value="unlisted">Retirado da montra</option>
                  </select>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#F5F8FB] dark:bg-[#0D1720] border border-[#D6E1E9] dark:border-[#243444] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] inline-flex items-center gap-1.5">
                      <Lock size={14} color="#25A7E0" />
                      Ficheiro do e-book (PDF ou EPUB — armazenamento privado)
                    </p>
                    <p className="text-xs text-[#526575] dark:text-[#94A3B8] mt-0.5">
                      Guardado sem URL público. Entregue apenas a contas com acesso activo.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-xs font-semibold cursor-pointer">
                    <Upload size={14} />
                    Carregar PDF / EPUB
                    <input
                      type="file"
                      accept=".pdf,.epub,application/pdf,application/epub+zip"
                      onChange={handleEbookFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {fileProgress !== null && (
                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-[#D6E1E9] dark:bg-[#243444] overflow-hidden">
                      <div
                        className="h-full bg-[#25A7E0] transition-all"
                        style={{ width: `${fileProgress}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#526575] dark:text-[#94A3B8] tabular-nums">
                      Progresso do envio: {fileProgress}%
                    </p>
                  </div>
                )}

                {fileResultMsg && (
                  <p className="text-xs text-[#217346] dark:text-[#4ADE80] font-medium break-all">
                    {fileResultMsg}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#526575] dark:text-[#94A3B8] mb-1">
                      Caminho privado do ficheiro
                    </label>
                    <input
                      type="text"
                      value={filePath}
                      onChange={(e) => setFilePath(e.target.value)}
                      placeholder="ebooks_files/meu-ebook/ficheiro.pdf"
                      className="w-full px-3 py-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#526575] dark:text-[#94A3B8] mb-1">
                      Formato
                    </label>
                    <select
                      value={fileType}
                      onChange={(e) => setFileType(e.target.value as EbookFileType)}
                      className="w-full px-3 py-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] text-xs"
                    >
                      <option value="pdf">PDF</option>
                      <option value="epub">EPUB</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-3">
              <label className="block text-sm font-medium text-[#152635] dark:text-[#F1F5F9]">
                Capa do e-book
              </label>
              <p className="text-xs text-[#006C98] dark:text-[#66C7F0] bg-[#EAF7FD] dark:bg-[#006C98]/20 border border-[#25A7E0]/30 rounded-xl px-3 py-2">
                Dimensão recomendada: 1.600 × 2.400 px, proporção 2:3 (JPG ou PNG)
              </p>

              <div className="w-44 aspect-[2/3] rounded-2xl border border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] overflow-hidden flex items-center justify-center">
                {coverPreview ? (
                  <img
                    src={coverPreview}
                    alt="Pré-visualização da capa"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center p-4 text-xs text-[#526575] dark:text-[#94A3B8]">
                    <FileText size={24} className="mx-auto mb-2 opacity-60" />
                    Sem capa seleccionada
                  </div>
                )}
              </div>

              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#0D1720] hover:bg-[#F5F8FB] text-xs font-semibold cursor-pointer">
                <Upload size={14} />
                Carregar JPG ou PNG
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
              </label>

              {coverProgress !== null && coverProgress < 100 && (
                <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                  A carregar capa: {coverProgress}%
                </p>
              )}

              <div>
                <label className="block text-xs font-medium text-[#526575] dark:text-[#94A3B8] mb-1">
                  Ou URL público da capa
                </label>
                <input
                  type="text"
                  value={coverUrl}
                  onChange={(e) => {
                    setCoverUrl(e.target.value);
                    setCoverPreview(e.target.value);
                  }}
                  placeholder="https://... ou /src/assets/..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#0D1720] text-xs"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={savingEbook}
              className="px-6 py-2.5 rounded-full bg-[#006C98] hover:bg-[#005676] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {savingEbook
                ? 'A guardar...'
                : editingId
                  ? 'Guardar alterações'
                  : status === 'draft'
                    ? 'Guardar rascunho'
                    : 'Guardar e publicar'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-5 py-2.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-sm font-semibold text-[#526575] dark:text-[#CBD5E1] cursor-pointer"
              >
                Limpar formulário
              </button>
            )}
          </div>
        </form>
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
            Gere títulos, links de venda directos (/v/...) e visibilidade na montra.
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

      {/* Pesquisa e filtros em pílula */}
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
                              </p>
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
                          <div className="flex items-center justify-end gap-2">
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
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#D6E1E9]/70 dark:border-[#243444] flex flex-wrap gap-2">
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
