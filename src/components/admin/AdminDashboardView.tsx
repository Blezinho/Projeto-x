import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  TrendingUp,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  Ebook,
  Entitlement,
  formatMZN,
  Order,
  Refund,
  UserProfile,
} from '../../types';
import { AdminView, DashboardPeriod } from './adminTypes';

interface AdminDashboardViewProps {
  ebooks: Ebook[];
  orders: Order[];
  entitlements: Entitlement[];
  refunds: Refund[];
  users: UserProfile[];
  period: DashboardPeriod;
  onChangePeriod: (period: DashboardPeriod) => void;
  onNavigate: (view: AdminView) => void;
}

function getPeriodRange(period: DashboardPeriod): {
  start: Date;
  end: Date;
  label: string;
} {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  if (period === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return { start, end, label: 'Hoje' };
  }
  if (period === '7d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    return { start, end, label: 'Últimos 7 dias' };
  }
  if (period === '30d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    return { start, end, label: 'Últimos 30 dias' };
  }
  // Mês passado
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
  const lastMonthEnd = new Date(
    now.getFullYear(),
    now.getMonth(),
    0,
    23,
    59,
    59,
    999
  );
  return { start, end: lastMonthEnd, label: 'Mês passado' };
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AdminDashboardView({
  ebooks,
  orders,
  entitlements,
  refunds,
  users,
  period,
  onChangePeriod,
  onNavigate,
}: AdminDashboardViewProps) {
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );
  const pendingRefundsCount = useMemo(
    () => refunds.filter((r) => r.status === 'pending').length,
    [refunds]
  );

  const metrics = useMemo(() => {
    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    const { start, end, label } = getPeriodRange(period);

    const confirmedOrders = orders.filter((o) => o.status === 'confirmed');

    const salesLast30Days = confirmedOrders.filter((o) => {
      const dt = new Date(o.payment?.confirmedAt || o.createdAt);
      return dt >= thirtyDaysAgo && dt <= now;
    }).length;

    const confirmedInPeriod = confirmedOrders.filter((o) => {
      const dt = new Date(o.payment?.confirmedAt || o.createdAt);
      return dt >= start && dt <= end;
    });

    const revenueInPeriod = confirmedInPeriod.reduce(
      (sum, o) => sum + (o.payment?.amount ?? o.agreedPrice ?? 0),
      0
    );

    const activeAccessCount = entitlements.filter(
      (e) => e.status === 'active'
    ).length;

    const newClientsInPeriod = users.filter((u) => {
      if (u.role === 'admin') return false;
      const dt = new Date(u.createdAt);
      return dt >= start && dt <= end;
    }).length;

    // Construir pontos diários para o gráfico de receita por dia
    const dayBuckets: {
      key: string;
      shortLabel: string;
      fullLabel: string;
      revenue: number;
      salesCount: number;
    }[] = [];

    const cursor = new Date(start);
    cursor.setHours(0, 0, 0, 0);
    const limitEnd = new Date(end);
    limitEnd.setHours(0, 0, 0, 0);

    const bucketMap = new Map<
      string,
      { revenue: number; salesCount: number }
    >();

    for (const ord of confirmedInPeriod) {
      const dt = new Date(ord.payment?.confirmedAt || ord.createdAt);
      const key = toDayKey(dt);
      const prev = bucketMap.get(key) || { revenue: 0, salesCount: 0 };
      prev.revenue += ord.payment?.amount ?? ord.agreedPrice ?? 0;
      prev.salesCount += 1;
      bucketMap.set(key, prev);
    }

    while (cursor <= limitEnd) {
      const key = toDayKey(cursor);
      const stats = bucketMap.get(key) || { revenue: 0, salesCount: 0 };
      const dayNum = String(cursor.getDate()).padStart(2, '0');
      const monthShort = cursor.toLocaleDateString('pt-MZ', { month: 'short' });
      dayBuckets.push({
        key,
        shortLabel: `${dayNum}/${cursor.getMonth() + 1}`,
        fullLabel: `${dayNum} ${monthShort}`,
        revenue: stats.revenue,
        salesCount: stats.salesCount,
      });
      cursor.setDate(cursor.getDate() + 1);
    }

    // E-books mais vendidos (ordenados por vendas e receita real)
    const revenueByEbook = new Map<string, number>();
    for (const ord of confirmedOrders) {
      revenueByEbook.set(
        ord.ebookId,
        (revenueByEbook.get(ord.ebookId) || 0) +
          (ord.payment?.amount ?? ord.agreedPrice ?? 0)
      );
    }

    const topEbooks = [...ebooks]
      .sort((a, b) => b.salesCount - a.salesCount)
      .slice(0, 5)
      .map((book) => ({
        book,
        revenue:
          revenueByEbook.get(book.id) || book.salesCount * (book.price || 0),
      }));

    return {
      periodLabel: label,
      salesLast30Days,
      revenueInPeriod,
      confirmedPeriodCount: confirmedInPeriod.length,
      activeAccessCount,
      newClientsInPeriod,
      dayBuckets,
      topEbooks,
    };
  }, [ebooks, orders, entitlements, users, period]);

  const maxDailyRevenue = Math.max(
    1,
    ...metrics.dayBuckets.map((d) => d.revenue)
  );

  const periodOptions: { id: DashboardPeriod; label: string }[] = [
    { id: 'today', label: 'Hoje' },
    { id: '7d', label: '7 dias' },
    { id: '30d', label: '30 dias' },
    { id: 'last_month', label: 'Mês passado' },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Faixas de aviso em amarelo-claro (só quando houver algo a fazer) */}
      {(pendingOrdersCount > 0 || pendingRefundsCount > 0) && (
        <div className="space-y-3">
          {pendingOrdersCount > 0 && (
            <div className="rounded-[18px] bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-sm font-medium text-[#8A5700] dark:text-[#FCD34D]">
                <AlertTriangle size={18} className="shrink-0" />
                <span>
                  {pendingOrdersCount === 1
                    ? 'Tens 1 pedido a aguardar confirmação de pagamento'
                    : `Tens ${pendingOrdersCount} pedidos a aguardar confirmação de pagamento`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('sales-confirm')}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#8A5700] dark:text-[#FCD34D] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Confirmar pagamentos
                <ArrowRight size={15} />
              </button>
            </div>
          )}

          {pendingRefundsCount > 0 && (
            <div className="rounded-[18px] bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-sm font-medium text-[#8A5700] dark:text-[#FCD34D]">
                <AlertTriangle size={18} className="shrink-0" />
                <span>
                  {pendingRefundsCount === 1
                    ? 'Tens 1 pedido de devolução por tratar'
                    : `Tens ${pendingRefundsCount} pedidos de devolução por tratar`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('refunds')}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#8A5700] dark:text-[#FCD34D] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tratar devoluções
                <ArrowRight size={15} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* 2. Título "Dashboard" e 3. Filtro de período em pílula */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[30px] font-bold text-[#152635] dark:text-[#F1F5F9] tracking-tight">
            Dashboard
          </h1>
          <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
            Resumo financeiro, vendas e leitura digital em Moçambique.
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filtrar período do dashboard"
        >
          {periodOptions.map((opt) => {
            const active = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setHoveredBarIndex(null);
                  onChangePeriod(opt.id);
                }}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#006C98] text-white shadow-xs'
                    : 'bg-white dark:bg-[#16222E] text-[#526575] dark:text-[#CBD5E1] border border-[#D6E1E9] dark:border-[#243444] hover:border-[#25A7E0] hover:text-[#152635] dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Cartões grandes, 1 por linha no telemóvel, número em destaque + linha fina + descrição */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {/* Cartão 1: Total de vendas (últimos 30 dias) */}
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-[#526575] dark:text-[#94A3B8]">
              Total de vendas (últimos 30 dias)
            </span>
            <span className="w-9 h-9 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/25 flex items-center justify-center shrink-0">
              <TrendingUp size={18} color="#25A7E0" />
            </span>
          </div>
          <p className="mt-4 text-3xl sm:text-4xl font-bold text-[#152635] dark:text-[#F1F5F9] tabular-nums">
            {metrics.salesLast30Days}
          </p>
          <div className="mt-4 pt-3 border-t border-[#D6E1E9]/80 dark:border-[#243444]">
            <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
              Pedidos confirmados nos últimos 30 dias
            </p>
          </div>
        </div>

        {/* Cartão 2: Total recebido em MZN */}
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-[#526575] dark:text-[#94A3B8]">
              Total recebido em MZN
            </span>
            <span className="w-9 h-9 rounded-xl bg-[#EBF7F0] dark:bg-[#217346]/25 flex items-center justify-center shrink-0">
              <Wallet size={18} className="text-[#217346] dark:text-[#4ADE80]" />
            </span>
          </div>
          <p className="mt-4 text-3xl sm:text-4xl font-bold text-[#152635] dark:text-[#F1F5F9] tabular-nums">
            {formatMZN(metrics.revenueInPeriod)}
          </p>
          <div className="mt-4 pt-3 border-t border-[#D6E1E9]/80 dark:border-[#243444]">
            <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
              Recebido via M-Pesa e e-Mola ({metrics.periodLabel.toLowerCase()})
            </p>
          </div>
        </div>

        {/* Cartão 3: Pedidos pendentes */}
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-[#526575] dark:text-[#94A3B8]">
              Pedidos pendentes
            </span>
            <span className="w-9 h-9 rounded-xl bg-[#FEF7E6] dark:bg-[#8A5700]/25 flex items-center justify-center shrink-0">
              <Clock size={18} className="text-[#8A5700] dark:text-[#FBBF24]" />
            </span>
          </div>
          <p className="mt-4 text-3xl sm:text-4xl font-bold text-[#8A5700] dark:text-[#FBBF24] tabular-nums">
            {pendingOrdersCount}
          </p>
          <div className="mt-4 pt-3 border-t border-[#D6E1E9]/80 dark:border-[#243444] flex items-center justify-between gap-2">
            <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
              A aguardar comprovativo pelo WhatsApp
            </p>
            {pendingOrdersCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('sales-confirm')}
                className="text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] hover:underline shrink-0 cursor-pointer"
              >
                Abrir
              </button>
            )}
          </div>
        </div>

        {/* Cartão 4: Acessos activos */}
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-[#526575] dark:text-[#94A3B8]">
              Acessos activos
            </span>
            <span className="w-9 h-9 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/25 flex items-center justify-center shrink-0">
              <CheckCircle2 size={18} color="#25A7E0" />
            </span>
          </div>
          <p className="mt-4 text-3xl sm:text-4xl font-bold text-[#152635] dark:text-[#F1F5F9] tabular-nums">
            {metrics.activeAccessCount}
          </p>
          <div className="mt-4 pt-3 border-t border-[#D6E1E9]/80 dark:border-[#243444]">
            <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
              Leituras activas associadas às contas
            </p>
          </div>
        </div>

        {/* Cartão 5: Clientes novos */}
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6 flex flex-col justify-between md:col-span-2 xl:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-[#526575] dark:text-[#94A3B8]">
              Clientes novos
            </span>
            <span className="w-9 h-9 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/25 flex items-center justify-center shrink-0">
              <UserPlus size={18} color="#25A7E0" />
            </span>
          </div>
          <p className="mt-4 text-3xl sm:text-4xl font-bold text-[#152635] dark:text-[#F1F5F9] tabular-nums">
            {metrics.newClientsInPeriod}
          </p>
          <div className="mt-4 pt-3 border-t border-[#D6E1E9]/80 dark:border-[#243444] flex items-center justify-between gap-2">
            <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
              Contas criadas em {metrics.periodLabel.toLowerCase()}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('clients-access')}
              className="text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] hover:underline shrink-0 cursor-pointer"
            >
              Ver clientes
            </button>
          </div>
        </div>
      </div>

      {/* 5. Gráfico de receita por dia + E-books mais vendidos */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Gráfico de receita por dia */}
        <section className="xl:col-span-7 rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#D6E1E9]/70 dark:border-[#243444]">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#152635] dark:text-[#F1F5F9]">
                Receita por dia
              </h2>
              <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                {metrics.periodLabel} · {metrics.confirmedPeriodCount}{' '}
                {metrics.confirmedPeriodCount === 1
                  ? 'venda confirmada'
                  : 'vendas confirmadas'}
              </p>
            </div>
            <div className="text-left sm:text-right">
              {hoveredBarIndex !== null && metrics.dayBuckets[hoveredBarIndex] ? (
                <div className="text-xs">
                  <p className="font-bold text-[#006C98] dark:text-[#66C7F0] tabular-nums">
                    {formatMZN(metrics.dayBuckets[hoveredBarIndex].revenue)}
                  </p>
                  <p className="text-[#526575] dark:text-[#94A3B8]">
                    {metrics.dayBuckets[hoveredBarIndex].fullLabel} ·{' '}
                    {metrics.dayBuckets[hoveredBarIndex].salesCount} pedidos
                  </p>
                </div>
              ) : (
                <div className="text-xs">
                  <p className="font-bold text-[#152635] dark:text-[#F1F5F9] tabular-nums">
                    {formatMZN(metrics.revenueInPeriod)}
                  </p>
                  <p className="text-[#526575] dark:text-[#94A3B8]">
                    Total do período
                  </p>
                </div>
              )}
            </div>
          </div>

          {metrics.revenueInPeriod === 0 ? (
            <div className="py-14 text-center space-y-2">
              <p className="text-sm font-semibold text-[#152635] dark:text-[#F1F5F9]">
                Sem receita confirmada neste período
              </p>
              <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                Quando confirmares pagamentos M-Pesa ou e-Mola, a receita diária aparece aqui.
              </p>
            </div>
          ) : (
            <div className="pt-6">
              <div className="h-52 flex items-end gap-1.5 sm:gap-2 border-b border-[#D6E1E9] dark:border-[#243444] pb-2">
                {metrics.dayBuckets.map((bucket, idx) => {
                  const pct =
                    bucket.revenue > 0
                      ? Math.max(8, Math.round((bucket.revenue / maxDailyRevenue) * 100))
                      : 3;
                  const isHovered = hoveredBarIndex === idx;
                  return (
                    <button
                      key={bucket.key}
                      type="button"
                      onMouseEnter={() => setHoveredBarIndex(idx)}
                      onMouseLeave={() => setHoveredBarIndex(null)}
                      onClick={() => setHoveredBarIndex(idx)}
                      aria-label={`${bucket.fullLabel}: ${formatMZN(bucket.revenue)}`}
                      className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none"
                    >
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full max-w-[28px] rounded-t-lg transition-all duration-150 ${
                          bucket.revenue === 0
                            ? 'bg-[#D6E1E9]/50 dark:bg-[#243444]/60'
                            : isHovered
                              ? 'bg-[#006C98]'
                              : 'bg-[#25A7E0] group-hover:bg-[#006C98]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Etiquetas do eixo X */}
              <div className="mt-2 flex items-center justify-between text-[11px] text-[#526575] dark:text-[#94A3B8] tabular-nums">
                <span>{metrics.dayBuckets[0]?.shortLabel}</span>
                {metrics.dayBuckets.length > 2 && (
                  <span>
                    {
                      metrics.dayBuckets[
                        Math.floor(metrics.dayBuckets.length / 2)
                      ]?.shortLabel
                    }
                  </span>
                )}
                <span>
                  {metrics.dayBuckets[metrics.dayBuckets.length - 1]?.shortLabel}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* E-books mais vendidos */}
        <section className="xl:col-span-5 rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#D6E1E9]/70 dark:border-[#243444]">
              <h2 className="text-base sm:text-lg font-bold text-[#152635] dark:text-[#F1F5F9]">
                E-books mais vendidos
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('ebooks-list')}
                className="text-xs font-semibold text-[#006C98] dark:text-[#66C7F0] hover:underline cursor-pointer"
              >
                Ver todos
              </button>
            </div>

            {metrics.topEbooks.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <BookOpen
                  size={24}
                  className="mx-auto text-[#526575] dark:text-[#94A3B8]"
                />
                <p className="text-sm text-[#526575] dark:text-[#94A3B8]">
                  Ainda não existem e-books no catálogo.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('ebooks-new')}
                  className="px-4 py-2 rounded-full bg-[#006C98] text-white text-xs font-semibold cursor-pointer"
                >
                  Criar primeiro e-book
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#D6E1E9]/70 dark:divide-[#243444]">
                {metrics.topEbooks.map(({ book, revenue }, index) => (
                  <li
                    key={book.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-bold text-[#526575] dark:text-[#94A3B8] tabular-nums w-4 shrink-0">
                        {index + 1}.
                      </span>
                      <div className="w-9 aspect-[2/3] rounded-lg bg-[#EAF7FD] dark:bg-[#1C2C3B] border border-[#D6E1E9] dark:border-[#243444] overflow-hidden shrink-0">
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
                        <p className="text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] truncate">
                          {book.title}
                        </p>
                        <p className="text-xs text-[#526575] dark:text-[#94A3B8] truncate">
                          {book.niche} · {book.fileType.toUpperCase()}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-[#006C98] dark:text-[#66C7F0] tabular-nums">
                        {book.salesCount} vendas
                      </p>
                      <p className="text-xs text-[#526575] dark:text-[#94A3B8] tabular-nums">
                        {formatMZN(revenue)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
