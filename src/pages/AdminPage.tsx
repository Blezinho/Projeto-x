import React, { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { ADMIN_EMAIL, CURRENCY } from '../config';
import { useAuth } from '../contexts/AuthContext';
import {
  draftStarterEbooks,
  removeStarterEbooks,
  seedStarterEbooksIfEmpty,
} from '../data/seedCatalog';
import {
  cancelOrderByAdmin,
  confirmOrderPaymentByAdmin,
  createWhatsAppOrderByAdmin,
  deleteDraftEbook,
  grantManualEntitlementByAdmin,
  invalidateActivationLinkByAdmin,
  regenerateActivationLinkByAdmin,
  restoreEntitlementByAdmin,
  revokeEntitlementByAdmin,
  saveEbook,
  slugifyEbookId,
  subscribeAllEbooks,
  subscribeAllEntitlements,
  subscribeAllOrders,
  subscribeAllUsers,
  updateEbookStatus,
  uploadCoverWithFallback,
  uploadPrivateEbookFile,
} from '../lib/admin';
import {
  confirmRefundByAdmin,
  rejectRefundByAdmin,
  subscribeAllRefunds,
} from '../lib/refunds';
import { buildActivationWhatsAppUrl } from '../lib/whatsapp';
import {
  EBOOK_STATUS_META,
  Ebook,
  EbookFileType,
  EbookStatus,
  ENTITLEMENT_STATUS_META,
  Entitlement,
  formatDateMZ,
  formatMZN,
  Order,
  ORDER_STATUS_META,
  OrderStatus,
  PaymentMethod,
  Refund,
  UserProfile,
} from '../types';

type AdminTab = 'ebooks' | 'vendas' | 'acessos' | 'devolucoes';

const DEFAULT_NICHES = [
  'Finanças Pessoais',
  'Empreendedorismo',
  'Gastronomia',
  'Tecnologia',
  'Desenvolvimento Pessoal',
  'Educação',
  'Marketing Digital',
];

export function AdminPage() {
  const {
    firebaseUser,
    loading: authLoading,
    isAdmin,
    isAdminEmailUnverified,
    resendVerificationEmail,
    signInWithGoogle,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('ebooks');
  const [ebooks, setEbooks] = useState<Ebook[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [entitlements, setEntitlements] = useState<Entitlement[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

  // ---------------------- E-books State ----------------------
  const [niches, setNiches] = useState<string[]>(DEFAULT_NICHES);
  const [newNicheInput, setNewNicheInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [description, setDescription] = useState('');
  const [niche, setNiche] = useState(DEFAULT_NICHES[0]);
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
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // ---------------------- Vendas State ----------------------
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [showNewWaOrder, setShowNewWaOrder] = useState(false);
  const [waEbookId, setWaEbookId] = useState('');
  const [waPhone, setWaPhone] = useState('');
  const [waPrice, setWaPrice] = useState('');
  const [creatingWaOrder, setCreatingWaOrder] = useState(false);

  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('mpesa');
  const [payAmount, setPayAmount] = useState('');
  const [payReference, setPayReference] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  // ---------------------- Acessos State ----------------------
  const [accessSearch, setAccessSearch] = useState('');
  const [showGrantForm, setShowGrantForm] = useState(false);
  const [grantUserId, setGrantUserId] = useState('');
  const [grantEbookId, setGrantEbookId] = useState('');
  const [grantReason, setGrantReason] = useState('');
  const [submittingGrant, setSubmittingGrant] = useState(false);

  const [actionEntId, setActionEntId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<'revoke' | 'restore'>('revoke');
  const [actionReason, setActionReason] = useState('');
  const [submittingEntAction, setSubmittingEntAction] = useState(false);

  // ---------------------- Devoluções State ----------------------
  const [confirmingRefundId, setConfirmingRefundId] = useState<string | null>(null);
  const [refundRefInput, setRefundRefInput] = useState('');
  const [submittingRefundAction, setSubmittingRefundAction] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    const unsubE = subscribeAllEbooks((list) => {
      setEbooks(list);
      const listNiches = list.map((b) => b.niche).filter(Boolean);
      setNiches((prev) => Array.from(new Set([...prev, ...listNiches])));
    });
    const unsubO = subscribeAllOrders(setOrders);
    const unsubEnt = subscribeAllEntitlements(setEntitlements);
    const unsubRef = subscribeAllRefunds(setRefunds);
    const unsubU = subscribeAllUsers(setUsers);
    return () => {
      unsubE();
      unsubO();
      unsubEnt();
      unsubRef();
      unsubU();
    };
  }, [isAdmin]);

  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const ebookMap = useMemo(() => {
    const map = new Map<string, Ebook>();
    ebooks.forEach((b) => map.set(b.id, b));
    return map;
  }, [ebooks]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) {
        return false;
      }
      if (!q) return true;
      const client = o.userId ? userMap.get(o.userId) : undefined;
      return (
        o.code.toLowerCase().includes(q) ||
        o.ebookTitle.toLowerCase().includes(q) ||
        (o.buyerPhone && o.buyerPhone.toLowerCase().includes(q)) ||
        (client &&
          (client.name.toLowerCase().includes(q) ||
            client.email.toLowerCase().includes(q)))
      );
    });
  }, [orders, orderSearch, orderStatusFilter, userMap]);

  const filteredEntitlements = useMemo(() => {
    const q = accessSearch.trim().toLowerCase();
    return entitlements.filter((ent) => {
      if (!q) return true;
      const user = userMap.get(ent.userId);
      const book = ebookMap.get(ent.ebookId);
      return (
        (user &&
          (user.name.toLowerCase().includes(q) ||
            user.email.toLowerCase().includes(q) ||
            (user.phone && user.phone.toLowerCase().includes(q)))) ||
        (book && book.title.toLowerCase().includes(q)) ||
        ent.userId.toLowerCase().includes(q) ||
        ent.ebookId.toLowerCase().includes(q)
      );
    });
  }, [entitlements, accessSearch, userMap, ebookMap]);

  if (authLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="bg-white rounded-2xl border border-[#D6E1E9] p-8 animate-pulse h-48" />
      </div>
    );
  }

  if (isAdminEmailUnverified) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14">
        <div className="bg-white rounded-2xl border border-[#D6E1E9] shadow-sm p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#FEF7E6] border border-[#F2D299] flex items-center justify-center mx-auto">
            <ShieldAlert size={22} color="#8A5700" />
          </div>
          <h1 className="text-xl font-bold text-[#152635]">
            Verifica o email de administrador
          </h1>
          <p className="text-sm text-[#526575] leading-relaxed">
            Iniciaste sessão com <strong>{ADMIN_EMAIL}</strong>, mas o email ainda não foi verificado no Firebase. Para proteger o painel administrativo, confirma o link enviado para o teu email ou entra directamente com a conta Google.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="px-4 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold cursor-pointer"
            >
              Entrar com Google
            </button>
            <button
              type="button"
              onClick={async () => {
                await resendVerificationEmail();
                setFeedback({
                  type: 'success',
                  text: 'Email de verificação reenviado. Verifica a tua caixa de entrada.',
                });
              }}
              className="px-4 py-2.5 rounded-lg border border-[#D6E1E9] text-[#152635] hover:bg-[#F5F8FB] text-sm font-semibold cursor-pointer"
            >
              Reenviar verificação
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !isAdmin) {
    return <Navigate to="/" replace />;
  }

  // ---------------------- E-book Handlers ----------------------
  function resetEbookForm() {
    setEditingId(null);
    setTitle('');
    setAuthor('');
    setDescription('');
    setNiche(niches[0] || DEFAULT_NICHES[0]);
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
    setFileResultMsg(`Ficheiro actual: ${book.filePath} (${book.fileType.toUpperCase()})`);
    setStorageWarning(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleAddNiche() {
    const trimmed = newNicheInput.trim();
    if (!trimmed) return;
    if (!niches.includes(trimmed)) {
      setNiches((prev) => [...prev, trimmed]);
    }
    setNiche(trimmed);
    setNewNicheInput('');
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setFeedback({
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
          `Não foi possível enviar o ficheiro para o Firebase Storage (${res.storageWarning}). Verifica na Consola Firebase se o Storage está activado (pode exigir plano Blaze dependendo da região) ou usa um bucket externo para a entrega via /api na Etapa 4.`
        );
      }
    } catch (err) {
      setFileProgress(null);
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao validar ficheiro.',
      });
    }
  }

  async function handleSaveEbook(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const parsedPrice = Number(price);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setFeedback({ type: 'error', text: 'Indica um preço válido em MZN.' });
      return;
    }
    if (description.trim().length < 10) {
      setFeedback({
        type: 'error',
        text: 'A descrição deve ter pelo menos 10 caracteres.',
      });
      return;
    }

    const idToUse = editingId || slugifyEbookId(title);
    const existing = editingId ? ebookMap.get(editingId) : undefined;

    const payload: Omit<Ebook, 'id'> = {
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
      setFeedback({
        type: 'success',
        text: editingId
          ? 'E-book actualizado com sucesso.'
          : 'E-book criado e guardado no Firestore.',
      });
      resetEbookForm();
    } catch (err) {
      setFeedback({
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

  async function copyText(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Silencioso
    }
  }

  // ---------------------- Vendas Handlers ----------------------
  async function handleCreateWaOrder(e: React.FormEvent) {
    e.preventDefault();
    const book = ebookMap.get(waEbookId);
    if (!book) {
      setFeedback({ type: 'error', text: 'Selecciona um e-book válido.' });
      return;
    }
    const priceNum = Number(waPrice || book.price);
    setCreatingWaOrder(true);
    try {
      const created = await createWhatsAppOrderByAdmin({
        ebook: book,
        buyerPhone: waPhone,
        agreedPrice: priceNum,
      });
      setFeedback({
        type: 'success',
        text: `Pedido WhatsApp ${created.code} criado. Confirma o pagamento quando receberes o comprovativo.`,
      });
      setShowNewWaOrder(false);
      setWaPhone('');
      setWaPrice('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao criar pedido.',
      });
    } finally {
      setCreatingWaOrder(false);
    }
  }

  async function handleConfirmPayment(order: Order) {
    if (!payReference.trim()) {
      setFeedback({
        type: 'error',
        text: 'Indica a referência da transacção M-Pesa ou e-Mola.',
      });
      return;
    }
    setSubmittingPay(true);
    try {
      const res = await confirmOrderPaymentByAdmin({
        order,
        method: payMethod,
        amount: Number(payAmount || order.agreedPrice),
        reference: payReference,
        adminEmail: firebaseUser?.email || ADMIN_EMAIL,
      });
      setConfirmingOrderId(null);
      setPayReference('');
      setFeedback({
        type: 'success',
        text: res.activationToken
          ? `Pagamento confirmado (${order.code}). Link de activação de 48h gerado.`
          : `Pagamento confirmado (${order.code}). Acesso libertado na biblioteca do cliente.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao confirmar pagamento.',
      });
    } finally {
      setSubmittingPay(false);
    }
  }

  // ---------------------- Acessos Handlers ----------------------
  async function handleGrantManual(e: React.FormEvent) {
    e.preventDefault();
    if (!grantUserId || !grantEbookId || !grantReason.trim()) {
      setFeedback({
        type: 'error',
        text: 'Selecciona cliente, e-book e indica o motivo.',
      });
      return;
    }
    setSubmittingGrant(true);
    try {
      await grantManualEntitlementByAdmin({
        userId: grantUserId,
        ebookId: grantEbookId,
        reason: grantReason,
        adminEmail: firebaseUser?.email || ADMIN_EMAIL,
      });
      setShowGrantForm(false);
      setGrantReason('');
      setFeedback({
        type: 'success',
        text: 'Acesso concedido e registado no histórico.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao conceder acesso.',
      });
    } finally {
      setSubmittingGrant(false);
    }
  }

  async function handleEntitlementAction(ent: Entitlement) {
    if (!actionReason.trim()) {
      setFeedback({
        type: 'error',
        text: 'Indica o motivo para registar no histórico do acesso.',
      });
      return;
    }
    setSubmittingEntAction(true);
    try {
      if (actionType === 'revoke') {
        await revokeEntitlementByAdmin({
          entitlement: ent,
          reason: actionReason,
          adminEmail: firebaseUser?.email || ADMIN_EMAIL,
        });
        setFeedback({ type: 'success', text: 'Acesso revogado com sucesso.' });
      } else {
        await restoreEntitlementByAdmin({
          entitlement: ent,
          reason: actionReason,
          adminEmail: firebaseUser?.email || ADMIN_EMAIL,
        });
        setFeedback({
          type: 'success',
          text: 'Acesso restaurado sem reiniciar o prazo de garantia.',
        });
      }
      setActionEntId(null);
      setActionReason('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao actualizar acesso.',
      });
    } finally {
      setSubmittingEntAction(false);
    }
  }

  return (
    <div className="bg-[#F5F8FB] min-h-[calc(100vh-4rem)] py-8 sm:py-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Cabeçalho e separadores */}
        <div className="bg-white rounded-2xl border border-[#D6E1E9] shadow-xs p-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-[26px] sm:text-[32px] font-bold text-[#152635]">
                Painel do administrador
              </h1>
              <p className="text-sm text-[#526575] mt-1">
                Gere o catálogo de e-books, confirma pagamentos M-Pesa/e-Mola e controla acessos.
              </p>
            </div>

            <div className="flex items-center gap-1.5 p-1 bg-[#F5F8FB] border border-[#D6E1E9] rounded-xl overflow-x-auto">
              {(
                [
                  { id: 'ebooks', label: `E-books (${ebooks.length})` },
                  { id: 'vendas', label: `Vendas (${orders.length})` },
                  { id: 'acessos', label: `Acessos (${entitlements.length})` },
                  { id: 'devolucoes', label: `Devoluções (${refunds.length})` },
                ] as { id: AdminTab; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeTab === t.id
                      ? 'bg-[#006C98] text-white'
                      : 'text-[#526575] hover:text-[#152635]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`p-4 rounded-xl border text-sm flex items-start justify-between gap-3 ${
              feedback.type === 'success'
                ? 'bg-[#EBF7F0] border-[#B8DEC6] text-[#217346]'
                : feedback.type === 'warning'
                  ? 'bg-[#FEF7E6] border-[#F2D299] text-[#8A5700]'
                  : 'bg-[#FEF2F2] border-[#F7C6C2] text-[#B42318]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {feedback.type === 'success' ? (
                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {/* ==================== SEPARADOR 1: E-BOOKS ==================== */}
        {activeTab === 'ebooks' && (
          <div className="space-y-6">
            {/* Controlo rápido dos e-books de exemplo */}
            <div className="bg-white rounded-2xl border border-[#D6E1E9] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#152635]">
                  E-books de teste iniciais
                </p>
                <p className="text-xs text-[#526575] mt-0.5">
                  Usa os 3 exemplos para validar o fluxo de vendas ou passa-os a rascunho/remove quando cadastrares os teus.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await seedStarterEbooksIfEmpty(true);
                    setFeedback({
                      type: 'success',
                      text: 'Os 3 e-books de exemplo foram publicados no Firestore.',
                    });
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#EAF7FD] text-[#006C98] hover:bg-[#D6EEF9] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Publicar 3 exemplos
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await draftStarterEbooks();
                    setFeedback({
                      type: 'success',
                      text: 'Os e-books de exemplo passaram a rascunho.',
                    });
                  }}
                  className="px-3.5 py-2 rounded-lg border border-[#D6E1E9] text-[#152635] hover:bg-[#F5F8FB] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Passar exemplos a rascunho
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await removeStarterEbooks();
                    setFeedback({
                      type: 'success',
                      text: 'Os e-books de exemplo foram removidos do Firestore.',
                    });
                  }}
                  className="px-3.5 py-2 rounded-lg border border-[#F7C6C2] text-[#B42318] hover:bg-[#FEF2F2] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Remover exemplos
                </button>
              </div>
            </div>

            {/* Formulário de criação / edição */}
            <form
              onSubmit={handleSaveEbook}
              className="bg-white rounded-2xl border border-[#D6E1E9] shadow-xs p-6 space-y-6"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#D6E1E9] pb-4">
                <h2 className="text-lg font-bold text-[#152635]">
                  {editingId ? 'Editar e-book' : 'Novo e-book'}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetEbookForm}
                    className="text-sm font-semibold text-[#006C98] hover:underline cursor-pointer"
                  >
                    Cancelar edição
                  </button>
                )}
              </div>

              {storageWarning && (
                <div className="p-4 rounded-xl bg-[#FEF7E6] border border-[#F2D299] text-xs text-[#8A5700] leading-relaxed">
                  <strong>Nota sobre Firebase Storage:</strong> {storageWarning}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Campos principais */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-[#152635] mb-1.5">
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
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#798B99] text-sm text-[#152635] focus:outline-none focus:border-[#006C98]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#152635] mb-1.5">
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
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#798B99] text-sm text-[#152635] focus:outline-none focus:border-[#006C98]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#152635] mb-1.5">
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
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#798B99] text-sm text-[#152635] focus:outline-none focus:border-[#006C98]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-[#152635] mb-1.5">
                        Nicho
                      </label>
                      <select
                        value={niche}
                        onChange={(e) => setNiche(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#798B99] text-sm text-[#152635] bg-white focus:outline-none focus:border-[#006C98]"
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
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[#D6E1E9] text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddNiche}
                          className="px-2.5 py-1.5 rounded-lg bg-[#EAF7FD] text-[#006C98] text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Adicionar
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-[#152635] mb-1.5">
                        Preço ({currency})
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#798B99] text-sm text-[#152635] tabular-nums focus:outline-none focus:border-[#006C98]"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-[#152635] mb-1.5">
                        Estado na montra
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as EbookStatus)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#798B99] text-sm text-[#152635] bg-white focus:outline-none focus:border-[#006C98]"
                      >
                        <option value="draft">Rascunho</option>
                        <option value="published">Publicado</option>
                        <option value="unlisted">Retirado da montra</option>
                      </select>
                    </div>
                  </div>

                  {/* Upload do ficheiro PDF/EPUB */}
                  <div className="p-4 rounded-xl bg-[#F5F8FB] border border-[#D6E1E9] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#152635] inline-flex items-center gap-1.5">
                          <Lock size={14} color="#006C98" />
                          Ficheiro do e-book (PDF ou EPUB — armazenamento privado)
                        </p>
                        <p className="text-xs text-[#526575] mt-0.5">
                          Guardado sem URL público. Entregue apenas a utilizadores com acesso activo.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-xs font-semibold cursor-pointer">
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
                        <div className="h-2 rounded-full bg-[#D6E1E9] overflow-hidden">
                          <div
                            className="h-full bg-[#25A7E0] transition-all"
                            style={{ width: `${fileProgress}%` }}
                          />
                        </div>
                        <p className="text-xs text-[#526575] tabular-nums">
                          Progresso do envio: {fileProgress}%
                        </p>
                      </div>
                    )}

                    {fileResultMsg && (
                      <p className="text-xs text-[#217346] font-medium break-all">
                        {fileResultMsg}
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#526575] mb-1">
                          Caminho privado do ficheiro
                        </label>
                        <input
                          type="text"
                          value={filePath}
                          onChange={(e) => setFilePath(e.target.value)}
                          placeholder="ebooks_files/meu-ebook/ficheiro.pdf"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#D6E1E9] bg-white text-xs text-[#152635]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#526575] mb-1">
                          Formato
                        </label>
                        <select
                          value={fileType}
                          onChange={(e) => setFileType(e.target.value as EbookFileType)}
                          className="w-full px-3 py-1.5 rounded-lg border border-[#D6E1E9] bg-white text-xs text-[#152635]"
                        >
                          <option value="pdf">PDF</option>
                          <option value="epub">EPUB</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Capa 2:3 */}
                <div className="lg:col-span-4 space-y-3">
                  <label className="block text-sm font-medium text-[#152635]">
                    Capa do e-book
                  </label>
                  <p className="text-xs text-[#006C98] bg-[#EAF7FD] border border-[#25A7E0]/30 rounded-lg px-3 py-2">
                    Dimensão recomendada: 1.600 × 2.400 px, proporção 2:3 (JPG ou PNG)
                  </p>

                  <div className="w-44 aspect-[2/3] rounded-xl border border-[#D6E1E9] bg-[#F5F8FB] overflow-hidden flex items-center justify-center">
                    {coverPreview ? (
                      <img
                        src={coverPreview}
                        alt="Pré-visualização da capa"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center p-4 text-xs text-[#526575]">
                        <FileText size={24} color="#798B99" className="mx-auto mb-2" />
                        Sem capa seleccionada
                      </div>
                    )}
                  </div>

                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D6E1E9] bg-white hover:bg-[#F5F8FB] text-xs font-semibold text-[#152635] cursor-pointer">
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
                    <p className="text-xs text-[#526575]">
                      A carregar capa: {coverProgress}%
                    </p>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#526575] mb-1">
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
                      className="w-full px-3 py-1.5 rounded-lg border border-[#D6E1E9] text-xs text-[#152635]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={savingEbook}
                  className="px-6 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {savingEbook
                    ? 'A guardar...'
                    : editingId
                      ? 'Guardar alterações'
                      : status === 'draft'
                        ? 'Guardar rascunho'
                        : 'Guardar e publicar'}
                </button>
              </div>
            </form>

            {/* Lista de e-books do administrador */}
            <div className="bg-white rounded-2xl border border-[#D6E1E9] shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-[#D6E1E9]">
                <h2 className="text-lg font-bold text-[#152635]">
                  Catálogo de e-books ({ebooks.length})
                </h2>
              </div>

              {ebooks.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#526575]">
                  Nenhum e-book registado no Firestore. Cria um novo acima ou publica os 3 e-books de exemplo para testar.
                </div>
              ) : (
                <div className="divide-y divide-[#D6E1E9]">
                  {ebooks.map((book) => {
                    const meta = EBOOK_STATUS_META[book.status];
                    return (
                      <div
                        key={book.id}
                        className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          <div className="w-14 aspect-[2/3] rounded-lg border border-[#D6E1E9] bg-[#EAF7FD] overflow-hidden shrink-0">
                            {book.coverUrl && (
                              <img
                                src={book.coverUrl}
                                alt={book.title}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                style={{
                                  color: meta.color,
                                  backgroundColor: meta.bg,
                                  borderColor: meta.border,
                                }}
                                className="px-2.5 py-0.5 rounded-md border text-xs font-semibold"
                              >
                                {meta.label}
                              </span>
                              <span className="text-xs text-[#526575]">
                                {book.niche} · {book.fileType.toUpperCase()} · {book.salesCount} vendas
                              </span>
                            </div>
                            <p className="font-bold text-base text-[#152635] truncate">
                              {book.title}
                            </p>
                            <p className="text-xs text-[#526575]">
                              {book.author} · <strong className="text-[#152635] tabular-nums">{formatMZN(book.price)}</strong> · Link: <code>/v/{book.id}</code>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => copySaleLink(book.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D6E1E9] text-xs font-semibold text-[#006C98] hover:bg-[#EAF7FD] cursor-pointer"
                          >
                            {copiedId === book.id ? <Check size={13} /> : <Copy size={13} />}
                            {copiedId === book.id ? 'Copiado' : 'Copiar link de venda'}
                          </button>

                          <button
                            type="button"
                            onClick={() => startEditEbook(book)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D6E1E9] text-xs font-semibold text-[#152635] hover:bg-[#F5F8FB] cursor-pointer"
                          >
                            <Edit3 size={13} />
                            Editar
                          </button>

                          {book.status !== 'published' ? (
                            <button
                              type="button"
                              onClick={() => updateEbookStatus(book.id, 'published')}
                              className="px-3 py-1.5 rounded-lg bg-[#217346] hover:bg-[#1a5c38] text-white text-xs font-semibold cursor-pointer"
                            >
                              Publicar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => updateEbookStatus(book.id, 'unlisted')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D6E1E9] text-xs font-semibold text-[#526575] hover:bg-[#F5F8FB] cursor-pointer"
                            >
                              <EyeOff size={13} />
                              Retirar da montra
                            </button>
                          )}

                          {book.status === 'draft' && (
                            confirmDeleteId === book.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteDraftEbook(book.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 text-xs text-[#526575] cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(book.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#F7C6C2] text-xs font-semibold text-[#B42318] hover:bg-[#FEF2F2] cursor-pointer"
                              >
                                <Trash2 size={13} />
                                Eliminar
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== SEPARADOR 2: VENDAS ==================== */}
        {activeTab === 'vendas' && (
          <div className="space-y-6">
            {/* Barra de pesquisa, filtro e botão novo pedido WhatsApp */}
            <div className="bg-white rounded-2xl border border-[#D6E1E9] p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-col sm:flex-row gap-3 flex-1">
                  <div className="relative flex-1 max-w-md">
                    <Search
                      size={17}
                      color="#798B99"
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      type="search"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Pesquisar por código PGF-, cliente ou telefone..."
                      className="w-full pl-10 pr-4 py-2 rounded-lg border border-[#798B99] text-sm"
                    />
                  </div>
                  <select
                    value={orderStatusFilter}
                    onChange={(e) =>
                      setOrderStatusFilter(e.target.value as 'all' | OrderStatus)
                    }
                    className="px-3.5 py-2 rounded-lg border border-[#798B99] text-sm bg-white"
                  >
                    <option value="all">Todos os estados</option>
                    <option value="pending">A aguardar pagamento</option>
                    <option value="confirmed">Pagamento confirmado</option>
                    <option value="cancelled">Cancelado</option>
                    <option value="refunded">Reembolsado</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowNewWaOrder((v) => !v);
                    if (!waEbookId && ebooks[0]) {
                      setWaEbookId(ebooks[0].id);
                      setWaPrice(String(ebooks[0].price));
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus size={16} />
                  Novo pedido WhatsApp (sem conta)
                </button>
              </div>

              {showNewWaOrder && (
                <form
                  onSubmit={handleCreateWaOrder}
                  className="p-4 rounded-xl bg-[#F5F8FB] border border-[#D6E1E9] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
                >
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#152635] mb-1">
                      E-book
                    </label>
                    <select
                      required
                      value={waEbookId}
                      onChange={(e) => {
                        setWaEbookId(e.target.value);
                        const found = ebookMap.get(e.target.value);
                        if (found) setWaPrice(String(found.price));
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm"
                    >
                      <option value="">Selecciona um e-book...</option>
                      {ebooks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({formatMZN(b.price)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#152635] mb-1">
                      Telefone WhatsApp do comprador
                    </label>
                    <input
                      type="tel"
                      required
                      value={waPhone}
                      onChange={(e) => setWaPhone(e.target.value)}
                      placeholder="258841234567"
                      className="w-full px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#152635] mb-1">
                      Preço acordado (MZN)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        required
                        min={0}
                        value={waPrice}
                        onChange={(e) => setWaPrice(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm tabular-nums"
                      />
                      <button
                        type="submit"
                        disabled={creatingWaOrder}
                        className="px-4 py-2 rounded-lg bg-[#006C98] text-white text-sm font-semibold shrink-0 cursor-pointer"
                      >
                        Criar
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* Lista de pedidos */}
            <div className="space-y-4">
              {filteredOrders.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#D6E1E9] p-10 text-center text-sm text-[#526575]">
                  Nenhum pedido encontrado com os filtros actuais.
                </div>
              ) : (
                filteredOrders.map((order) => {
                  const meta = ORDER_STATUS_META[order.status];
                  const client = order.userId ? userMap.get(order.userId) : undefined;
                  const activationUrl = order.activationToken
                    ? `${window.location.origin}/activar/${order.activationToken}`
                    : '';

                  return (
                    <div
                      key={order.id}
                      className="bg-white rounded-2xl border border-[#D6E1E9] shadow-xs p-5 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#526575]">
                            <span className="font-bold text-[#152635] tabular-nums">
                              {order.code}
                            </span>
                            <span>·</span>
                            <span>{formatDateMZ(order.createdAt)}</span>
                            <span>·</span>
                            <span>
                              {order.origin === 'marketplace'
                                ? 'Marketplace'
                                : 'WhatsApp (sem conta)'}
                            </span>
                          </div>
                          <p className="text-base font-bold text-[#152635]">
                            {order.ebookTitle}
                          </p>
                          <p className="text-xs text-[#526575]">
                            Cliente:{' '}
                            {client ? (
                              <strong className="text-[#152635]">
                                {client.name} ({client.email})
                              </strong>
                            ) : order.userId ? (
                              <span>UID {order.userId}</span>
                            ) : (
                              <span>Sem conta ainda</span>
                            )}
                            {order.buyerPhone && ` · Tel: ${order.buyerPhone}`}
                          </p>
                        </div>

                        <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                          <span
                            style={{
                              color: meta.color,
                              backgroundColor: meta.bg,
                              borderColor: meta.border,
                            }}
                            className="px-3 py-1 rounded-lg border text-xs font-semibold"
                          >
                            {meta.label}
                          </span>
                          <span className="text-sm font-bold text-[#152635] tabular-nums">
                            {formatMZN(order.agreedPrice)}
                          </span>
                        </div>
                      </div>

                      {order.payment && (
                        <p className="text-xs text-[#217346] bg-[#EBF7F0] border border-[#B8DEC6] rounded-lg px-3 py-2">
                          Pago via{' '}
                          <strong>
                            {order.payment.method === 'mpesa' ? 'M-Pesa' : 'e-Mola'}
                          </strong>{' '}
                          ({formatMZN(order.payment.amount)}) · Ref:{' '}
                          <strong>{order.payment.reference}</strong> ·{' '}
                          {formatDateMZ(order.payment.confirmedAt)}
                        </p>
                      )}

                      {/* Acções para pedidos pendentes */}
                      {order.status === 'pending' && (
                        <div className="pt-3 border-t border-[#D6E1E9] space-y-3">
                          {confirmingOrderId === order.id ? (
                            <div className="p-4 rounded-xl bg-[#F5F8FB] border border-[#D6E1E9] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                              <div>
                                <label className="block text-xs font-medium text-[#152635] mb-1">
                                  Método
                                </label>
                                <select
                                  value={payMethod}
                                  onChange={(e) =>
                                    setPayMethod(e.target.value as PaymentMethod)
                                  }
                                  className="w-full px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm"
                                >
                                  <option value="mpesa">M-Pesa</option>
                                  <option value="emola">e-Mola</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-[#152635] mb-1">
                                  Valor recebido (MZN)
                                </label>
                                <input
                                  type="number"
                                  value={payAmount}
                                  onChange={(e) => setPayAmount(e.target.value)}
                                  className="w-full px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-[#152635] mb-1">
                                  Referência da transacção
                                </label>
                                <input
                                  type="text"
                                  value={payReference}
                                  onChange={(e) => setPayReference(e.target.value)}
                                  placeholder="Ex.: MP261127.1422..."
                                  className="w-full px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm"
                                />
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={submittingPay}
                                  onClick={() => handleConfirmPayment(order)}
                                  className="flex-1 px-3 py-2 rounded-lg bg-[#217346] hover:bg-[#1a5c38] text-white text-xs font-semibold cursor-pointer"
                                >
                                  {submittingPay ? 'A confirmar...' : 'Confirmar e libertar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmingOrderId(null)}
                                  className="px-3 py-2 rounded-lg border border-[#D6E1E9] bg-white text-xs font-semibold cursor-pointer"
                                >
                                  Fechar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmingOrderId(order.id);
                                  setPayAmount(String(order.agreedPrice));
                                  setPayReference('');
                                }}
                                className="px-4 py-2 rounded-lg bg-[#217346] hover:bg-[#1a5c38] text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirmar pagamento
                              </button>
                              <button
                                type="button"
                                onClick={() => cancelOrderByAdmin(order.id)}
                                className="px-4 py-2 rounded-lg border border-[#D6E1E9] text-xs font-semibold text-[#526575] hover:text-[#B42318] cursor-pointer"
                              >
                                Cancelar pedido
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Gestão de link de activação para compras WhatsApp sem conta */}
                      {order.status === 'confirmed' &&
                        order.origin === 'whatsapp_link' && (
                          <div className="pt-3 border-t border-[#D6E1E9] space-y-2">
                            {order.activationUsedAt ? (
                              <p className="text-xs text-[#217346] font-medium">
                                Link activado pelo comprador em{' '}
                                {formatDateMZ(order.activationUsedAt)}.
                              </p>
                            ) : order.activationToken ? (
                              <div className="p-3.5 rounded-xl bg-[#EAF7FD] border border-[#25A7E0]/40 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#006C98]">
                                  <span className="font-semibold inline-flex items-center gap-1.5">
                                    <KeyRound size={14} />
                                    Link de activação único (expira:{' '}
                                    {order.activationExpiresAt
                                      ? formatDateMZ(order.activationExpiresAt)
                                      : '48h'}
                                    )
                                  </span>
                                </div>
                                <p className="text-xs text-[#152635] break-all font-mono bg-white px-3 py-2 rounded-lg border border-[#D6E1E9]">
                                  {activationUrl}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => copyText(activationUrl, order.id)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#D6E1E9] text-xs font-semibold text-[#152635] cursor-pointer"
                                  >
                                    {copiedId === order.id ? (
                                      <Check size={13} />
                                    ) : (
                                      <Copy size={13} />
                                    )}
                                    {copiedId === order.id
                                      ? 'Copiado'
                                      : 'Copiar link'}
                                  </button>

                                  {order.buyerPhone && (
                                    <a
                                      href={buildActivationWhatsAppUrl({
                                        buyerPhone: order.buyerPhone,
                                        ebookTitle: order.ebookTitle,
                                        activationUrl,
                                      })}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#006C98] text-white text-xs font-semibold"
                                    >
                                      <MessageCircle size={13} />
                                      Enviar no WhatsApp do comprador
                                      <ExternalLink size={12} />
                                    </a>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => regenerateActivationLinkByAdmin(order)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#D6E1E9] text-xs font-semibold text-[#006C98] cursor-pointer"
                                  >
                                    <RefreshCw size={13} />
                                    Gerar novo
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => invalidateActivationLinkByAdmin(order)}
                                    className="px-3 py-1.5 rounded-lg bg-white border border-[#F7C6C2] text-xs font-semibold text-[#B42318] cursor-pointer"
                                  >
                                    Invalidar
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-xs text-[#8A5700]">
                                  Link de activação invalidado ou ausente.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => regenerateActivationLinkByAdmin(order)}
                                  className="px-3 py-1.5 rounded-lg bg-[#006C98] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Gerar novo link (48h)
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ==================== SEPARADOR 3: ACESSOS ==================== */}
        {activeTab === 'acessos' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#D6E1E9] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search
                    size={17}
                    color="#798B99"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    type="search"
                    value={accessSearch}
                    onChange={(e) => setAccessSearch(e.target.value)}
                    placeholder="Consultar por cliente (nome, email) ou e-book..."
                    className="w-full pl-10 pr-4 py-2 rounded-lg border border-[#798B99] text-sm"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowGrantForm((v) => !v)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Plus size={16} />
                  Conceder acesso manual
                </button>
              </div>

              {showGrantForm && (
                <form
                  onSubmit={handleGrantManual}
                  className="p-4 rounded-xl bg-[#F5F8FB] border border-[#D6E1E9] grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-medium text-[#152635] mb-1">
                      Cliente
                    </label>
                    <select
                      required
                      value={grantUserId}
                      onChange={(e) => setGrantUserId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm"
                    >
                      <option value="">Selecciona um cliente...</option>
                      {users.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.name} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#152635] mb-1">
                      E-book
                    </label>
                    <select
                      required
                      value={grantEbookId}
                      onChange={(e) => setGrantEbookId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm"
                    >
                      <option value="">Selecciona um e-book...</option>
                      {ebooks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#152635] mb-1">
                      Motivo
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={grantReason}
                        onChange={(e) => setGrantReason(e.target.value)}
                        placeholder="Ex.: Cortesia / migração"
                        className="w-full px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm"
                      />
                      <button
                        type="submit"
                        disabled={submittingGrant}
                        className="px-4 py-2 rounded-lg bg-[#006C98] text-white text-sm font-semibold shrink-0 cursor-pointer"
                      >
                        Conceder
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            <div className="space-y-4">
              {filteredEntitlements.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#D6E1E9] p-10 text-center text-sm text-[#526575]">
                  Nenhum registo de acesso encontrado.
                </div>
              ) : (
                filteredEntitlements.map((ent) => {
                  const user = userMap.get(ent.userId);
                  const book = ebookMap.get(ent.ebookId);
                  const meta = ENTITLEMENT_STATUS_META[ent.status];

                  return (
                    <div
                      key={ent.id}
                      className="bg-white rounded-2xl border border-[#D6E1E9] shadow-xs p-5 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-base font-bold text-[#152635]">
                            {book?.title || ent.ebookId}
                          </p>
                          <p className="text-sm text-[#526575]">
                            Leitor:{' '}
                            <strong className="text-[#152635]">
                              {user ? `${user.name} (${user.email})` : ent.userId}
                            </strong>
                          </p>
                          <p className="text-xs text-[#526575]">
                            Libertado em: {formatDateMZ(ent.grantedAt)} · Garantia até:{' '}
                            <strong className="text-[#152635]">
                              {formatDateMZ(ent.guaranteeEndsAt)}
                            </strong>
                          </p>
                        </div>

                        <div className="flex flex-col sm:items-end gap-2 shrink-0">
                          <span
                            style={{
                              color: meta.color,
                              backgroundColor: meta.bg,
                              borderColor: meta.border,
                            }}
                            className="px-3 py-1 rounded-lg border text-xs font-semibold"
                          >
                            {meta.label}
                          </span>

                          {ent.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActionEntId(ent.id);
                                setActionType('revoke');
                                setActionReason('');
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-[#B42318] hover:bg-[#911d14] text-white text-xs font-semibold cursor-pointer"
                            >
                              Retirar acesso
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setActionEntId(ent.id);
                                setActionType('restore');
                                setActionReason('');
                              }}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-xs font-semibold cursor-pointer"
                            >
                              <RotateCcw size={13} />
                              Restaurar acesso
                            </button>
                          )}
                        </div>
                      </div>

                      {actionEntId === ent.id && (
                        <div className="p-3.5 rounded-xl bg-[#F5F8FB] border border-[#D6E1E9] flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                          <input
                            type="text"
                            value={actionReason}
                            onChange={(e) => setActionReason(e.target.value)}
                            placeholder={
                              actionType === 'revoke'
                                ? 'Motivo da revogação (obrigatório)...'
                                : 'Motivo da restauração (obrigatório)...'
                            }
                            className="flex-1 px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={submittingEntAction}
                              onClick={() => handleEntitlementAction(ent)}
                              className={`px-4 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer ${
                                actionType === 'revoke'
                                  ? 'bg-[#B42318]'
                                  : 'bg-[#006C98]'
                              }`}
                            >
                              {submittingEntAction ? 'A guardar...' : 'Confirmar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setActionEntId(null)}
                              className="px-3 py-2 rounded-lg border border-[#D6E1E9] bg-white text-xs font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Histórico de alterações */}
                      <div className="pt-3 border-t border-[#D6E1E9]">
                        <p className="text-xs font-semibold text-[#526575] mb-1.5">
                          Histórico de acesso
                        </p>
                        <ul className="space-y-1">
                          {ent.history.map((h, idx) => (
                            <li key={idx} className="text-xs text-[#526575]">
                              <strong className="text-[#152635]">
                                {h.action === 'granted'
                                  ? 'Concedido'
                                  : h.action === 'revoked'
                                    ? 'Revogado'
                                    : 'Restaurado'}
                              </strong>{' '}
                              — {h.reason} · {formatDateMZ(h.date)} ({h.adminEmail})
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ==================== SEPARADOR 4: DEVOLUÇÕES ==================== */}
        {activeTab === 'devolucoes' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-[#D6E1E9] p-5">
              <h2 className="text-base font-bold text-[#152635]">
                Pedidos de devolução e garantia de 7 dias
              </h2>
              <p className="text-xs text-[#526575] mt-1">
                Ao confirmar o reembolso (após enviares o valor via M-Pesa ou e-Mola), o acesso é revogado automaticamente, o pedido passa a “Reembolsado”, o contador de vendas é ajustado e a avaliação do leitor deixa de aparecer publicamente.
              </p>
            </div>

            {refunds.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#D6E1E9] p-10 text-center text-sm text-[#526575]">
                Ainda não existem pedidos de devolução.
              </div>
            ) : (
              refunds.map((refund) => {
                const user = userMap.get(refund.userId);
                const book = ebookMap.get(refund.ebookId);
                const order = orders.find((o) => o.id === refund.orderId);
                const ent = entitlements.find(
                  (e) => e.userId === refund.userId && e.ebookId === refund.ebookId
                );
                const requestedWithinGuarantee = ent
                  ? new Date(refund.requestedAt).getTime() <=
                    new Date(ent.guaranteeEndsAt).getTime()
                  : true;

                return (
                  <div
                    key={refund.id}
                    className="bg-white rounded-2xl border border-[#D6E1E9] shadow-xs p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#526575]">
                          <span className="font-bold text-[#152635] tabular-nums">
                            {order?.code || refund.orderId}
                          </span>
                          <span>·</span>
                          <span>Solicitado em {formatDateMZ(refund.requestedAt)}</span>
                          {ent && (
                            <>
                              <span>·</span>
                              <span
                                className={
                                  requestedWithinGuarantee
                                    ? 'text-[#217346] font-medium'
                                    : 'text-[#B42318] font-medium'
                                }
                              >
                                {requestedWithinGuarantee
                                  ? 'Dentro da garantia de 7 dias'
                                  : 'Fora do prazo de 7 dias'}
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-base font-bold text-[#152635]">
                          {book?.title || order?.ebookTitle || refund.ebookId}
                        </p>
                        <p className="text-xs text-[#526575]">
                          Cliente:{' '}
                          <strong className="text-[#152635]">
                            {user ? `${user.name} (${user.email})` : refund.userId}
                          </strong>
                          {order?.agreedPrice !== undefined &&
                            ` · Valor: ${formatMZN(order.agreedPrice)}`}
                        </p>
                        {refund.reason && (
                          <p className="text-xs text-[#152635] bg-[#F5F8FB] border border-[#D6E1E9] rounded-lg px-3 py-2 mt-2">
                            <strong>Motivo:</strong> {refund.reason}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0">
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-lg border text-xs font-semibold ${
                            refund.status === 'pending'
                              ? 'bg-[#FEF7E6] border-[#F2D299] text-[#8A5700]'
                              : refund.status === 'completed'
                                ? 'bg-[#FEF2F2] border-[#F7C6C2] text-[#B42318]'
                                : 'bg-[#F1F5F8] border-[#D6E1E9] text-[#526575]'
                          }`}
                        >
                          {refund.status === 'pending'
                            ? 'A aguardar análise'
                            : refund.status === 'completed'
                              ? 'Reembolsado'
                              : 'Recusado'}
                        </span>
                      </div>
                    </div>

                    {refund.status === 'completed' && refund.refundReference && (
                      <p className="text-xs text-[#B42318]">
                        Referência do reembolso: <strong>{refund.refundReference}</strong>
                        {refund.completedAt ? ` · Confirmado em ${formatDateMZ(refund.completedAt)}` : ''}
                      </p>
                    )}

                    {refund.status === 'pending' && (
                      <div className="pt-3 border-t border-[#D6E1E9]">
                        {confirmingRefundId === refund.id ? (
                          <div className="p-3.5 rounded-xl bg-[#F5F8FB] border border-[#D6E1E9] flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                            <input
                              type="text"
                              value={refundRefInput}
                              onChange={(e) => setRefundRefInput(e.target.value)}
                              placeholder="Referência da transferência M-Pesa / e-Mola..."
                              className="flex-1 px-3 py-2 rounded-lg border border-[#798B99] bg-white text-sm"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={submittingRefundAction}
                                onClick={async () => {
                                  setSubmittingRefundAction(true);
                                  try {
                                    await confirmRefundByAdmin({
                                      refund,
                                      refundReference: refundRefInput,
                                      adminEmail: firebaseUser?.email || ADMIN_EMAIL,
                                    });
                                    setConfirmingRefundId(null);
                                    setRefundRefInput('');
                                    setFeedback({
                                      type: 'success',
                                      text: 'Reembolso confirmado, acesso revogado e avaliação ocultada.',
                                    });
                                  } catch (err) {
                                    setFeedback({
                                      type: 'error',
                                      text:
                                        err instanceof Error
                                          ? err.message
                                          : 'Erro ao confirmar reembolso.',
                                    });
                                  } finally {
                                    setSubmittingRefundAction(false);
                                  }
                                }}
                                className="px-4 py-2 rounded-lg bg-[#B42318] hover:bg-[#911d14] text-white text-xs font-semibold cursor-pointer"
                              >
                                {submittingRefundAction
                                  ? 'A processar...'
                                  : 'Confirmar reembolso'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmingRefundId(null)}
                                className="px-3 py-2 rounded-lg border border-[#D6E1E9] bg-white text-xs font-semibold cursor-pointer"
                              >
                                Fechar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmingRefundId(refund.id);
                                setRefundRefInput('');
                              }}
                              className="px-4 py-2 rounded-lg bg-[#B42318] hover:bg-[#911d14] text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirmar reembolso
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await rejectRefundByAdmin(refund.id);
                                setFeedback({
                                  type: 'warning',
                                  text: 'Pedido de devolução recusado. O acesso do cliente mantém-se inalterado.',
                                });
                              }}
                              className="px-4 py-2 rounded-lg border border-[#D6E1E9] text-xs font-semibold text-[#526575] hover:text-[#152635] cursor-pointer"
                            >
                              Recusar pedido
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
