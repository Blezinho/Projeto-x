import { useMemo, useState } from 'react';
import { Download, Eye, EyeOff, Search, Star, Trash2 } from 'lucide-react';
import {
  ACTIVATION_LINK_HOURS,
  ADMIN_EMAIL,
  ADMIN_WHATSAPP,
  CURRENCY,
  GUARANTEE_DAYS,
} from '../../config';
import {
  deleteReviewByAdmin,
  setReviewHiddenByAdmin,
} from '../../lib/admin';
import {
  confirmRefundByAdmin,
  rejectRefundByAdmin,
} from '../../lib/refunds';
import {
  Ebook,
  Entitlement,
  formatDateMZ,
  formatMZN,
  Order,
  Refund,
  RefundStatus,
  Review,
  UserProfile,
} from '../../types';

interface RefundSectionProps {
  refunds: Refund[];
  orders: Order[];
  entitlements: Entitlement[];
  userMap: Map<string, UserProfile>;
  ebookMap: Map<string, Ebook>;
  adminEmail: string;
  onFeedback: (fb: { type: 'success' | 'error' | 'warning'; text: string }) => void;
}

export function AdminRefundsSection({
  refunds,
  orders,
  entitlements,
  userMap,
  ebookMap,
  adminEmail,
  onFeedback,
}: RefundSectionProps) {
  const [filter, setFilter] = useState<'all' | RefundStatus>('all');
  const [confirmingRefundId, setConfirmingRefundId] = useState<string | null>(null);
  const [refundRefInput, setRefundRefInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(
    () =>
      refunds.filter((r) => (filter === 'all' ? true : r.status === filter)),
    [refunds, filter]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
          Devoluções (Garantia de {GUARANTEE_DAYS} dias)
        </h1>
        <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
          Ao confirmar o reembolso M-Pesa ou e-Mola, o acesso é revogado automaticamente, o pedido passa a “Reembolsado” e a avaliação do cliente é ocultada.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `Todos (${refunds.length})` },
            { id: 'pending', label: 'Por tratar' },
            { id: 'completed', label: 'Reembolsados' },
            { id: 'rejected', label: 'Recusados' },
          ] as { id: 'all' | RefundStatus; label: string }[]
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilter(opt.id)}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer ${
              filter === opt.id
                ? 'bg-[#006C98] text-white'
                : 'bg-white dark:bg-[#16222E] text-[#526575] dark:text-[#CBD5E1] border border-[#D6E1E9] dark:border-[#243444]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-10 text-center text-sm text-[#526575] dark:text-[#94A3B8]">
          Sem pedidos de devolução para mostrar.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((refund) => {
            const user = userMap.get(refund.userId);
            const book = ebookMap.get(refund.ebookId);
            const order = orders.find((o) => o.id === refund.orderId);
            const ent = entitlements.find(
              (e) => e.userId === refund.userId && e.ebookId === refund.ebookId
            );
            const withinGuarantee = ent
              ? new Date(refund.requestedAt).getTime() <=
                new Date(ent.guaranteeEndsAt).getTime()
              : true;

            return (
              <div
                key={refund.id}
                className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                      <strong className="text-[#152635] dark:text-[#F1F5F9] tabular-nums">
                        {order?.code || refund.orderId}
                      </strong>{' '}
                      · Solicitado em {formatDateMZ(refund.requestedAt)} ·{' '}
                      <span
                        className={
                          withinGuarantee
                            ? 'text-[#217346] dark:text-[#4ADE80] font-semibold'
                            : 'text-[#B42318] dark:text-[#F87171] font-semibold'
                        }
                      >
                        {withinGuarantee
                          ? `Dentro da garantia (${GUARANTEE_DAYS} dias)`
                          : `Fora do prazo de ${GUARANTEE_DAYS} dias`}
                      </span>
                    </p>
                    <p className="text-base font-bold text-[#152635] dark:text-[#F1F5F9]">
                      {book?.title || order?.ebookTitle || refund.ebookId}
                    </p>
                    <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                      Cliente: {user ? `${user.name} (${user.email})` : refund.userId}
                      {order?.agreedPrice !== undefined
                        ? ` · ${formatMZN(order.agreedPrice)}`
                        : ''}
                    </p>
                    {refund.reason && (
                      <p className="text-xs bg-[#F5F8FB] dark:bg-[#0D1720] border border-[#D6E1E9] dark:border-[#243444] rounded-xl px-3 py-2 mt-2">
                        <strong>Motivo:</strong> {refund.reason}
                      </p>
                    )}
                  </div>

                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      refund.status === 'pending'
                        ? 'text-[#8A5700] dark:text-[#FBBF24]'
                        : refund.status === 'completed'
                          ? 'text-[#B42318] dark:text-[#F87171]'
                          : 'text-[#526575] dark:text-[#94A3B8]'
                    }`}
                  >
                    {refund.status === 'pending'
                      ? 'A aguardar análise'
                      : refund.status === 'completed'
                        ? 'Reembolsado'
                        : 'Recusado'}
                  </span>
                </div>

                {refund.status === 'completed' && refund.refundReference && (
                  <p className="text-xs text-[#B42318] dark:text-[#F87171]">
                    Referência: <strong>{refund.refundReference}</strong>
                    {refund.completedAt
                      ? ` · Confirmado em ${formatDateMZ(refund.completedAt)}`
                      : ''}
                  </p>
                )}

                {refund.status === 'pending' && (
                  <div className="pt-3 border-t border-[#D6E1E9]/70 dark:border-[#243444]">
                    {confirmingRefundId === refund.id ? (
                      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                        <input
                          type="text"
                          value={refundRefInput}
                          onChange={(e) => setRefundRefInput(e.target.value)}
                          placeholder="Referência da transferência M-Pesa / e-Mola..."
                          className="flex-1 px-3.5 py-2 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={async () => {
                              setSubmitting(true);
                              try {
                                await confirmRefundByAdmin({
                                  refund,
                                  refundReference: refundRefInput,
                                  adminEmail,
                                });
                                setConfirmingRefundId(null);
                                setRefundRefInput('');
                                onFeedback({
                                  type: 'success',
                                  text: 'Reembolso confirmado, acesso revogado e avaliação ocultada.',
                                });
                              } catch (err) {
                                onFeedback({
                                  type: 'error',
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Erro ao confirmar reembolso.',
                                });
                              } finally {
                                setSubmitting(false);
                              }
                            }}
                            className="px-4 py-2 rounded-full bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
                          >
                            {submitting ? 'A processar...' : 'Confirmar reembolso'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingRefundId(null)}
                            className="px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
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
                          className="px-4 py-2 rounded-full bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirmar reembolso
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await rejectRefundByAdmin(refund.id);
                            onFeedback({
                              type: 'warning',
                              text: 'Pedido de devolução recusado.',
                            });
                          }}
                          className="px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                        >
                          Recusar pedido
                        </button>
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
  );
}

interface ReviewsSectionProps {
  reviews: Review[];
  ebookMap: Map<string, Ebook>;
  onFeedback: (fb: { type: 'success' | 'error' | 'warning'; text: string }) => void;
}

export function AdminReviewsSection({
  reviews,
  ebookMap,
  onFeedback,
}: ReviewsSectionProps) {
  const [search, setSearch] = useState('');
  const [visibility, setVisibility] = useState<'all' | 'visible' | 'hidden'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (visibility === 'visible' && r.hidden) return false;
      if (visibility === 'hidden' && !r.hidden) return false;
      if (!q) return true;
      const bookTitle = ebookMap.get(r.ebookId)?.title || '';
      return (
        r.userName.toLowerCase().includes(q) ||
        bookTitle.toLowerCase().includes(q) ||
        (r.comment && r.comment.toLowerCase().includes(q))
      );
    });
  }, [reviews, visibility, search, ebookMap]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
          Avaliações de leitores
        </h1>
        <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
          Modera comentários verificados e actualiza automaticamente a média de estrelas na montra.
        </p>
      </div>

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
            placeholder="Pesquisar por leitor, e-book ou comentário..."
            className="w-full pl-10 pr-4 py-2.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] text-sm focus:outline-none focus:border-[#006C98]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `Todas (${reviews.length})` },
              { id: 'visible', label: 'Visíveis' },
              { id: 'hidden', label: 'Ocultas' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setVisibility(opt.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer ${
                visibility === opt.id
                  ? 'bg-[#006C98] text-white'
                  : 'bg-[#F5F8FB] dark:bg-[#0D1720] text-[#526575] dark:text-[#CBD5E1] border border-[#D6E1E9] dark:border-[#243444]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-10 text-center text-sm text-[#526575] dark:text-[#94A3B8]">
          Nenhuma avaliação encontrada.
        </div>
      ) : (
        <>
          <div className="hidden md:block rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold text-[#526575] dark:text-[#94A3B8]">
                    <th className="py-3.5 px-5">Leitor</th>
                    <th className="py-3.5 px-4">E-book</th>
                    <th className="py-3.5 px-4">Classificação</th>
                    <th className="py-3.5 px-4">Comentário</th>
                    <th className="py-3.5 px-4">Estado</th>
                    <th className="py-3.5 px-5 text-right">Acções</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6E1E9]/70 dark:divide-[#243444] text-sm">
                  {filtered.map((rev) => {
                    const book = ebookMap.get(rev.ebookId);
                    return (
                      <tr key={rev.id}>
                        <td className="py-4 px-5">
                          <p className="font-semibold">{rev.userName}</p>
                          <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                            {formatDateMZ(rev.updatedAt)}
                          </p>
                        </td>
                        <td className="py-4 px-4 font-medium max-w-[200px] truncate">
                          {book?.title || rev.ebookId}
                        </td>
                        <td className="py-4 px-4">
                          <span className="inline-flex items-center gap-1 font-bold text-[#F29A0A] tabular-nums">
                            <Star size={14} fill="#F29A0A" color="#F29A0A" />
                            {rev.rating}/5
                          </span>
                        </td>
                        <td className="py-4 px-4 text-xs text-[#526575] dark:text-[#CBD5E1] max-w-xs">
                          {rev.comment || 'Sem comentário escrito'}
                        </td>
                        <td className="py-4 px-4 text-xs font-semibold">
                          {rev.hidden ? (
                            <span className="text-[#8A5700] dark:text-[#FBBF24]">
                              Oculta
                            </span>
                          ) : (
                            <span className="text-[#217346] dark:text-[#4ADE80]">
                              Visível
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await setReviewHiddenByAdmin(rev, !rev.hidden);
                                onFeedback({
                                  type: 'success',
                                  text: rev.hidden
                                    ? 'Avaliação tornada visível.'
                                    : 'Avaliação ocultada e média recalculada.',
                                });
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                            >
                              {rev.hidden ? <Eye size={13} /> : <EyeOff size={13} />}
                              {rev.hidden ? 'Mostrar' : 'Ocultar'}
                            </button>
                            {confirmDeleteId === rev.id ? (
                              <div className="inline-flex gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteReviewByAdmin(rev);
                                    setConfirmDeleteId(null);
                                    onFeedback({
                                      type: 'success',
                                      text: 'Avaliação eliminada.',
                                    });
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
                                onClick={() => setConfirmDeleteId(rev.id)}
                                aria-label="Eliminar avaliação"
                                className="p-2 rounded-full border border-[#F7C6C2] dark:border-[#7F1D1D] text-[#B42318] dark:text-[#F87171] cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-4">
            {filtered.map((rev) => {
              const book = ebookMap.get(rev.ebookId);
              return (
                <div
                  key={rev.id}
                  className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm">{book?.title || rev.ebookId}</p>
                      <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                        {rev.userName} · {formatDateMZ(rev.updatedAt)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#F29A0A] tabular-nums">
                      <Star size={13} fill="#F29A0A" color="#F29A0A" />
                      {rev.rating}/5
                    </span>
                  </div>
                  <p className="text-xs text-[#526575] dark:text-[#CBD5E1]">
                    {rev.comment || 'Sem comentário escrito'}
                  </p>
                  <div className="pt-2 border-t border-[#D6E1E9]/70 dark:border-[#243444] flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setReviewHiddenByAdmin(rev, !rev.hidden)}
                      className="px-3.5 py-1.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                    >
                      {rev.hidden ? 'Mostrar na montra' : 'Ocultar avaliação'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteReviewByAdmin(rev)}
                      className="px-3.5 py-1.5 rounded-full border border-[#F7C6C2] dark:border-[#7F1D1D] text-xs font-semibold text-[#B42318] dark:text-[#F87171] cursor-pointer"
                    >
                      Eliminar
                    </button>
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

export function AdminReportsSection({
  orders,
  ebooks,
  refunds,
}: {
  orders: Order[];
  ebooks: Ebook[];
  refunds: Refund[];
}) {
  const summary = useMemo(() => {
    const confirmed = orders.filter((o) => o.status === 'confirmed');
    const mpesaRevenue = confirmed
      .filter((o) => o.payment?.method === 'mpesa')
      .reduce((s, o) => s + (o.payment?.amount ?? o.agreedPrice ?? 0), 0);
    const emolaRevenue = confirmed
      .filter((o) => o.payment?.method === 'emola')
      .reduce((s, o) => s + (o.payment?.amount ?? o.agreedPrice ?? 0), 0);
    const totalRevenue = confirmed.reduce(
      (s, o) => s + (o.payment?.amount ?? o.agreedPrice ?? 0),
      0
    );

    const byEbook = ebooks
      .map((book) => {
        const bookOrders = confirmed.filter((o) => o.ebookId === book.id);
        const rev = bookOrders.reduce(
          (s, o) => s + (o.payment?.amount ?? o.agreedPrice ?? 0),
          0
        );
        return {
          book,
          confirmedCount: bookOrders.length,
          revenue: rev,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    return {
      confirmedCount: confirmed.length,
      mpesaRevenue,
      emolaRevenue,
      totalRevenue,
      refundedCount: refunds.filter((r) => r.status === 'completed').length,
      byEbook,
    };
  }, [orders, ebooks, refunds]);

  function exportOrdersCsv() {
    const header = [
      'Codigo',
      'Data',
      'Ebook',
      'Origem',
      'Estado',
      'Metodo',
      'Valor_MZN',
      'Referencia',
    ];
    const rows = orders.map((o) => [
      o.code,
      o.createdAt,
      `"${o.ebookTitle.replace(/"/g, '""')}"`,
      o.origin,
      o.status,
      o.payment?.method || '',
      String(o.payment?.amount ?? o.agreedPrice ?? 0),
      o.payment?.reference || '',
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pagefy-vendas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
            Relatórios financeiros
          </h1>
          <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
            Resumo por método de pagamento, desempenho por e-book e exportação em CSV.
          </p>
        </div>

        <button
          type="button"
          onClick={exportOrdersCsv}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold cursor-pointer self-start sm:self-auto"
        >
          <Download size={16} />
          Exportar vendas (CSV)
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6">
          <p className="text-sm font-medium text-[#526575] dark:text-[#94A3B8]">
            Receita total confirmada
          </p>
          <p className="mt-3 text-3xl font-bold tabular-nums">
            {formatMZN(summary.totalRevenue)}
          </p>
          <p className="mt-3 pt-3 border-t border-[#D6E1E9]/70 dark:border-[#243444] text-xs text-[#526575] dark:text-[#94A3B8]">
            {summary.confirmedCount} vendas pagas · {summary.refundedCount} reembolsos
          </p>
        </div>

        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6">
          <p className="text-sm font-medium text-[#526575] dark:text-[#94A3B8]">
            Recebido por M-Pesa
          </p>
          <p className="mt-3 text-3xl font-bold text-[#006C98] dark:text-[#66C7F0] tabular-nums">
            {formatMZN(summary.mpesaRevenue)}
          </p>
          <p className="mt-3 pt-3 border-t border-[#D6E1E9]/70 dark:border-[#243444] text-xs text-[#526575] dark:text-[#94A3B8]">
            Confirmados via M-Pesa em MZN
          </p>
        </div>

        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6">
          <p className="text-sm font-medium text-[#526575] dark:text-[#94A3B8]">
            Recebido por e-Mola
          </p>
          <p className="mt-3 text-3xl font-bold text-[#217346] dark:text-[#4ADE80] tabular-nums">
            {formatMZN(summary.emolaRevenue)}
          </p>
          <p className="mt-3 pt-3 border-t border-[#D6E1E9]/70 dark:border-[#243444] text-xs text-[#526575] dark:text-[#94A3B8]">
            Confirmados via e-Mola em MZN
          </p>
        </div>
      </div>

      <div className="rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-[#D6E1E9] dark:border-[#243444]">
          <h2 className="text-base font-bold">Desempenho por e-book</h2>
        </div>
        <div className="divide-y divide-[#D6E1E9]/70 dark:divide-[#243444]">
          {summary.byEbook.map(({ book, confirmedCount, revenue }) => (
            <div
              key={book.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <p className="font-semibold">{book.title}</p>
                <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                  {book.niche} · Preço actual {formatMZN(book.price)}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="font-bold text-[#006C98] dark:text-[#66C7F0] tabular-nums">
                  {formatMZN(revenue)}
                </p>
                <p className="text-xs text-[#526575] dark:text-[#94A3B8] tabular-nums">
                  {confirmedCount} vendas confirmadas
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminSettingsSection({
  niches,
  onAddNiche,
}: {
  niches: string[];
  onAddNiche: (niche: string) => void;
}) {
  const [nicheInput, setNicheInput] = useState('');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
          Definições da plataforma
        </h1>
        <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
          Regras operacionais da Pagefy e gestão de nichos do catálogo.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6 space-y-4">
          <h2 className="text-base font-bold">Parâmetros activos</h2>
          <dl className="divide-y divide-[#D6E1E9]/70 dark:divide-[#243444] text-sm">
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#526575] dark:text-[#94A3B8]">
                Administrador autorizado
              </dt>
              <dd className="font-semibold">{ADMIN_EMAIL}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#526575] dark:text-[#94A3B8]">
                WhatsApp de atendimento
              </dt>
              <dd className="font-semibold tabular-nums">+{ADMIN_WHATSAPP}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#526575] dark:text-[#94A3B8]">Moeda padrão</dt>
              <dd className="font-semibold">{CURRENCY}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#526575] dark:text-[#94A3B8]">
                Prazo de garantia
              </dt>
              <dd className="font-semibold tabular-nums">{GUARANTEE_DAYS} dias</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#526575] dark:text-[#94A3B8]">
                Validade do link de activação
              </dt>
              <dd className="font-semibold tabular-nums">
                {ACTIVATION_LINK_HOURS} horas
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6 space-y-4">
          <h2 className="text-base font-bold">Nichos disponíveis</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!nicheInput.trim()) return;
              onAddNiche(nicheInput.trim());
              setNicheInput('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={nicheInput}
              onChange={(e) => setNicheInput(e.target.value)}
              placeholder="Adicionar novo nicho..."
              className="flex-1 px-3.5 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-[#006C98] text-white text-xs font-semibold cursor-pointer"
            >
              Adicionar
            </button>
          </form>

          <ul className="divide-y divide-[#D6E1E9]/70 dark:divide-[#243444] text-sm">
            {niches.map((n) => (
              <li key={n} className="py-2.5">
                {n}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
