import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  cancelOrderByAdmin,
  confirmOrderPaymentByAdmin,
  createWhatsAppOrderByAdmin,
  invalidateActivationLinkByAdmin,
  regenerateActivationLinkByAdmin,
} from '../../lib/admin';
import { buildActivationWhatsAppUrl } from '../../lib/whatsapp';
import {
  Ebook,
  formatDateMZ,
  formatMZN,
  Order,
  ORDER_STATUS_META,
  OrderStatus,
  PaymentMethod,
  UserProfile,
} from '../../types';

interface AdminSalesSectionProps {
  mode: 'sales-orders' | 'sales-confirm' | 'sales-links';
  orders: Order[];
  ebooks: Ebook[];
  userMap: Map<string, UserProfile>;
  adminEmail: string;
  onFeedback: (fb: { type: 'success' | 'error' | 'warning'; text: string }) => void;
}

export function AdminSalesSection({
  mode,
  orders,
  ebooks,
  userMap,
  adminEmail,
  onFeedback,
}: AdminSalesSectionProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  useEffect(() => {
    if (mode === 'sales-confirm') {
      setStatusFilter('pending');
    } else if (mode === 'sales-orders') {
      setStatusFilter('all');
    } else {
      setStatusFilter('all');
    }
  }, [mode]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (mode === 'sales-links' && o.origin !== 'whatsapp_link') {
        return false;
      }
      if (statusFilter !== 'all' && o.status !== statusFilter) {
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
  }, [orders, mode, statusFilter, search, userMap]);

  async function copyText(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Silencioso
    }
  }

  async function handleCreateWaOrder(e: React.FormEvent) {
    e.preventDefault();
    const book = ebooks.find((b) => b.id === waEbookId);
    if (!book) {
      onFeedback({ type: 'error', text: 'Selecciona um e-book válido.' });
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
      onFeedback({
        type: 'success',
        text: `Pedido WhatsApp ${created.code} criado. Confirma o pagamento quando receberes o comprovativo.`,
      });
      setShowNewWaOrder(false);
      setWaPhone('');
      setWaPrice('');
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao criar pedido.',
      });
    } finally {
      setCreatingWaOrder(false);
    }
  }

  async function handleConfirmPayment(order: Order) {
    if (!payReference.trim()) {
      onFeedback({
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
        adminEmail,
      });
      setConfirmingOrderId(null);
      setPayReference('');
      onFeedback({
        type: 'success',
        text: res.activationToken
          ? `Pagamento confirmado (${order.code}). Link de activação de 48h gerado.`
          : `Pagamento confirmado (${order.code}). Acesso libertado na biblioteca do cliente.`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Erro ao confirmar pagamento.',
      });
    } finally {
      setSubmittingPay(false);
    }
  }

  const sectionTitle =
    mode === 'sales-confirm'
      ? 'Confirmar pagamento'
      : mode === 'sales-links'
        ? 'Links de activação (48h)'
        : 'Pedidos e vendas';

  const sectionSub =
    mode === 'sales-confirm'
      ? 'Valida comprovativos M-Pesa e e-Mola para libertar o acesso ao cliente.'
      : mode === 'sales-links'
        ? 'Gere os links de uso único enviados pelo WhatsApp para compradores sem conta.'
        : 'Consulta todos os pedidos da Pagefy por código, cliente ou telemóvel.';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
            {sectionTitle}
          </h1>
          <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
            {sectionSub}
          </p>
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
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus size={16} />
          Novo pedido WhatsApp
        </button>
      </div>

      {/* Formulário novo pedido WhatsApp sem conta */}
      {showNewWaOrder && (
        <form
          onSubmit={handleCreateWaOrder}
          className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9] dark:border-[#243444] shadow-sm p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#152635] dark:text-[#F1F5F9] mb-1">
              E-book
            </label>
            <select
              required
              value={waEbookId}
              onChange={(e) => {
                setWaEbookId(e.target.value);
                const found = ebooks.find((b) => b.id === e.target.value);
                if (found) setWaPrice(String(found.price));
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm"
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
            <label className="block text-xs font-medium text-[#152635] dark:text-[#F1F5F9] mb-1">
              WhatsApp do comprador
            </label>
            <input
              type="tel"
              required
              value={waPhone}
              onChange={(e) => setWaPhone(e.target.value)}
              placeholder="258841234567"
              className="w-full px-3 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#152635] dark:text-[#F1F5F9] mb-1">
              Preço acordado (MZN)
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                required
                min={0}
                value={waPrice}
                onChange={(e) => setWaPrice(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm tabular-nums"
              />
              <button
                type="submit"
                disabled={creatingWaOrder}
                className="px-4 py-2.5 rounded-full bg-[#006C98] text-white text-sm font-semibold shrink-0 cursor-pointer"
              >
                Criar
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Barra de pesquisa e pílulas de filtro */}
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
            placeholder="Pesquisar por código PGF-, cliente ou telefone..."
            className="w-full pl-10 pr-4 py-2.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] text-sm focus:outline-none focus:border-[#006C98]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'pending', label: 'A aguardar pagamento' },
              { id: 'confirmed', label: 'Confirmados' },
              { id: 'cancelled', label: 'Cancelados' },
              { id: 'refunded', label: 'Reembolsados' },
            ] as { id: 'all' | OrderStatus; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === opt.id
                  ? 'bg-[#006C98] text-white'
                  : 'bg-[#F5F8FB] dark:bg-[#0D1720] text-[#526575] dark:text-[#CBD5E1] border border-[#D6E1E9] dark:border-[#243444]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista / Tabela de pedidos */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-10 text-center text-sm text-[#526575] dark:text-[#94A3B8]">
          Nenhum pedido encontrado com os filtros actuais.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Tabela no computador para visão rápida */}
          <div className="hidden lg:block rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold text-[#526575] dark:text-[#94A3B8]">
                    <th className="py-3.5 px-5">Código / Data</th>
                    <th className="py-3.5 px-4">E-book</th>
                    <th className="py-3.5 px-4">Cliente</th>
                    <th className="py-3.5 px-4 text-right">Valor</th>
                    <th className="py-3.5 px-4">Estado</th>
                    <th className="py-3.5 px-5 text-right">Acção</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6E1E9]/70 dark:divide-[#243444] text-sm">
                  {filteredOrders.map((order) => {
                    const meta = ORDER_STATUS_META[order.status];
                    const client = order.userId
                      ? userMap.get(order.userId)
                      : undefined;
                    const activationUrl = order.activationToken
                      ? `${window.location.origin}/activar/${order.activationToken}`
                      : '';
                    return (
                      <React.Fragment key={order.id}>
                        <tr className="hover:bg-[#F5F8FB]/70 dark:hover:bg-[#1C2C3B]/40">
                          <td className="py-4 px-5">
                            <p className="font-bold text-[#152635] dark:text-[#F1F5F9] tabular-nums">
                              {order.code}
                            </p>
                            <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                              {formatDateMZ(order.createdAt)}
                            </p>
                          </td>
                          <td className="py-4 px-4">
                            <p className="font-semibold text-[#152635] dark:text-[#F1F5F9] max-w-[220px] truncate">
                              {order.ebookTitle}
                            </p>
                            <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                              {order.origin === 'marketplace'
                                ? 'Marketplace'
                                : 'WhatsApp (sem conta)'}
                            </p>
                          </td>
                          <td className="py-4 px-4 text-xs">
                            <p className="font-semibold text-[#152635] dark:text-[#F1F5F9]">
                              {client ? client.name : order.userId || 'Sem conta'}
                            </p>
                            <p className="text-[#526575] dark:text-[#94A3B8]">
                              {client?.email || order.buyerPhone || '—'}
                            </p>
                          </td>
                          <td className="py-4 px-4 text-right font-bold tabular-nums">
                            {formatMZN(order.agreedPrice)}
                          </td>
                          <td className="py-4 px-4">
                            <span
                              style={{ color: meta.color }}
                              className="text-xs font-semibold"
                            >
                              {meta.label}
                            </span>
                            {order.payment && (
                              <p className="text-[11px] text-[#526575] dark:text-[#94A3B8] mt-0.5">
                                {order.payment.method === 'mpesa' ? 'M-Pesa' : 'e-Mola'} · {order.payment.reference}
                              </p>
                            )}
                          </td>
                          <td className="py-4 px-5 text-right">
                            {order.status === 'pending' ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmingOrderId(
                                      confirmingOrderId === order.id ? null : order.id
                                    );
                                    setPayAmount(String(order.agreedPrice));
                                    setPayReference('');
                                  }}
                                  className="px-3.5 py-1.5 rounded-full bg-[#217346] hover:bg-[#1a5c38] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => cancelOrderByAdmin(order.id)}
                                  className="px-3 py-1.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold text-[#526575] dark:text-[#CBD5E1] hover:text-[#B42318] cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : order.origin === 'whatsapp_link' &&
                              order.status === 'confirmed' ? (
                              <span className="text-xs text-[#006C98] dark:text-[#66C7F0] font-semibold">
                                {order.activationUsedAt
                                  ? 'Link activado'
                                  : order.activationToken
                                    ? 'Link activo (48h)'
                                    : 'Sem link'}
                              </span>
                            ) : (
                              <span className="text-xs text-[#526575] dark:text-[#94A3B8]">
                                —
                              </span>
                            )}
                          </td>
                        </tr>

                        {/* Linha expansível para confirmar pagamento */}
                        {order.status === 'pending' &&
                          confirmingOrderId === order.id && (
                            <tr className="bg-[#F5F8FB] dark:bg-[#0D1720]">
                              <td colSpan={6} className="p-4">
                                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                                  <div>
                                    <label className="block text-xs font-medium mb-1">
                                      Método
                                    </label>
                                    <select
                                      value={payMethod}
                                      onChange={(e) =>
                                        setPayMethod(e.target.value as PaymentMethod)
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#16222E] text-sm"
                                    >
                                      <option value="mpesa">M-Pesa</option>
                                      <option value="emola">e-Mola</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium mb-1">
                                      Valor recebido (MZN)
                                    </label>
                                    <input
                                      type="number"
                                      value={payAmount}
                                      onChange={(e) => setPayAmount(e.target.value)}
                                      className="w-full px-3 py-2 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#16222E] text-sm tabular-nums"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium mb-1">
                                      Referência da transacção
                                    </label>
                                    <input
                                      type="text"
                                      value={payReference}
                                      onChange={(e) => setPayReference(e.target.value)}
                                      placeholder="Ex.: MP261127.1422"
                                      className="w-full px-3 py-2 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#16222E] text-sm"
                                    />
                                  </div>
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={submittingPay}
                                      onClick={() => handleConfirmPayment(order)}
                                      className="flex-1 px-3 py-2 rounded-full bg-[#217346] text-white text-xs font-semibold cursor-pointer"
                                    >
                                      {submittingPay
                                        ? 'A confirmar...'
                                        : 'Confirmar e libertar'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmingOrderId(null)}
                                      className="px-3 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                                    >
                                      Fechar
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}

                        {/* Linha expansível para gerir link de activação 48h */}
                        {order.status === 'confirmed' &&
                          order.origin === 'whatsapp_link' &&
                          !order.activationUsedAt && (
                            <tr className="bg-[#EAF7FD]/50 dark:bg-[#006C98]/10">
                              <td colSpan={6} className="px-5 py-3.5">
                                {order.activationToken ? (
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] inline-flex items-center gap-1.5">
                                        <KeyRound size={13} />
                                        Link de activação (expira:{' '}
                                        {order.activationExpiresAt
                                          ? formatDateMZ(order.activationExpiresAt)
                                          : '48h'}
                                        )
                                      </p>
                                      <p className="text-xs font-mono truncate mt-0.5 text-[#152635] dark:text-[#CBD5E1]">
                                        {activationUrl}
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="button"
                                        onClick={() => copyText(activationUrl, order.id)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-[#16222E] border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                                      >
                                        {copiedId === order.id ? (
                                          <Check size={12} />
                                        ) : (
                                          <Copy size={12} />
                                        )}
                                        {copiedId === order.id ? 'Copiado' : 'Copiar'}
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
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#006C98] text-white text-xs font-semibold"
                                        >
                                          <MessageCircle size={12} />
                                          WhatsApp
                                          <ExternalLink size={11} />
                                        </a>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          regenerateActivationLinkByAdmin(order)
                                        }
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-[#16222E] border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] cursor-pointer"
                                      >
                                        <RefreshCw size={12} />
                                        Gerar novo
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          invalidateActivationLinkByAdmin(order)
                                        }
                                        className="px-3 py-1.5 rounded-full bg-white dark:bg-[#16222E] border border-[#F7C6C2] dark:border-[#7F1D1D] text-xs font-semibold text-[#B42318] dark:text-[#F87171] cursor-pointer"
                                      >
                                        Invalidar
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-xs text-[#8A5700] dark:text-[#FCD34D]">
                                      Link de activação invalidado ou ausente.
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        regenerateActivationLinkByAdmin(order)
                                      }
                                      className="px-3.5 py-1.5 rounded-full bg-[#006C98] text-white text-xs font-semibold cursor-pointer"
                                    >
                                      Gerar novo link (48h)
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Lista de Cartões Mobile / Tablet */}
          <div className="lg:hidden space-y-4">
            {filteredOrders.map((order) => {
              const meta = ORDER_STATUS_META[order.status];
              const client = order.userId
                ? userMap.get(order.userId)
                : undefined;
              const activationUrl = order.activationToken
                ? `${window.location.origin}/activar/${order.activationToken}`
                : '';

              return (
                <div
                  key={order.id}
                  className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                        <strong className="text-[#152635] dark:text-[#F1F5F9] tabular-nums">
                          {order.code}
                        </strong>{' '}
                        · {formatDateMZ(order.createdAt)}
                      </p>
                      <p className="text-base font-bold text-[#152635] dark:text-[#F1F5F9]">
                        {order.ebookTitle}
                      </p>
                      <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                        {client
                          ? `${client.name} (${client.email})`
                          : order.userId || 'Sem conta'}
                        {order.buyerPhone ? ` · ${order.buyerPhone}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-semibold" style={{ color: meta.color }}>
                        {meta.label}
                      </p>
                      <p className="text-base font-bold text-[#152635] dark:text-[#F1F5F9] tabular-nums mt-1">
                        {formatMZN(order.agreedPrice)}
                      </p>
                    </div>
                  </div>

                  {order.payment && (
                    <p className="text-xs text-[#217346] dark:text-[#4ADE80] bg-[#EBF7F0] dark:bg-[#217346]/20 rounded-xl px-3 py-2">
                      {order.payment.method === 'mpesa' ? 'M-Pesa' : 'e-Mola'} (
                      {formatMZN(order.payment.amount)}) · Ref:{' '}
                      <strong>{order.payment.reference}</strong>
                    </p>
                  )}

                  {order.status === 'pending' && (
                    <div className="pt-3 border-t border-[#D6E1E9]/70 dark:border-[#243444] space-y-3">
                      {confirmingOrderId === order.id ? (
                        <div className="space-y-3">
                          <select
                            value={payMethod}
                            onChange={(e) =>
                              setPayMethod(e.target.value as PaymentMethod)
                            }
                            className="w-full px-3 py-2 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm"
                          >
                            <option value="mpesa">M-Pesa</option>
                            <option value="emola">e-Mola</option>
                          </select>
                          <input
                            type="number"
                            value={payAmount}
                            onChange={(e) => setPayAmount(e.target.value)}
                            placeholder="Valor recebido (MZN)"
                            className="w-full px-3 py-2 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm tabular-nums"
                          />
                          <input
                            type="text"
                            value={payReference}
                            onChange={(e) => setPayReference(e.target.value)}
                            placeholder="Referência da transacção..."
                            className="w-full px-3 py-2 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={submittingPay}
                              onClick={() => handleConfirmPayment(order)}
                              className="flex-1 py-2.5 rounded-full bg-[#217346] text-white text-xs font-semibold cursor-pointer"
                            >
                              {submittingPay
                                ? 'A confirmar...'
                                : 'Confirmar e libertar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingOrderId(null)}
                              className="px-4 py-2.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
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
                              setConfirmingOrderId(order.id);
                              setPayAmount(String(order.agreedPrice));
                              setPayReference('');
                            }}
                            className="px-4 py-2 rounded-full bg-[#217346] text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirmar pagamento
                          </button>
                          <button
                            type="button"
                            onClick={() => cancelOrderByAdmin(order.id)}
                            className="px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                          >
                            Cancelar pedido
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {order.status === 'confirmed' &&
                    order.origin === 'whatsapp_link' &&
                    !order.activationUsedAt && (
                      <div className="pt-3 border-t border-[#D6E1E9]/70 dark:border-[#243444] space-y-2">
                        {order.activationToken ? (
                          <div className="p-3 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/20 space-y-2">
                            <p className="text-xs font-semibold text-[#006C98] dark:text-[#66C7F0]">
                              Link de activação (48h)
                            </p>
                            <p className="text-[11px] font-mono break-all">
                              {activationUrl}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => copyText(activationUrl, order.id)}
                                className="px-3 py-1.5 rounded-full bg-white dark:bg-[#16222E] text-xs font-semibold cursor-pointer"
                              >
                                {copiedId === order.id ? 'Copiado' : 'Copiar link'}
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
                                  className="px-3 py-1.5 rounded-full bg-[#006C98] text-white text-xs font-semibold"
                                >
                                  Enviar WhatsApp
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  regenerateActivationLinkByAdmin(order)
                                }
                                className="px-3 py-1.5 rounded-full bg-white dark:bg-[#16222E] text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] cursor-pointer"
                              >
                                Gerar novo
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  invalidateActivationLinkByAdmin(order)
                                }
                                className="px-3 py-1.5 rounded-full bg-white dark:bg-[#16222E] text-xs font-semibold text-[#B42318] dark:text-[#F87171] cursor-pointer"
                              >
                                Invalidar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => regenerateActivationLinkByAdmin(order)}
                            className="px-4 py-2 rounded-full bg-[#006C98] text-white text-xs font-semibold cursor-pointer"
                          >
                            Gerar novo link (48h)
                          </button>
                        )}
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
