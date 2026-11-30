import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileText,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { ADMIN_WHATSAPP } from '../config';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { subscribeUserOrders } from '../lib/orders';
import { prefetchRoute } from '../lib/routePrefetch';
import { LanguageSwitcher } from './LanguageSwitcher';
import { AdminView } from './admin/adminTypes';

interface NotificationSummary {
  pendingOrdersCount: number;
  pendingRefundsCount: number;
}

interface AppSidebarShellProps {
  pageTitle?: string;
  adminActiveView?: AdminView;
  onSelectAdminView?: (view: AdminView) => void;
  adminNotifications?: NotificationSummary;
  children: React.ReactNode;
}

const ADMIN_VIEW_LABELS: Record<AdminView, string> = {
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

export function AppSidebarShell({
  pageTitle,
  adminActiveView,
  onSelectAdminView,
  adminNotifications,
  children,
}: AppSidebarShellProps) {
  const { firebaseUser, profile, isAdmin, signOut } = useAuth();
  const { t } = useLanguage();
  const { themeMode, toggleTheme, setDarkScopeActive } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [ebooksMenuOpen, setEbooksMenuOpen] = useState(true);
  const [salesMenuOpen, setSalesMenuOpen] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userPendingOrdersCount, setUserPendingOrdersCount] = useState(0);

  useEffect(() => {
    setDarkScopeActive(true);
    return () => setDarkScopeActive(false);
  }, [setDarkScopeActive]);

  useEffect(() => {
    if (!firebaseUser || isAdmin) {
      setUserPendingOrdersCount(0);
      return;
    }
    return subscribeUserOrders(firebaseUser.uid, (orders) => {
      setUserPendingOrdersCount(orders.filter((o) => o.status === 'pending').length);
    });
  }, [firebaseUser, isAdmin]);

  const isOnAdminRoute = location.pathname.startsWith('/admin');
  const displayName =
    profile?.name ||
    firebaseUser?.displayName ||
    (isAdmin ? t('adminDefaultName') : t('readerDefaultName'));
  const displayEmail = firebaseUser?.email || '';
  const photoUrl = profile?.avatarUrl || firebaseUser?.photoURL;

  const initials =
    displayName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'PF';

  const whatsappHref = `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(
    isAdmin
      ? 'Olá suporte Pagefy! Preciso de apoio na gestão da plataforma.'
      : 'Olá equipa Pagefy! Preciso de ajuda com a minha conta ou pedido.'
  )}`;

  const resolvedTitle =
    pageTitle ||
    (isOnAdminRoute && adminActiveView
      ? ADMIN_VIEW_LABELS[adminActiveView]
      : location.pathname.startsWith('/biblioteca')
        ? t('pageTitleLibrary')
        : location.pathname.startsWith('/compras')
          ? t('pageTitleOrders')
          : location.pathname.startsWith('/perfil')
            ? t('pageTitleProfile')
            : location.pathname.startsWith('/ebook/')
              ? t('pageTitleDetails')
              : location.pathname.startsWith('/privacidade')
                ? t('pageTitlePrivacy')
                : location.pathname.startsWith('/termos')
                  ? t('pageTitleTerms')
                  : t('pageTitleCatalog'));

  const pendingOrdersCount = isAdmin
    ? adminNotifications?.pendingOrdersCount ?? 0
    : userPendingOrdersCount;
  const pendingRefundsCount = isAdmin
    ? adminNotifications?.pendingRefundsCount ?? 0
    : 0;
  const totalAlerts = pendingOrdersCount + pendingRefundsCount;

  function handleHamburgerClick() {
    if (window.innerWidth >= 1024) {
      setDesktopSidebarCollapsed((prev) => !prev);
    } else {
      setMobileDrawerOpen((prev) => !prev);
    }
  }

  function goToAdminView(view: AdminView) {
    setMobileDrawerOpen(false);
    setNotifOpen(false);
    if (isOnAdminRoute && onSelectAdminView) {
      onSelectAdminView(view);
    } else {
      navigate(`/admin?sec=${view}`);
    }
  }

  function goToPath(to: string) {
    setMobileDrawerOpen(false);
    setNotifOpen(false);
    navigate(to);
  }

  async function handleSignOut() {
    setMobileDrawerOpen(false);
    setNotifOpen(false);
    await signOut();
    navigate('/');
  }

  const isRouteActive = (path: string) =>
    path === '/'
      ? location.pathname === '/' || location.pathname.startsWith('/ebook/')
      : location.pathname.startsWith(path);

  const isEbooksActive =
    isOnAdminRoute &&
    (adminActiveView === 'ebooks-list' || adminActiveView === 'ebooks-new');
  const isSalesActive =
    isOnAdminRoute &&
    (adminActiveView === 'sales-orders' ||
      adminActiveView === 'sales-confirm' ||
      adminActiveView === 'sales-links');

  const navItemClass = (active: boolean) =>
    `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
      active
        ? 'bg-[#006C98] text-white shadow-xs'
        : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
    }`;

  const sidebarContent = (
    <div className="h-full flex flex-col bg-white dark:bg-[#131F2B] border-r border-[#D6E1E9] dark:border-[#243444]">
      {/* Topo da barra lateral: logo Pagefy */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#D6E1E9] dark:border-[#243444] shrink-0">
        <Link
          to={isAdmin ? '/admin' : '/'}
          onClick={() => setMobileDrawerOpen(false)}
          className="inline-flex items-center gap-2.5 text-[#152635] dark:text-[#F1F5F9] font-bold text-xl tracking-tight"
        >
          <span className="w-9 h-9 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/25 border border-[#D6E1E9] dark:border-[#243444] flex items-center justify-center">
            <BookOpen size={19} color="#25A7E0" strokeWidth={2.2} />
          </span>
          <span>Pagefy</span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          aria-label={t('closeMenu')}
          className="lg:hidden p-2 rounded-xl text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] cursor-pointer"
        >
          <X size={20} />
        </button>
      </div>

      {/* Navegação lateral diferenciada por perfil */}
      <nav
        className="flex-1 overflow-y-auto px-3.5 py-4 space-y-1.5"
        aria-label={isAdmin ? 'Menu do administrador' : 'Menu do leitor'}
      >
        {isAdmin ? (
          <>
            <button
              type="button"
              onClick={() => goToAdminView('dashboard')}
              className={navItemClass(isOnAdminRoute && adminActiveView === 'dashboard')}
            >
              <LayoutDashboard size={18} className="shrink-0" />
              <span className="truncate">Dashboard</span>
            </button>

            {/* E-books (com submenu — exclusivo admin) */}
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
                    onClick={() => goToAdminView('ebooks-list')}
                    className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                      isOnAdminRoute && adminActiveView === 'ebooks-list'
                        ? 'bg-[#006C98] text-white'
                        : 'text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
                    }`}
                  >
                    Todos os e-books
                  </button>
                  <button
                    type="button"
                    onClick={() => goToAdminView('ebooks-new')}
                    className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                      isOnAdminRoute && adminActiveView === 'ebooks-new'
                        ? 'bg-[#006C98] text-white'
                        : 'text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
                    }`}
                  >
                    Novo e-book
                  </button>
                </div>
              )}
            </div>

            {/* Vendas (com submenu — exclusivo admin) */}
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
                  {pendingOrdersCount > 0 && (
                    <span className="text-[11px] font-bold text-[#8A5700] dark:text-[#FBBF24] tabular-nums">
                      {pendingOrdersCount}
                    </span>
                  )}
                  {salesMenuOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </span>
              </button>

              {salesMenuOpen && (
                <div className="pl-9 pr-1 space-y-1">
                  <button
                    type="button"
                    onClick={() => goToAdminView('sales-orders')}
                    className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                      isOnAdminRoute && adminActiveView === 'sales-orders'
                        ? 'bg-[#006C98] text-white'
                        : 'text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
                    }`}
                  >
                    Pedidos
                  </button>
                  <button
                    type="button"
                    onClick={() => goToAdminView('sales-confirm')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                      isOnAdminRoute && adminActiveView === 'sales-confirm'
                        ? 'bg-[#006C98] text-white'
                        : 'text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
                    }`}
                  >
                    <span>Confirmar pagamento</span>
                    {pendingOrdersCount > 0 && (
                      <span className="tabular-nums text-[11px]">
                        {pendingOrdersCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => goToAdminView('sales-links')}
                    className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                      isOnAdminRoute && adminActiveView === 'sales-links'
                        ? 'bg-[#006C98] text-white'
                        : 'text-[#526575] dark:text-[#94A3B8] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
                    }`}
                  >
                    Links de activação
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => goToAdminView('clients-access')}
              className={navItemClass(
                isOnAdminRoute && adminActiveView === 'clients-access'
              )}
            >
              <Users size={18} className="shrink-0" />
              <span className="truncate">Clientes e acessos</span>
            </button>

            <button
              type="button"
              onClick={() => goToAdminView('refunds')}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
                isOnAdminRoute && adminActiveView === 'refunds'
                  ? 'bg-[#006C98] text-white shadow-xs'
                  : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
              }`}
            >
              <span className="inline-flex items-center gap-3 min-w-0">
                <RotateCcw size={18} className="shrink-0" />
                <span className="truncate">Devoluções</span>
              </span>
              {pendingRefundsCount > 0 && (
                <span className="text-[11px] font-bold tabular-nums">
                  {pendingRefundsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => goToAdminView('reviews')}
              className={navItemClass(isOnAdminRoute && adminActiveView === 'reviews')}
            >
              <Star size={18} className="shrink-0" />
              <span className="truncate">Avaliações</span>
            </button>

            <button
              type="button"
              onClick={() => goToAdminView('reports')}
              className={navItemClass(isOnAdminRoute && adminActiveView === 'reports')}
            >
              <BarChart3 size={18} className="shrink-0" />
              <span className="truncate">Relatórios</span>
            </button>

            <button
              type="button"
              onClick={() => goToAdminView('settings')}
              className={navItemClass(isOnAdminRoute && adminActiveView === 'settings')}
            >
              <Settings size={18} className="shrink-0" />
              <span className="truncate">Definições</span>
            </button>

            <div className="pt-3 mt-3 border-t border-[#D6E1E9] dark:border-[#243444] space-y-1.5">
              <p className="px-3.5 text-[11px] font-semibold text-[#798B99] dark:text-[#64748B]">
                {t('showcaseAndReading')}
              </p>
              <button
                type="button"
                onClick={() => goToPath('/')}
                className={navItemClass(!isOnAdminRoute && isRouteActive('/'))}
              >
                <Store size={18} className="shrink-0" />
                <span className="truncate">{t('navCatalog')}</span>
              </button>
              <button
                type="button"
                onMouseEnter={() => prefetchRoute('/biblioteca')}
                onPointerDown={() => prefetchRoute('/biblioteca')}
                onClick={() => goToPath('/biblioteca')}
                className={navItemClass(isRouteActive('/biblioteca'))}
              >
                <BookMarked size={18} className="shrink-0" />
                <span className="truncate">{t('navLibrary')}</span>
              </button>
              <button
                type="button"
                onMouseEnter={() => prefetchRoute('/perfil')}
                onPointerDown={() => prefetchRoute('/perfil')}
                onClick={() => goToPath('/perfil')}
                className={navItemClass(isRouteActive('/perfil'))}
              >
                <UserIcon size={18} className="shrink-0" />
                <span className="truncate">{t('navProfile')}</span>
              </button>
            </div>
          </>
        ) : (
          /* Utilizador comum: leitura, catálogo, compras, perfil, privacidade/termos e suporte */
          <>
            <button
              type="button"
              onClick={() => goToPath('/')}
              className={navItemClass(isRouteActive('/'))}
            >
              <Store size={18} className="shrink-0" />
              <span className="truncate">{t('navCatalog')}</span>
            </button>

            <button
              type="button"
              onMouseEnter={() => prefetchRoute('/biblioteca')}
              onPointerDown={() => prefetchRoute('/biblioteca')}
              onClick={() => goToPath('/biblioteca')}
              className={navItemClass(isRouteActive('/biblioteca'))}
            >
              <BookMarked size={18} className="shrink-0" />
              <span className="truncate">{t('navLibrary')}</span>
            </button>

            <button
              type="button"
              onMouseEnter={() => prefetchRoute('/compras')}
              onPointerDown={() => prefetchRoute('/compras')}
              onClick={() => goToPath('/compras')}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
                isRouteActive('/compras')
                  ? 'bg-[#006C98] text-white shadow-xs'
                  : 'text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white'
              }`}
            >
              <span className="inline-flex items-center gap-3 min-w-0">
                <ShoppingBag size={18} className="shrink-0" />
                <span className="truncate">{t('navOrders')}</span>
              </span>
              {pendingOrdersCount > 0 && (
                <span className="text-[11px] font-bold tabular-nums">
                  {pendingOrdersCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onMouseEnter={() => prefetchRoute('/perfil')}
              onPointerDown={() => prefetchRoute('/perfil')}
              onClick={() => goToPath('/perfil')}
              className={navItemClass(isRouteActive('/perfil'))}
            >
              <UserIcon size={18} className="shrink-0" />
              <span className="truncate">{t('navProfile')}</span>
            </button>

            <div className="pt-3 mt-3 border-t border-[#D6E1E9] dark:border-[#243444] space-y-1.5">
              <button
                type="button"
                onClick={() => goToPath('/privacidade')}
                className={navItemClass(isRouteActive('/privacidade'))}
              >
                <ShieldCheck size={18} className="shrink-0" />
                <span className="truncate">{t('navPrivacy')}</span>
              </button>

              <button
                type="button"
                onClick={() => goToPath('/termos')}
                className={navItemClass(isRouteActive('/termos'))}
              >
                <FileText size={18} className="shrink-0" />
                <span className="truncate">{t('navTerms')}</span>
              </button>
            </div>
          </>
        )}

        {/* Suporte (abre WhatsApp oficial) */}
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-[#526575] dark:text-[#CBD5E1] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] hover:text-[#152635] dark:hover:text-white transition-colors"
        >
          <Headphones size={18} className="shrink-0" />
          <span className="truncate">{t('navSupport')}</span>
        </a>
      </nav>

      {/* Rodapé do menu lateral: Sair em vermelho */}
      <div className="p-3.5 border-t border-[#D6E1E9] dark:border-[#243444] shrink-0">
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-[#B42318] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#3B1719] transition-colors cursor-pointer"
        >
          <LogOut size={18} className="shrink-0" />
          <span>{t('navSignOut')}</span>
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
        {/* Barra superior estilo Tutora */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-[#131F2B]/95 backdrop-blur border-b border-[#D6E1E9] dark:border-[#243444] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleHamburgerClick}
              aria-label={t('openMenu')}
              className="w-10 h-10 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] flex items-center justify-center text-[#152635] dark:text-[#F1F5F9] cursor-pointer shrink-0"
            >
              <Menu size={20} />
            </button>
            <span className="text-sm sm:text-base font-semibold text-[#152635] dark:text-[#F1F5F9] truncate">
              {resolvedTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <LanguageSwitcher compact darkSurface />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                themeMode === 'dark'
                  ? t('darkModeToLight')
                  : t('darkModeToDark')
              }
              title={
                themeMode === 'dark'
                  ? t('darkModeToLight')
                  : t('darkModeToDark')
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
                aria-label={t('notifications')}
                className="relative w-10 h-10 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] flex items-center justify-center text-[#526575] dark:text-[#CBD5E1] cursor-pointer"
              >
                <Bell size={18} />
                {totalAlerts > 0 && (
                  <span
                    aria-label={`${totalAlerts} ${t('notifications')}`}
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
                        {t('notifications')}
                      </p>
                      <span className="text-xs text-[#526575] dark:text-[#94A3B8] tabular-nums">
                        {totalAlerts} {t('pendingLabel')}
                      </span>
                    </div>

                    {isAdmin ? (
                      totalAlerts === 0 ? (
                        <p className="text-xs text-[#526575] dark:text-[#94A3B8] py-2">
                          {t('allCaughtUp')}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {pendingOrdersCount > 0 && (
                            <button
                              type="button"
                              onClick={() => goToAdminView('sales-confirm')}
                              className="w-full text-left p-3 rounded-xl bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] text-xs text-[#8A5700] dark:text-[#FCD34D] font-semibold hover:opacity-90 cursor-pointer"
                            >
                              {pendingOrdersCount === 1
                                ? t('adminPendingConfirmOne')
                                : t('adminPendingConfirmMany', { count: pendingOrdersCount })}
                            </button>
                          )}
                          {pendingRefundsCount > 0 && (
                            <button
                              type="button"
                              onClick={() => goToAdminView('refunds')}
                              className="w-full text-left p-3 rounded-xl bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] text-xs text-[#8A5700] dark:text-[#FCD34D] font-semibold hover:opacity-90 cursor-pointer"
                            >
                              {pendingRefundsCount === 1
                                ? t('adminPendingRefundOne')
                                : t('adminPendingRefundMany', { count: pendingRefundsCount })}
                            </button>
                          )}
                        </div>
                      )
                    ) : userPendingOrdersCount === 0 ? (
                      <div className="space-y-2">
                        <p className="text-xs text-[#526575] dark:text-[#94A3B8] py-1">
                          {t('noPendingOrders')}
                        </p>
                        <button
                          type="button"
                          onClick={() => goToPath('/biblioteca')}
                          className="w-full text-left p-3 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/20 border border-[#D6E1E9] dark:border-[#243444] text-xs text-[#006C98] dark:text-[#66C7F0] font-semibold cursor-pointer"
                        >
                          {t('goToLibrary')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => goToPath('/compras')}
                        className="w-full text-left p-3 rounded-xl bg-[#FEF7E6] dark:bg-[#2C220E] border border-[#F2D299] dark:border-[#785315] text-xs text-[#8A5700] dark:text-[#FCD34D] font-semibold hover:opacity-90 cursor-pointer"
                      >
                        {userPendingOrdersCount === 1
                          ? t('pendingOrdersNoticeOne')
                          : t('pendingOrdersNoticeMany', { count: userPendingOrdersCount })}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Nome e avatar redondo clicável para abrir o perfil */}
            <Link
              to="/perfil"
              onMouseEnter={() => prefetchRoute('/perfil')}
              onPointerDown={() => prefetchRoute('/perfil')}
              title={t('navProfile')}
              className="flex items-center gap-2.5 pl-1 rounded-xl hover:opacity-90 transition-opacity"
            >
              <div className="hidden sm:block text-right min-w-0">
                <p className="text-sm font-semibold text-[#152635] dark:text-[#F1F5F9] leading-tight truncate max-w-[160px]">
                  {displayName}
                </p>
                <p className="text-[11px] text-[#526575] dark:text-[#94A3B8] truncate max-w-[160px]">
                  {displayEmail}
                </p>
              </div>
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-[#D6E1E9] dark:border-[#243444] shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-[#006C98] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
            </Link>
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
