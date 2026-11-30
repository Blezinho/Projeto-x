import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ExternalLink,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { GUARANTEE_DAYS } from '../config';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { subscribeUserEntitlements } from '../lib/library';
import { cancelPendingOrder, subscribeUserOrders } from '../lib/orders';
import { createRefundRequest, subscribeUserRefunds } from '../lib/refunds';
import { buildMarketplaceWhatsAppUrl } from '../lib/whatsapp';
import {
  Entitlement,
  formatDateMZ,
  formatMZN,
  Order,
  ORDER_STATUS_META,
  Refund,
} from '../types';

export function OrdersPage() {
  const { firebaseUser, isEmailVerified, loading: authLoading } = useAuth();
  const { t, language } = useLanguage();
  const [orders, setOrders] = useState<Order[]>([]);
  const [entitlements, setEntitlements] = useState<Entitlement[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const [refundOrderId, setRefundOrderId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [refundFeedback, setRefundFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!firebaseUser) {
      setOrders([]);
      setEntitlements([]);
      setRefunds([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubOrders = subscribeUserOrders(firebaseUser.uid, (list) => {
      setOrders(list);
      setLoading(false);
    });
    const unsubEnts = subscribeUserEntitlements(firebaseUser.uid, setEntitlements);
    const unsubRefs = subscribeUserRefunds(firebaseUser.uid, setRefunds);
    return () => {
      unsubOrders();
      unsubEnts();
      unsubRefs();
    };
  }, [firebaseUser, authLoading]);

  const entByEbook = useMemo(() => {
    const map = new Map<string, Entitlement>();
    entitlements.forEach((e) => map.set(e.ebookId, e));
    return map;
  }, [entitlements]);

  const refundByOrder = useMemo(() => {
    const map = new Map<string, Refund>();
    refunds.forEach((r) => map.set(r.orderId, r));
    return map;
  }, [refunds]);

  async function handleCancel(orderId: string) {
    setCancellingId(orderId);
    try {
      await cancelPendingOrder(orderId);
    } finally {
      setCancellingId(null);
    }
  }

  async function handleRequestRefund(order: Order) {
    if (!firebaseUser || !isEmailVerified) return;
    setRefundFeedback(null);
    setSubmittingRefund(true);
    try {
      await createRefundRequest({
        orderId: order.id,
        userId: firebaseUser.uid,
        ebookId: order.ebookId,
        reason: refundReason,
      });
      setRefundOrderId(null);
      setRefundReason('');
      setRefundFeedback({
        type: 'success',
        text: `Pedido de devolução para ${order.code} registado. A data de hoje garante o prazo de ${GUARANTEE_DAYS} dias enquanto o administrador analisa.`,
      });
    } catch (err) {
      setRefundFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível enviar o pedido de devolução.',
      });
    } finally {
      setSubmittingRefund(false);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444] p-8 animate-pulse space-y-4">
          <div className="h-6 bg-[#D6E1E9] dark:bg-[#243444] rounded w-1/3" />
          <div className="h-20 bg-[#F5F8FB] dark:bg-[#1D2B3A] rounded-xl" />
          <div className="h-20 bg-[#F5F8FB] dark:bg-[#1D2B3A] rounded-xl" />
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444] shadow-sm p-8">
          <div className="w-12 h-12 rounded-xl bg-[#EAF7FD] dark:bg-[#1A2D3D] border border-[#D6E1E9] dark:border-[#243444] flex items-center justify-center mx-auto mb-4">
            <ShoppingBag size={22} color="#25A7E0" />
          </div>
          <h1 className="text-2xl font-bold text-[#152635] dark:text-white">
            {t('ordersTitle')}
          </h1>
          <p className="mt-2 text-sm text-[#526575] dark:text-[#94A6B8]">
            {t('ordersSignInDesc')}
          </p>
          <Link
            to="/entrar?next=/compras"
            className="mt-6 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
          >
            {t('signInAccount')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="py-6 sm:py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#152635] dark:text-white">
              {t('ordersTitle')}
            </h1>
            <p className="text-sm text-[#526575] dark:text-[#94A6B8] mt-1">
              {t('ordersSubtitle', { days: GUARANTEE_DAYS })}
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] hover:bg-[#F5F8FB] dark:hover:bg-[#1D2B3A] text-sm font-semibold text-[#152635] dark:text-white whitespace-nowrap shrink-0"
          >
            {t('exploreCatalog')}
          </Link>
        </div>

        {refundFeedback && (
          <div
            role="status"
            className={`mb-5 p-4 rounded-xl border text-sm flex items-start gap-2.5 ${
              refundFeedback.type === 'success'
                ? 'bg-[#EBF7F0] border-[#B8DEC6] text-[#217346]'
                : 'bg-[#FEF2F2] border-[#F7C6C2] text-[#B42318]'
            }`}
          >
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{refundFeedback.text}</span>
          </div>
        )}

        {orders.length === 0 ? (
          <div className="bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444] p-10 text-center">
            <h2 className="text-lg font-bold text-[#152635] dark:text-white">
              {t('ordersEmptyTitle')}
            </h2>
            <p className="mt-1.5 text-sm text-[#526575] dark:text-[#94A6B8]">
              {t('ordersEmptyDesc')}
            </p>
            <Link
              to="/"
              className="mt-5 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
            >
              {t('seeEbooks')}
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const meta = ORDER_STATUS_META[order.status];
              const statusLabel =
                order.status === 'pending'
                  ? t('orderStatusPending')
                  : order.status === 'confirmed'
                    ? t('orderStatusConfirmed')
                    : order.status === 'cancelled'
                      ? t('orderStatusCancelled')
                      : t('orderStatusRefunded');
              const whatsappUrl = buildMarketplaceWhatsAppUrl({
                ebookTitle: order.ebookTitle,
                price: order.agreedPrice,
                orderCode: order.code,
              });
              const ent = entByEbook.get(order.ebookId);
              const refund = refundByOrder.get(order.id);
              const withinGuarantee = Boolean(
                ent && Date.now() <= new Date(ent.guaranteeEndsAt).getTime()
              );
              const canRequestRefund =
                order.status === 'confirmed' &&
                ent?.status === 'active' &&
                withinGuarantee &&
                !refund &&
                isEmailVerified;

              return (
                <div
                  key={order.id}
                  className="bg-white dark:bg-[#16222E] rounded-[20px] border border-[#D6E1E9] dark:border-[#243444] shadow-xs p-5 sm:p-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#526575] dark:text-[#94A6B8]">
                        <span className="font-semibold text-[#152635] dark:text-white tabular-nums">
                          {order.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateMZ(order.createdAt, language)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {order.origin === 'marketplace'
                            ? t('navMarketplace')
                            : t('orderOriginWhatsapp')}
                        </span>
                      </div>

                      <Link
                        to={`/ebook/${order.ebookId}`}
                        className="block text-base sm:text-lg font-bold text-[#152635] dark:text-white hover:text-[#006C98] dark:hover:text-[#25A7E0] transition-colors"
                      >
                        {order.ebookTitle}
                      </Link>

                      <p className="text-sm font-semibold text-[#152635] dark:text-white tabular-nums">
                        {formatMZN(order.agreedPrice)}
                      </p>
                    </div>

                    <div className="flex flex-col sm:items-end gap-2 shrink-0">
                      <span
                        style={{
                          color: meta.color,
                          backgroundColor: meta.bg,
                          borderColor: meta.border,
                        }}
                        className="inline-flex items-center px-3 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap"
                      >
                        {statusLabel}
                      </span>

                      {order.payment && (
                        <p className="text-xs text-[#526575] dark:text-[#94A6B8]">
                          {order.payment.method === 'mpesa' ? 'M-Pesa' : 'e-Mola'} · Ref.{' '}
                          <span className="font-medium text-[#152635] dark:text-white">
                            {order.payment.reference}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  {order.status === 'pending' && (
                    <div className="mt-4 pt-4 border-t border-[#D6E1E9] dark:border-[#243444] flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-[#526575] dark:text-[#94A6B8]">
                        {t('orderSendCodeHint', { code: order.code })}
                      </p>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <MessageCircle size={15} />
                          {t('payOnWhatsapp')}
                          <ExternalLink size={12} />
                        </a>

                        <button
                          type="button"
                          disabled={cancellingId === order.id}
                          onClick={() => handleCancel(order.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D6E1E9] dark:border-[#2C3E50] text-xs font-semibold text-[#526575] dark:text-[#94A6B8] hover:text-[#B42318] hover:border-[#F7C6C2] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          <XCircle size={14} />
                          {cancellingId === order.id
                            ? t('cancellingOrder')
                            : t('cancelOrder')}
                        </button>
                      </div>
                    </div>
                  )}

                  {(order.status === 'confirmed' || order.status === 'refunded') && (
                    <div className="mt-4 pt-4 border-t border-[#D6E1E9] dark:border-[#243444] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          {ent ? (
                            <p className="text-xs text-[#526575] dark:text-[#94A6B8] inline-flex items-center gap-1.5">
                              <ShieldCheck size={14} color="#217346" />
                              <span>
                                {t('orderGuaranteeDaysLabel', { days: GUARANTEE_DAYS })}{' '}
                                <strong className="text-[#152635] dark:text-white">
                                  {t('orderGuaranteeUntil', {
                                    date: formatDateMZ(ent.guaranteeEndsAt, language),
                                  })}
                                </strong>
                                {!withinGuarantee && ` ${t('orderGuaranteeExpired')}`}
                              </span>
                            </p>
                          ) : (
                            <p className="text-xs text-[#217346] dark:text-[#4ADE80] font-medium">
                              {t('orderConfirmedLibraryNote')}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {order.status === 'confirmed' && ent?.status === 'active' && (
                            <Link
                              to="/biblioteca"
                              className="inline-flex items-center px-3.5 py-2 rounded-lg bg-[#EAF7FD] dark:bg-[#1A2D3D] text-[#006C98] dark:text-[#25A7E0] hover:bg-[#D6EEF9] text-xs font-semibold transition-colors whitespace-nowrap"
                            >
                              {t('goToLibrary')}
                            </Link>
                          )}

                          {canRequestRefund && (
                            <button
                              type="button"
                              onClick={() => {
                                setRefundOrderId(
                                  refundOrderId === order.id ? null : order.id
                                );
                                setRefundReason('');
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D6E1E9] dark:border-[#2C3E50] text-xs font-semibold text-[#152635] dark:text-white hover:bg-[#F5F8FB] dark:hover:bg-[#1D2B3A] transition-colors cursor-pointer"
                            >
                              <RotateCcw size={13} />
                              {t('requestRefund')}
                            </button>
                          )}
                        </div>
                      </div>

                      {refundOrderId === order.id && (
                        <div className="p-4 rounded-xl bg-[#F5F8FB] dark:bg-[#1D2B3A] border border-[#D6E1E9] dark:border-[#2C3E50] space-y-3">
                          <p className="text-xs text-[#526575] dark:text-[#94A6B8] leading-relaxed">
                            {t('refundPromptDesc', { days: GUARANTEE_DAYS })}
                          </p>
                          <textarea
                            rows={2}
                            maxLength={800}
                            value={refundReason}
                            onChange={(e) => setRefundReason(e.target.value)}
                            placeholder={t('refundReasonPlaceholder')}
                            className="w-full px-3 py-2 rounded-lg border border-[#798B99] dark:border-[#34485B] bg-white dark:bg-[#0F1922] text-sm text-[#152635] dark:text-white"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={submittingRefund}
                              onClick={() => handleRequestRefund(order)}
                              className="px-4 py-2 rounded-lg bg-[#006C98] hover:bg-[#005676] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                            >
                              {submittingRefund
                                ? t('sendingLabel')
                                : t('sendRefundRequest')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRefundOrderId(null)}
                              className="px-3.5 py-2 rounded-lg border border-[#D6E1E9] dark:border-[#2C3E50] bg-white dark:bg-[#16222E] text-xs font-semibold text-[#526575] dark:text-[#94A6B8] cursor-pointer"
                            >
                              {t('cancelBtn')}
                            </button>
                          </div>
                        </div>
                      )}

                      {refund && (
                        <div
                          className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                            refund.status === 'pending'
                              ? 'bg-[#FEF7E6] border-[#F2D299] text-[#8A5700]'
                              : refund.status === 'completed'
                                ? 'bg-[#FEF2F2] border-[#F7C6C2] text-[#B42318]'
                                : 'bg-[#F1F5F8] border-[#D6E1E9] text-[#526575]'
                          }`}
                        >
                          <p className="font-semibold">
                            {refund.status === 'pending'
                              ? t('refundStatusPending')
                              : refund.status === 'completed'
                                ? t('refundStatusCompleted', {
                                    ref: refund.refundReference || 'OK',
                                  })
                                : t('refundStatusRejected')}
                          </p>
                          <p className="mt-0.5">
                            {t('refundRequestedOn', {
                              date: formatDateMZ(refund.requestedAt, language),
                            })}
                            {refund.reason ? ` · ${t('refundReasonPrefix')} ${refund.reason}` : ''}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
