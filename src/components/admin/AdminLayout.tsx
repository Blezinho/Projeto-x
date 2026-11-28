import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  RotateCcw,
  Settings,
  ShoppingBag,
  Star,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { ADMIN_WHATSAPP } from '../../config';
import { AdminThemeMode, AdminView } from './adminTypes';

interface NotificationSummary {
  pendingOrdersCount: number;
  pendingRefundsCount: number;
}

interface AdminLayoutProps {
  activeView: AdminView;
  onSelectView: (view: AdminView) => void;
  themeMode: AdminThemeMode;
  onToggleTheme: () => void;
  adminName: string;
  adminEmail: string;
  adminPhotoUrl?: string | null;
  notifications: NotificationSummary;
  onSignOut: () => void;
  children: React.ReactNode;
}

const VIEW_LABELS: Record<AdminView, string> = {
  dashboard: 'Dashboard',
  'ebooks-list': 'Todos os e-books',
  'ebooks-new': 'Novo e-book',
  'sales-orders': 'Pedidos',
  'sales-confirm': 'Confirmar pagamento',
  'sales-links': 'Links de activação',
  'clients-access': 'Clientes e acessos',
  refunds: 'Devoluções',
  reviews: 'Avaliações',
  reports: 'Relatórios',
  settings: 'Definições',
};

export function AdminLayout({
  activeView,
  onSelectView,
  themeMode,
  onToggleTheme,
  adminName,
  adminEmail,
  adminPhotoUrl,
  notifications,
  onSignOut,
  children,
}: AdminLayoutProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [ebooksMenuOpen, setEbooksMenuOpen] = useState(true);
  const [salesMenuOpen, setSalesMenuOpen] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);

  const totalAlerts =
    notifications.pendingOrdersCount + notifications.pendingRefundsCount;

  const initials = adminName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'PF';

  const whatsappHref = `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(
    'Olá suporte Pagefy! Preciso de apoio na gestão da plataforma.'
  )}`;

  function navigateTo(view: AdminView) {
    onSelectView(view);
    setMobileDrawerOpen(false);
    setNotifOpen(false);
  }

  function handleHamburgerClick() {
    if (window.innerWidth >= 1024) {
      setDesktopSidebarCollapsed((prev) => !prev);
    } else {
      setMobileDrawerOpen((prev) => !prev);
    }
  }

  const isEbooksActive =
    activeView === 'ebooks-list' || activeView === 'ebooks-new';
  const isSalesActive =
    activeView === 'sales-orders' ||
    activeView === 'sales-confirm' ||
    activeView === 'sales-links';

  const sidebarContent = (
    <div className="h-full flex flex-col bg-white dark:bg-[#131F2B] border-r border-[#D6E1E9] dark:border-[#243444]">
      {/* Topo da barra lateral: logo Pagefy */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#D6E1E9] dark:border-[#243444] shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('dashboard')}
          className="inline-flex items-center gap-2.5 text-[#152635] dark:text-[#F1F5F9] font-bold text-xl tracking-tight cursor-pointer"
        >
          <span className="w-9 h-9 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/25 border border-[#D6E1E9] dark:border-[#243444] flex items-center justify-center">
            <BookOpen size={19} color="#25A7E0" strokeWidth={2.2} />
          </span>
          <span>Pagefy</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          aria-label="Fechar menu lateral"
          className="lg:hidden p-2 rounded-xl text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] cursor-pointer"
        >
          <X size={20} />
        </button>
      </div>

      {/* Navegação principal */}
      <nav
        className="flex-1 overflow-y-auto px-3.5 py-4 space-y-1.5"
        aria-label="Menu do administrador"
      >
        {/* Dashboard */}
        <button
          type="button"
          onClick={() => navigateTo('dashboard')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
            activeView === 'dashboard'
              ? 'bg-[#006C98] text-white shadow-xs'
              : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
          }`}
        >
          <LayoutDashboard size={18} className="shrink-0" />
          <span className="truncate">Dashboard</span>
        </button>

        {/* E-books (com submenu) */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setEbooksMenuOpen((v) => !v)}
            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
              isEbooksActive
                ? 'bg-[#EAF7FD] dark:bg-[#006C98]/25 text-[#006C98] dark:text-[#66C7F0]'
                : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <BookOpen size={18} className="shrink-0" />
              <span className="truncate">E-books</span>
            </span>
            {ebooksMenuOpen ? (
              <ChevronDown size={16} className="shrink-0" />
            ) : (
              <ChevronRight size={16} className="shrink-0" />
            )}
          </button>

          {ebooksMenuOpen && (
            <div className="pl-9 pr-1 space-y-1">
              <button
                type="button"
                onClick={() => navigateTo('ebooks-list')}
                className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                  activeView === 'ebooks-list'
                    ? 'bg-[#006C98] text-white'
                    : 'text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
                }`}
              >
                Todos os e-books
              </button>
              <button
                type="button"
                onClick={() => navigateTo('ebooks-new')}
                className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                  activeView === 'ebooks-new'
                    ? 'bg-[#006C98] text-white'
                    : 'text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
                }`}
              >
                Novo e-book
              </button>
            </div>
          )}
        </div>

        {/* Vendas (com submenu) */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setSalesMenuOpen((v) => !v)}
            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
              isSalesActive
                ? 'bg-[#EAF7FD] dark:bg-[#006C98]/25 text-[#006C98] dark:text-[#66C7F0]'
                : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <ShoppingBag size={18} className="shrink-0" />
              <span className="truncate">Vendas</span>
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              {notifications.pendingOrdersCount > 0 && (
                <span className="text-[11px] font-bold text-[#8A5700] dark:text-[#FBBF24] tabular-nums">
                  {notifications.pendingOrdersCount}
                </span>
              )}
              {salesMenuOpen ? (
                <ChevronDown size={16} />
              ) : (
                <ChevronRight size={16} />
              )}
            </span>
          </button>

          {salesMenuOpen && (
            <div className="pl-9 pr-1 space-y-1">
              <button
                type="button"
                onClick={() => navigateTo('sales-orders')}
                className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                  activeView === 'sales-orders'
                    ? 'bg-[#006C98] text-white'
                    : 'text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
                }`}
              >
                Pedidos
              </button>
              <button
                type="button"
                onClick={() => navigateTo('sales-confirm')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                  activeView === 'sales-confirm'
                    ? 'bg-[#006C98] text-white'
                    : 'text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
                }`}
              >
                <span>Confirmar pagamento</span>
                {notifications.pendingOrdersCount > 0 && (
                  <span className="tabular-nums text-[11px]">
                    {notifications.pendingOrdersCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => navigateTo('sales-links')}
                className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                  activeView === 'sales-links'
                    ? 'bg-[#006C98] text-white'
                    : 'text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
                }`}
              >
                Links de activação
              </button>
            </div>
          )}
        </div>

        {/* Clientes e acessos */}
        <button
          type="button"
          onClick={() => navigateTo('clients-access')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
            activeView === 'clients-access'
              ? 'bg-[#006C98] text-white shadow-xs'
              : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
          }`}
        >
          <Users size={18} className="shrink-0" />
          <span className="truncate">Clientes e acessos</span>
        </button>

        {/* Devoluções */}
        <button
          type="button"
          onClick={() => navigateTo('refunds')}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
            activeView === 'refunds'
              ? 'bg-[#006C98] text-white shadow-xs'
              : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
          }`}
        >
          <span className="inline-flex items-center gap-3 min-w-0">
            <RotateCcw size={18} className="shrink-0" />
            <span className="truncate">Devoluções</span>
          </span>
          {notifications.pendingRefundsCount > 0 && (
            <span className="text-[11px] font-bold tabular-nums">
              {notifications.pendingRefundsCount}
            </span>
          )}
        </button>

        {/* Avaliações */}
        <button
          type="button"
          onClick={() => navigateTo('reviews')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
            activeView === 'reviews'
              ? 'bg-[#006C98] text-white shadow-xs'
              : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
          }`}
        >
          <Star size={18} className="shrink-0" />
          <span className="truncate">Avaliações</span>
        </button>

        {/* Relatórios */}
        <button
          type="button"
          onClick={() => navigateTo('reports')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
            activeView === 'reports'
              ? 'bg-[#006C98] text-white shadow-xs'
              : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
          }`}
        >
          <BarChart3 size={18} className="shrink-0" />
          <span className="truncate">Relatórios</span>
        </button>

        {/* Suporte (abre WhatsApp) */}
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white transition-colors"
        >
          <Headphones size={18} className="shrink-0" />
          <span className="truncate">Suporte</span>
        </a>

        {/* Definições */}
        <button
          type="button"
          onClick={() => navigateTo('settings')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
            activeView === 'settings'
              ? 'bg-[#006C98] text-white shadow-xs'
              : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
          }`}
        >
          <Settings size={18} className="shrink-0" />
          <span className="truncate">Definições</span>
        </button>
      </nav>

      {/* Rodapé do menu lateral: Sair em vermelho */}
      <div className="p-3.5 border-t border-[#D6E1E9] dark:border-[#243444] shrink-0">
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-[#B42318] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#3B1719] transition-colors cursor-pointer"
        >
          <LogOut size={18} className="shrink-0" />
          <span>Sair</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F8FB] dark:bg-[#0D1720] text-[#152635] dark:text-[#F1F5F9] transition-colors">
      {/* Menu lateral fixo no computador */}
      {!desktopSidebarCollapsed && (
        <aside className="hidden lg:block fixed inset-y-0 left-0 w-[272px] z-30">
          {sidebarContent}
        </aside>
      )}

      {/* Gaveta lateral no telemóvel */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#152635]/50 backdrop-blur-[1px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative w-[280px] max-w-[84vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Área de conteúdo */}
      <div
        className={`min-h-screen flex flex-col transition-all duration-150 ${
          desktopSidebarCollapsed ? 'lg:pl-0' : 'lg:pl-[272px]'
        }`}
      >
        {/* Barra superior */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-[#131F2B]/95 backdrop-blur border-b border-[#D6E1E9] dark:border-[#243444] px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Esquerda: botão hambúrguer + secção actual */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleHamburgerClick}
              aria-label="Abrir menu lateral"
              className="w-10 h-10 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] flex items-center justify-center text-[#152635] dark:text-[#F1F5F9] cursor-pointer shrink-0"
            >
              <Menu size={20} />
            </button>
            <span className="text-sm sm:text-base font-semibold text-[#152635] dark:text-[#F1F5F9] truncate">
              {VIEW_LABELS[activeView]}
            </span>
          </div>

          {/* Direita: modo escuro/claro, sino notificações, nome e avatar */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                themeMode === 'dark'
                  ? 'Mudar para modo claro'
                  : 'Mudar para modo escuro'
              }
              title={
                themeMode === 'dark'
                  ? 'Mudar para modo claro'
                  : 'Mudar para modo escuro'
              }
              className="w-10 h-10 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] flex items-center justify-center text-[#526575] dark:text-[#CBD5E1] cursor-pointer"
            >
              {themeMode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {/* Sino de notificações */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notificações de pedidos e devoluções"
                className="relative w-10 h-10 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] flex items-center justify-center text-[#526575] dark:text-[#CBD5E1] cursor-pointer"
              >
                <Bell size={18} />
                {totalAlerts > 0 && (
                  <span
                    aria-label={`${totalAlerts} alertas pendentes`}
                    className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#F29A0A] ring-2 ring-white dark:ring-[#16222E]"
                  />
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-white dark:bg-[#16222E] border border-[#D6E1E9] dark:border-[#243444] shadow-lg p-4 z-20 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold text-[#152635] dark:text-[#F1F5F9]">
                        Notificações
                      </p>
                      <span className="text-xs text-[#526575] dark:text-[#94A3B8] tabular-nums">
                        {totalAlerts} pendentes
                      </span>
                    </div>

                    {totalAlerts === 0 ? (
                      <p className="text-xs text-[#526575] dark:text-[#94A3B8] py-2">
                        Tudo em dia. Não existem pedidos ou devoluções por tratar.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {notifications.pendingOrdersCount > 0 && (
                          <button
                            type="button"
                            onClick={() => navigateTo('sales-confirm')}
                            className="w-full text-left p-3 rounded-xl bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] text-xs text-[#8A5700] dark:text-[#FCD34D] font-semibold hover:opacity-90 cursor-pointer"
                          >
                            {notifications.pendingOrdersCount === 1
                              ? '1 pedido a aguardar confirmação de pagamento'
                              : `${notifications.pendingOrdersCount} pedidos a aguardar confirmação de pagamento`}
                          </button>
                        )}
                        {notifications.pendingRefundsCount > 0 && (
                          <button
                            type="button"
                            onClick={() => navigateTo('refunds')}
                            className="w-full text-left p-3 rounded-xl bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] text-xs text-[#8A5700] dark:text-[#FCD34D] font-semibold hover:opacity-90 cursor-pointer"
                          >
                            {notifications.pendingRefundsCount === 1
                              ? '1 pedido de devolução por tratar'
                              : `${notifications.pendingRefundsCount} pedidos de devolução por tratar`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Nome e avatar redondo do administrador */}
            <div className="flex items-center gap-2.5 pl-1">
              <div className="hidden sm:block text-right min-w-0">
                <p className="text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] leading-tight truncate max-w-[160px]">
                  {adminName}
                </p>
                <p className="text-[11px] text-[#526575] dark:text-[#94A3B8] truncate max-w-[160px]">
                  {adminEmail}
                </p>
              </div>
              {adminPhotoUrl ? (
                <img
                  src={adminPhotoUrl}
                  alt={adminName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-[#D6E1E9] dark:border-[#243444] shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-[#006C98] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Conteúdo principal */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-24">
          {children}
        </main>
      </div>

      {/* Botão redondo flutuante azul com WhatsApp de suporte */}
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Abrir suporte Pagefy no WhatsApp"
        title="Suporte Pagefy (WhatsApp)"
        className="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-[#006C98] hover:bg-[#005676] text-white shadow-lg flex items-center justify-center transition-transform hover:-translate-y-0.5"
      >
        <MessageCircle size={24} />
      </a>
    </div>
  );
}
