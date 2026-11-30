import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { EbookCover } from '../components/EbookCover';
import { StarRating } from '../components/StarRating';
import { VerifyEmailScreen } from '../components/VerifyEmailScreen';
import { GUARANTEE_DAYS } from '../config';
import { useAuth } from '../contexts/AuthContext';
import { fetchEbookById, getCachedEbookById } from '../hooks/useEbooks';
import { prefetchReader } from '../lib/routePrefetch';
import { db } from '../lib/firebase';
import {
  getCachedEntitlements,
  setCachedEntitlements,
} from '../lib/localCache';
import { createMarketplaceOrder } from '../lib/orders';
import {
  fetchPublicReviewsForEbook,
  fetchUserReviewForEbook,
  upsertVerifiedReview,
} from '../lib/reviews';
import {
  buildMarketplaceWhatsAppMessage,
  buildMarketplaceWhatsAppUrl,
} from '../lib/whatsapp';
import {
  Ebook,
  Entitlement,
  formatDateMZ,
  formatMZN,
  Order,
  ORDER_STATUS_META,
  Review,
} from '../types';

export function EbookDetailPage() {
  const { ebookId } = useParams<{ ebookId: string }>();
  const location = useLocation();
  const routeState = (location.state as { ebook?: Ebook } | null) ?? null;
  const initialEbook =
    routeState?.ebook && routeState.ebook.id === ebookId
      ? routeState.ebook
      : ebookId
        ? getCachedEbookById(ebookId)
        : null;

  const { firebaseUser, profile, isAdmin, isEmailVerified } = useAuth();
  const navigate = useNavigate();

  const [ebook, setEbook] = useState<Ebook | null>(initialEbook);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [myReview, setMyReview] = useState<Review | null>(null);
  const [hasActiveAccess, setHasActiveAccess] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(!initialEbook);
  const [requesting, setRequesting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [showVerifyPrompt, setShowVerifyPrompt] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedSaleLink, setCopiedSaleLink] = useState(false);

  // Estado do formulário de avaliação (Etapa 7)
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!ebookId) return;
      const instant =
        routeState?.ebook && routeState.ebook.id === ebookId
          ? routeState.ebook
          : getCachedEbookById(ebookId);
      if (instant) {
        setEbook(instant);
        setLoading(false);
      } else {
        setLoading(true);
      }
      setOrderError(null);
      try {
        const [found, publicRevs, existingUserRev] = await Promise.all([
          fetchEbookById(ebookId).catch(() => instant),
          fetchPublicReviewsForEbook(ebookId).catch(() => []),
          firebaseUser
            ? fetchUserReviewForEbook(firebaseUser.uid, ebookId).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!active) return;
        if (found) setEbook(found);
        setReviews(publicRevs);
        if (firebaseUser) {
          setMyReview(existingUserRev);
          if (existingUserRev) {
            setReviewRating(existingUserRev.rating);
            setReviewComment(existingUserRev.comment || '');
          }
        } else {
          setMyReview(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [ebookId, firebaseUser]);

  useEffect(() => {
    if (!ebookId || !firebaseUser) {
      setHasActiveAccess(false);
      setPendingOrder(null);
      return;
    }

    const entId = `${firebaseUser.uid}_${ebookId}`;
    const unsubEnt = onSnapshot(
      doc(db, 'entitlements', entId),
      (snap) => {
        if (snap.exists()) {
          const ent = snap.data() as Omit<Entitlement, 'id'>;
          setHasActiveAccess(ent.status === 'active');
          const rest = getCachedEntitlements(firebaseUser.uid).filter(
            (e) => e.id !== snap.id
          );
          setCachedEntitlements(firebaseUser.uid, [
            ...rest,
            { id: snap.id, ...ent },
          ]);
        } else {
          setHasActiveAccess(false);
        }
      },
      () => {
        const cached = getCachedEntitlements(firebaseUser.uid).find(
          (e) => e.ebookId === ebookId
        );
        setHasActiveAccess(cached?.status === 'active');
      }
    );

    const unsubOrder = onSnapshot(
      query(
        collection(db, 'orders'),
        where('userId', '==', firebaseUser.uid),
        where('ebookId', '==', ebookId),
        where('status', '==', 'pending')
      ),
      (snap) => {
        if (!snap.empty) {
          const first = snap.docs[0];
          setPendingOrder({
            id: first.id,
            ...(first.data() as Omit<Order, 'id'>),
          });
        } else {
          setPendingOrder(null);
        }
      },
      () => {
        // Mantém estado actual se offline
      }
    );

    return () => {
      unsubEnt();
      unsubOrder();
    };
  }, [ebookId, firebaseUser]);

  async function handleRequestAccess() {
    if (!ebook) return;
    if (!firebaseUser) {
      navigate(`/entrar?next=${encodeURIComponent(`/ebook/${ebook.id}`)}`);
      return;
    }

    if (!isEmailVerified) {
      setShowVerifyPrompt(true);
      setOrderError(
        'Confirma primeiro o teu endereço de email para poderes solicitar acesso e criar pedidos.'
      );
      return;
    }

    if (pendingOrder) {
      return;
    }

    setOrderError(null);
    setShowVerifyPrompt(false);
    setRequesting(true);
    try {
      const created = await createMarketplaceOrder({
        userId: firebaseUser.uid,
        buyerPhone: profile?.phone,
        ebook,
      });
      setPendingOrder(created);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Missing or insufficient permissions')) {
        setOrderError(
          'Não foi possível registar o pedido. Confirma se o teu email já está verificado e se o e-book está publicado.'
        );
      } else {
        setOrderError('Ocorreu um erro ao criar o pedido. Tenta novamente.');
      }
    } finally {
      setRequesting(false);
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!ebook || !firebaseUser || !isEmailVerified || !hasActiveAccess) return;
    setReviewMsg(null);
    setSavingReview(true);
    try {
      const result = await upsertVerifiedReview({
        userId: firebaseUser.uid,
        userName: profile?.name || firebaseUser.displayName || 'Leitor Pagefy',
        ebookId: ebook.id,
        rating: reviewRating,
        comment: reviewComment,
      });
      setEbook((prev) =>
        prev
          ? {
              ...prev,
              ratingAvg: result.ratingAvg,
              ratingCount: result.ratingCount,
            }
          : prev
      );
      const [updatedList, updatedMine] = await Promise.all([
        fetchPublicReviewsForEbook(ebook.id),
        fetchUserReviewForEbook(firebaseUser.uid, ebook.id),
      ]);
      setReviews(updatedList);
      setMyReview(updatedMine);
      setReviewMsg({
        type: 'success',
        text: myReview
          ? 'A tua avaliação foi actualizada com sucesso.'
          : 'Obrigado pela tua avaliação verificada!',
      });
    } catch {
      setReviewMsg({
        type: 'error',
        text: 'Não foi possível guardar a avaliação. Verifica se o teu acesso está activo.',
      });
    } finally {
      setSavingReview(false);
    }
  }

  async function handleCopyMessage(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      // Sem suporte a clipboard
    }
  }

  async function handleCopySaleLink() {
    if (!ebook) return;
    const url = `${window.location.origin}/v/${ebook.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSaleLink(true);
      setTimeout(() => setCopiedSaleLink(false), 2000);
    } catch {
      // Sem suporte a clipboard
    }
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white rounded-2xl border border-[#D6E1E9] p-8 animate-pulse grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-4 aspect-[2/3] bg-[#EAF7FD] rounded-xl" />
          <div className="md:col-span-8 space-y-4">
            <div className="h-4 bg-[#D6E1E9] rounded w-1/4" />
            <div className="h-8 bg-[#D6E1E9] rounded w-3/4" />
            <div className="h-24 bg-[#D6E1E9] rounded w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!ebook) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white rounded-2xl border border-[#D6E1E9] p-8">
          <h1 className="text-xl font-bold text-[#152635]">E-book não encontrado</h1>
          <p className="mt-2 text-sm text-[#526575]">
            Este título pode ter sido removido ou o endereço está incorrecto.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
          >
            Voltar ao marketplace
          </Link>
        </div>
      </div>
    );
  }

  const whatsappUrl = pendingOrder
    ? buildMarketplaceWhatsAppUrl({
        ebookTitle: pendingOrder.ebookTitle,
        price: pendingOrder.agreedPrice,
        orderCode: pendingOrder.code,
      })
    : null;

  const whatsappMessage = pendingOrder
    ? buildMarketplaceWhatsAppMessage({
        ebookTitle: pendingOrder.ebookTitle,
        price: pendingOrder.agreedPrice,
        orderCode: pendingOrder.code,
      })
    : '';

  const pendingMeta = ORDER_STATUS_META.pending;

  return (
    <div className="py-2 sm:py-4">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#006C98] dark:text-[#66C7F0] hover:text-[#005676]"
          >
            <ArrowLeft size={16} />
            Voltar ao catálogo
          </Link>

          {isAdmin && (
            <button
              type="button"
              onClick={handleCopySaleLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] hover:bg-[#EAF7FD] dark:hover:bg-[#1C2C3B] text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] transition-colors cursor-pointer"
            >
              {copiedSaleLink ? <Check size={14} /> : <Copy size={14} />}
              {copiedSaleLink ? 'Link de venda copiado' : `Copiar link /v/${ebook.id}`}
            </button>
          )}
        </div>

        {/* Cartão principal do e-book */}
        <div className="bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444] shadow-sm p-5 sm:p-7 grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-start">
          <div className="md:col-span-3 flex justify-center md:justify-start">
            <div className="w-40 sm:w-44 md:w-full max-w-[200px] rounded-xl overflow-hidden border border-[#D6E1E9] dark:border-[#243444] shadow-xs">
              <EbookCover src={ebook.coverUrl} title={ebook.title} loading="eager" />
            </div>
          </div>

          <div className="md:col-span-9 flex flex-col gap-5">
            <div>
              <div className="flex items-center gap-2 text-sm text-[#526575] dark:text-[#94A6B8]">
                <span>{ebook.niche}</span>
                <span aria-hidden="true">·</span>
                <span className="uppercase">{ebook.fileType}</span>
                <span aria-hidden="true">·</span>
                <span>{ebook.author}</span>
              </div>

              <h1 className="mt-2 text-[24px] sm:text-[30px] font-bold text-[#152635] dark:text-white leading-tight">
                {ebook.title}
              </h1>

              <div className="mt-3">
                <StarRating
                  rating={ebook.ratingAvg}
                  count={ebook.ratingCount}
                  size="md"
                  showEmptyLabel
                />
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#152635] dark:text-[#E2EAF0] leading-relaxed">
              {ebook.description}
            </p>

            {/* Módulo de compra contíguo */}
            <div className="p-5 rounded-xl bg-[#F5F8FB] dark:bg-[#1D2B3A] border border-[#D6E1E9] dark:border-[#2C3E50] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#526575] dark:text-[#94A6B8]">
                  Direito de leitura na sua conta
                </p>
                <p className="text-2xl font-bold text-[#152635] dark:text-white tabular-nums mt-0.5">
                  {formatMZN(ebook.price)}
                </p>
                <p className="text-xs text-[#526575] dark:text-[#94A6B8] mt-1 inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} color="#217346" />
                  Garantia de {GUARANTEE_DAYS} dias após activação · Pagamento via M-Pesa ou e-Mola
                </p>
              </div>

              {hasActiveAccess ? (
                <Link
                  to={`/ler/${ebook.id}`}
                  onMouseEnter={prefetchReader}
                  onPointerDown={prefetchReader}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#217346] hover:bg-[#1a5c38] text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <BookOpen size={17} />
                  Ler agora
                </Link>
              ) : isAdmin ? (
                <Link
                  to={`/ler/${ebook.id}`}
                  onMouseEnter={prefetchReader}
                  onPointerDown={prefetchReader}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <BookOpen size={17} />
                  Pré-visualização do administrador
                </Link>
              ) : pendingOrder ? (
                <a
                  href={whatsappUrl || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle size={17} />
                  Abrir WhatsApp
                  <ExternalLink size={14} />
                </a>
              ) : (
                <button
                  type="button"
                  disabled={requesting}
                  onClick={handleRequestAccess}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#006C98] hover:bg-[#005676] disabled:opacity-60 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {requesting ? 'A criar pedido...' : 'Solicitar acesso'}
                </button>
              )}
            </div>

            {orderError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-4 rounded-xl bg-[#FEF2F2] dark:bg-[#3A1B1D] border border-[#F7C6C2] dark:border-[#7B2B2E] text-sm text-[#B42318] dark:text-[#FCA5A5]"
              >
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{orderError}</span>
              </div>
            )}

            {showVerifyPrompt && firebaseUser && !isEmailVerified && (
              <div className="flex justify-center pt-2">
                <VerifyEmailScreen
                  onVerified={() => {
                    setShowVerifyPrompt(false);
                    setOrderError(null);
                  }}
                  onUseAnotherEmail={() => navigate('/entrar')}
                />
              </div>
            )}

            {/* Painel de pedido pendente com instruções de pagamento por WhatsApp */}
            {!hasActiveAccess && pendingOrder && whatsappUrl && (
              <div className="p-5 rounded-xl bg-white dark:bg-[#1D2B3A] border border-[#D6E1E9] dark:border-[#2C3E50] shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#526575] dark:text-[#94A6B8]">Código do pedido</p>
                    <p className="text-lg font-bold text-[#152635] dark:text-white tabular-nums">
                      {pendingOrder.code}
                    </p>
                  </div>
                  <span
                    style={{
                      color: pendingMeta.color,
                      backgroundColor: pendingMeta.bg,
                      borderColor: pendingMeta.border,
                    }}
                    className="inline-flex items-center px-3 py-1 rounded-lg border text-xs font-semibold"
                  >
                    {pendingMeta.label}
                  </span>
                </div>

                <p className="text-sm text-[#526575] dark:text-[#94A6B8] leading-relaxed">
                  O teu pedido foi registado com o preço de{' '}
                  <strong className="text-[#152635] dark:text-white tabular-nums">
                    {formatMZN(pendingOrder.agreedPrice)}
                  </strong>
                  . Toca no botão abaixo para abrir o WhatsApp do administrador e concluir o pagamento por M-Pesa ou e-Mola. Assim que o pagamento for confirmado, o e-book ficará disponível na tua biblioteca.
                </p>

                <div className="p-3 rounded-lg bg-[#F5F8FB] dark:bg-[#0F1922] border border-[#D6E1E9] dark:border-[#243444] text-xs text-[#152635] dark:text-[#E2EAF0] flex items-center justify-between gap-3">
                  <span className="truncate">{whatsappMessage}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(whatsappMessage)}
                    className="inline-flex items-center gap-1 text-[#006C98] dark:text-[#25A7E0] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedMsg ? <Check size={14} /> : <Copy size={14} />}
                    {copiedMsg ? 'Copiada' : 'Copiar'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <MessageCircle size={16} />
                    Enviar no WhatsApp
                    <ExternalLink size={14} />
                  </a>

                  <Link
                    to="/compras"
                    className="inline-flex items-center px-4 py-2.5 rounded-lg border border-[#D6E1E9] dark:border-[#2C3E50] text-sm font-semibold text-[#152635] dark:text-white hover:bg-[#F5F8FB] dark:hover:bg-[#243444] transition-colors whitespace-nowrap"
                  >
                    Ver em Compras
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Avaliações verificadas */}
        <section
          id="avaliar"
          className="mt-8 bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444] shadow-xs p-6 sm:p-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#D6E1E9] dark:border-[#243444]">
            <h2 className="text-xl font-bold text-[#152635] dark:text-white">
              Avaliações de leitores
            </h2>
            <StarRating
              rating={ebook.ratingAvg}
              count={ebook.ratingCount}
              size="sm"
              showEmptyLabel
            />
          </div>

          {firebaseUser && isEmailVerified && hasActiveAccess && (
            <form
              onSubmit={handleSubmitReview}
              className="my-5 p-5 rounded-xl bg-[#F5F8FB] dark:bg-[#1D2B3A] border border-[#D6E1E9] dark:border-[#2C3E50] space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#152635] dark:text-white">
                    {myReview ? 'Editar a tua avaliação' : 'Avaliar este e-book'}
                  </h3>
                  <p className="text-xs text-[#526575] dark:text-[#94A6B8]">
                    Como tens acesso activo, a tua opinião recebe o selo de compra verificada.
                  </p>
                </div>
                <span className="text-sm font-semibold text-[#152635] dark:text-white tabular-nums">
                  {reviewRating},0 de 5
                </span>
              </div>

              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Classificação de 1 a 5 estrelas">
                {[1, 2, 3, 4, 5].map((value) => {
                  const selected = value <= reviewRating;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setReviewRating(value)}
                      aria-label={`${value} estrela${value > 1 ? 's' : ''}`}
                      aria-checked={reviewRating === value}
                      role="radio"
                      className="p-1 rounded-md hover:bg-white dark:hover:bg-[#243444] transition-colors cursor-pointer"
                    >
                      <Star
                        size={24}
                        strokeWidth={1.75}
                        color={selected ? '#F29A0A' : '#798B99'}
                        fill={selected ? '#F29A0A' : 'transparent'}
                      />
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="review-comment"
                  className="block text-xs font-medium text-[#526575] dark:text-[#94A6B8] mb-1"
                >
                  Comentário (opcional)
                </label>
                <textarea
                  id="review-comment"
                  rows={3}
                  maxLength={1200}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Partilha o que achaste da leitura para ajudar outros leitores..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#798B99] dark:border-[#34485B] bg-white dark:bg-[#0F1922] text-sm text-[#152635] dark:text-white focus:outline-none focus:border-[#006C98]"
                />
              </div>

              {reviewMsg && (
                <div
                  role="status"
                  className={`p-3 rounded-lg border text-xs ${
                    reviewMsg.type === 'success'
                      ? 'bg-[#EBF7F0] border-[#B8DEC6] text-[#217346]'
                      : 'bg-[#FEF2F2] border-[#F7C6C2] text-[#B42318]'
                  }`}
                >
                  {reviewMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={savingReview}
                className="px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {savingReview
                  ? 'A guardar...'
                  : myReview
                    ? 'Guardar alteração'
                    : 'Publicar avaliação'}
              </button>
            </form>
          )}

          {reviews.length === 0 ? (
            <p className="py-6 text-sm text-[#526575] dark:text-[#94A6B8]">
              Ainda não existem comentários públicos para este e-book. Leitores com acesso activo podem avaliar após a leitura.
            </p>
          ) : (
            <div className="divide-y divide-[#D6E1E9] dark:divide-[#243444]">
              {reviews.map((rev) => (
                <div key={rev.id} className="py-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#152635] dark:text-white">
                        {rev.userName}
                      </span>
                      {rev.verified && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#217346] dark:text-[#4ADE80]">
                          <CheckCircle2 size={13} />
                          Compra verificada
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[#526575] dark:text-[#94A6B8]">
                      {formatDateMZ(rev.updatedAt)}
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <StarRating rating={rev.rating} />
                  </div>
                  {rev.comment && (
                    <p className="mt-2 text-sm text-[#152635] dark:text-[#E2EAF0] leading-relaxed">
                      {rev.comment}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
