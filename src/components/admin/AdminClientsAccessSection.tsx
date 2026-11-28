import React, { useMemo, useState } from 'react';
import { History, Plus, RotateCcw, Search } from 'lucide-react';
import {
  grantManualEntitlementByAdmin,
  restoreEntitlementByAdmin,
  revokeEntitlementByAdmin,
} from '../../lib/admin';
import {
  Ebook,
  ENTITLEMENT_STATUS_META,
  Entitlement,
  EntitlementStatus,
  formatDateMZ,
  UserProfile,
} from '../../types';

interface AdminClientsAccessSectionProps {
  users: UserProfile[];
  entitlements: Entitlement[];
  ebooks: Ebook[];
  userMap: Map<string, UserProfile>;
  ebookMap: Map<string, Ebook>;
  adminEmail: string;
  onFeedback: (fb: { type: 'success' | 'error' | 'warning'; text: string }) => void;
}

export function AdminClientsAccessSection({
  users,
  entitlements,
  ebooks,
  userMap,
  ebookMap,
  adminEmail,
  onFeedback,
}: AdminClientsAccessSectionProps) {
  const [viewMode, setViewMode] = useState<'acessos' | 'clientes'>('acessos');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EntitlementStatus>('all');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const [showGrantForm, setShowGrantForm] = useState(false);
  const [grantUserId, setGrantUserId] = useState('');
  const [grantEbookId, setGrantEbookId] = useState('');
  const [grantReason, setGrantReason] = useState('');
  const [submittingGrant, setSubmittingGrant] = useState(false);

  const [actionEntId, setActionEntId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<'revoke' | 'restore'>('revoke');
  const [actionReason, setActionReason] = useState('');
  const [submittingEntAction, setSubmittingEntAction] = useState(false);

  const filteredEntitlements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entitlements.filter((ent) => {
      if (statusFilter !== 'all' && ent.status !== statusFilter) return false;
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
  }, [entitlements, statusFilter, search, userMap, ebookMap]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => {
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.phone && u.phone.toLowerCase().includes(q))
        );
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [users, search]);

  const activeCountByUser = useMemo(() => {
    const map = new Map<string, number>();
    for (const ent of entitlements) {
      if (ent.status === 'active') {
        map.set(ent.userId, (map.get(ent.userId) || 0) + 1);
      }
    }
    return map;
  }, [entitlements]);

  async function handleGrantManual(e: React.FormEvent) {
    e.preventDefault();
    if (!grantUserId || !grantEbookId || !grantReason.trim()) {
      onFeedback({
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
        adminEmail,
      });
      setShowGrantForm(false);
      setGrantReason('');
      onFeedback({
        type: 'success',
        text: 'Acesso concedido e registado no histórico.',
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao conceder acesso.',
      });
    } finally {
      setSubmittingGrant(false);
    }
  }

  async function handleEntitlementAction(ent: Entitlement) {
    if (!actionReason.trim()) {
      onFeedback({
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
          adminEmail,
        });
        onFeedback({ type: 'success', text: 'Acesso revogado com sucesso.' });
      } else {
        await restoreEntitlementByAdmin({
          entitlement: ent,
          reason: actionReason,
          adminEmail,
        });
        onFeedback({
          type: 'success',
          text: 'Acesso restaurado sem reiniciar o prazo de garantia.',
        });
      }
      setActionEntId(null);
      setActionReason('');
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao actualizar acesso.',
      });
    } finally {
      setSubmittingEntAction(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
            Clientes e acessos
          </h1>
          <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
            Consulta contas registadas, concede acessos manuais ou revoga/restaura direitos de leitura.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowGrantForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus size={16} />
          Conceder acesso manual
        </button>
      </div>

      {showGrantForm && (
        <form
          onSubmit={handleGrantManual}
          className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9] dark:border-[#243444] shadow-sm p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Cliente</label>
            <select
              required
              value={grantUserId}
              onChange={(e) => setGrantUserId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm"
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
            <label className="block text-xs font-medium mb-1">E-book</label>
            <select
              required
              value={grantEbookId}
              onChange={(e) => setGrantEbookId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm"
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
            <label className="block text-xs font-medium mb-1">Motivo</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                placeholder="Ex.: Cortesia / migração"
                className="w-full px-3 py-2.5 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm"
              />
              <button
                type="submit"
                disabled={submittingGrant}
                className="px-4 py-2.5 rounded-full bg-[#006C98] text-white text-sm font-semibold shrink-0 cursor-pointer"
              >
                Conceder
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Pesquisa e alternância Acessos / Clientes */}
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
            placeholder="Pesquisar cliente, email, telefone ou e-book..."
            className="w-full pl-10 pr-4 py-2.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] text-sm focus:outline-none focus:border-[#006C98]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('acessos')}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer ${
              viewMode === 'acessos'
                ? 'bg-[#006C98] text-white'
                : 'bg-[#F5F8FB] dark:bg-[#0D1720] text-[#526575] dark:text-[#CBD5E1] border border-[#D6E1E9] dark:border-[#243444]'
            }`}
          >
            Acessos ({entitlements.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('clientes')}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer ${
              viewMode === 'clientes'
                ? 'bg-[#006C98] text-white'
                : 'bg-[#F5F8FB] dark:bg-[#0D1720] text-[#526575] dark:text-[#CBD5E1] border border-[#D6E1E9] dark:border-[#243444]'
            }`}
          >
            Clientes ({users.length})
          </button>

          {viewMode === 'acessos' && (
            <>
              <span className="text-[#D6E1E9] dark:text-[#243444] mx-1">|</span>
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'active', label: 'Activos' },
                  { id: 'revoked', label: 'Revogados' },
                ] as { id: 'all' | EntitlementStatus; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer ${
                    statusFilter === opt.id
                      ? 'bg-[#EAF7FD] dark:bg-[#006C98]/30 text-[#006C98] dark:text-[#66C7F0]'
                      : 'text-[#526575] dark:text-[#94A3B8] hover:text-[#152635] dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {viewMode === 'acessos' ? (
        filteredEntitlements.length === 0 ? (
          <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-10 text-center text-sm text-[#526575] dark:text-[#94A3B8]">
            Nenhum registo de acesso encontrado.
          </div>
        ) : (
          <>
            {/* Tabela Desktop Acessos */}
            <div className="hidden lg:block rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold text-[#526575] dark:text-[#94A3B8]">
                      <th className="py-3.5 px-5">Leitor</th>
                      <th className="py-3.5 px-4">E-book</th>
                      <th className="py-3.5 px-4">Libertado / Garantia</th>
                      <th className="py-3.5 px-4">Estado</th>
                      <th className="py-3.5 px-5 text-right">Acções</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6E1E9]/70 dark:divide-[#243444] text-sm">
                    {filteredEntitlements.map((ent) => {
                      const user = userMap.get(ent.userId);
                      const book = ebookMap.get(ent.ebookId);
                      const meta = ENTITLEMENT_STATUS_META[ent.status];
                      const historyOpen = expandedHistoryId === ent.id;
                      return (
                        <React.Fragment key={ent.id}>
                          <tr className="hover:bg-[#F5F8FB]/70 dark:hover:bg-[#1C2C3B]/40">
                            <td className="py-4 px-5">
                              <p className="font-semibold text-[#152635] dark:text-[#F1F5F9]">
                                {user ? user.name : ent.userId}
                              </p>
                              <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                                {user?.email || '—'}
                              </p>
                            </td>
                            <td className="py-4 px-4 font-semibold max-w-[240px] truncate">
                              {book?.title || ent.ebookId}
                            </td>
                            <td className="py-4 px-4 text-xs text-[#526575] dark:text-[#94A3B8]">
                              <p>{formatDateMZ(ent.grantedAt)}</p>
                              <p>Garantia até {formatDateMZ(ent.guaranteeEndsAt)}</p>
                            </td>
                            <td className="py-4 px-4">
                              <span
                                style={{ color: meta.color }}
                                className="text-xs font-semibold"
                              >
                                {meta.label}
                              </span>
                            </td>
                            <td className="py-4 px-5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedHistoryId(historyOpen ? null : ent.id)
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                                >
                                  <History size={12} />
                                  Histórico ({ent.history.length})
                                </button>
                                {ent.status === 'active' ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActionEntId(ent.id);
                                      setActionType('revoke');
                                      setActionReason('');
                                    }}
                                    className="px-3.5 py-1.5 rounded-full bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
                                  >
                                    Retirar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActionEntId(ent.id);
                                      setActionType('restore');
                                      setActionReason('');
                                    }}
                                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#006C98] text-white text-xs font-semibold cursor-pointer"
                                  >
                                    <RotateCcw size={12} />
                                    Restaurar
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>

                          {actionEntId === ent.id && (
                            <tr className="bg-[#F5F8FB] dark:bg-[#0D1720]">
                              <td colSpan={5} className="p-4">
                                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                                  <input
                                    type="text"
                                    value={actionReason}
                                    onChange={(e) => setActionReason(e.target.value)}
                                    placeholder={
                                      actionType === 'revoke'
                                        ? 'Motivo da revogação (obrigatório)...'
                                        : 'Motivo da restauração (obrigatório)...'
                                    }
                                    className="flex-1 px-3.5 py-2 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#16222E] text-sm"
                                  />
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={submittingEntAction}
                                      onClick={() => handleEntitlementAction(ent)}
                                      className={`px-4 py-2 rounded-full text-white text-xs font-semibold cursor-pointer ${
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
                                      className="px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}

                          {historyOpen && (
                            <tr className="bg-[#F5F8FB]/70 dark:bg-[#0D1720]">
                              <td colSpan={5} className="px-6 py-3.5">
                                <p className="text-xs font-semibold text-[#526575] dark:text-[#94A3B8] mb-1.5">
                                  Registo de alterações
                                </p>
                                <ul className="space-y-1">
                                  {ent.history.map((h, idx) => (
                                    <li
                                      key={idx}
                                      className="text-xs text-[#526575] dark:text-[#CBD5E1]"
                                    >
                                      <strong>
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

            {/* Cartões Mobile Acessos */}
            <div className="lg:hidden space-y-4">
              {filteredEntitlements.map((ent) => {
                const user = userMap.get(ent.userId);
                const book = ebookMap.get(ent.ebookId);
                const meta = ENTITLEMENT_STATUS_META[ent.status];
                return (
                  <div
                    key={ent.id}
                    className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <p className="text-base font-bold text-[#152635] dark:text-[#F1F5F9]">
                          {book?.title || ent.ebookId}
                        </p>
                        <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                          {user ? `${user.name} (${user.email})` : ent.userId}
                        </p>
                        <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                          Garantia até {formatDateMZ(ent.guaranteeEndsAt)}
                        </p>
                      </div>
                      <span
                        style={{ color: meta.color }}
                        className="text-xs font-semibold shrink-0"
                      >
                        {meta.label}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-[#D6E1E9]/70 dark:border-[#243444] flex flex-wrap gap-2">
                      {ent.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActionEntId(ent.id);
                            setActionType('revoke');
                            setActionReason('');
                          }}
                          className="px-4 py-2 rounded-full bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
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
                          className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[#006C98] text-white text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw size={12} />
                          Restaurar acesso
                        </button>
                      )}
                    </div>

                    {actionEntId === ent.id && (
                      <div className="pt-2 space-y-2">
                        <input
                          type="text"
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          placeholder="Motivo obrigatório..."
                          className="w-full px-3 py-2 rounded-xl border border-[#798B99] dark:border-[#33485C] bg-white dark:bg-[#0D1720] text-sm"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={submittingEntAction}
                            onClick={() => handleEntitlementAction(ent)}
                            className="flex-1 py-2 rounded-full bg-[#006C98] text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setActionEntId(null)}
                            className="px-4 py-2 rounded-full border border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-10 text-center text-sm text-[#526575] dark:text-[#94A3B8]">
          Nenhum cliente encontrado.
        </div>
      ) : (
        <>
          {/* Tabela Desktop Clientes */}
          <div className="hidden md:block rounded-[22px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D6E1E9] dark:border-[#243444] text-xs font-semibold text-[#526575] dark:text-[#94A3B8]">
                    <th className="py-3.5 px-5">Nome</th>
                    <th className="py-3.5 px-4">Email</th>
                    <th className="py-3.5 px-4">Telefone</th>
                    <th className="py-3.5 px-4 text-right">Acessos activos</th>
                    <th className="py-3.5 px-5">Registo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6E1E9]/70 dark:divide-[#243444] text-sm">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-4 px-5 font-semibold">{u.name}</td>
                      <td className="py-4 px-4 text-xs text-[#526575] dark:text-[#94A3B8]">
                        {u.email}
                      </td>
                      <td className="py-4 px-4 text-xs tabular-nums">
                        {u.phone || '—'}
                      </td>
                      <td className="py-4 px-4 text-right font-bold text-[#006C98] dark:text-[#66C7F0] tabular-nums">
                        {activeCountByUser.get(u.uid) || 0}
                      </td>
                      <td className="py-4 px-5 text-xs text-[#526575] dark:text-[#94A3B8]">
                        {formatDateMZ(u.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cartões Mobile Clientes */}
          <div className="md:hidden space-y-3">
            {filteredUsers.map((u) => (
              <div
                key={u.uid}
                className="rounded-[20px] bg-white dark:bg-[#16222E] border border-[#D6E1E9]/80 dark:border-[#243444] shadow-sm p-5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-[#152635] dark:text-[#F1F5F9]">
                    {u.name}
                  </p>
                  <span className="text-xs font-bold text-[#006C98] dark:text-[#66C7F0] tabular-nums">
                    {activeCountByUser.get(u.uid) || 0} acessos
                  </span>
                </div>
                <p className="text-xs text-[#526575] dark:text-[#94A3B8]">{u.email}</p>
                <p className="text-xs text-[#526575] dark:text-[#94A3B8]">
                  Tel: {u.phone || '—'} · Desde {formatDateMZ(u.createdAt)}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
