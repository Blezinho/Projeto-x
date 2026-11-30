import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  LogOut,
  Menu,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { LanguageSwitcher } from './LanguageSwitcher';

export function Header() {
  const { firebaseUser, profile, isAdmin, signOut } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const signedInNavItems = [
    { to: '/', label: t('navMarketplace') },
    { to: '/biblioteca', label: t('navLibrary') },
    { to: '/compras', label: t('navOrdersShort') },
  ];

  const publicNavItems = [
    { href: '/#como-funciona', label: t('navHowItWorks') },
    { href: '/#pagamentos', label: t('navPayments') },
    { href: '/#faq', label: t('navFaq') },
    { to: '/termos', label: t('navTermsShort') },
  ];

  async function handleSignOut() {
    await signOut();
    setMobileOpen(false);
    navigate('/');
  }

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#D6E1E9]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zona 1: Logótipo */}
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 text-[#152635] font-bold text-xl tracking-tight whitespace-nowrap shrink-0"
        >
          <span className="w-8 h-8 rounded-lg bg-[#EAF7FD] border border-[#D6E1E9] flex items-center justify-center">
            <BookOpen size={18} color="#25A7E0" strokeWidth={2.2} />
          </span>
          <span>Pagefy</span>
        </Link>

        {/* Zona 2: Navegação desktop */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Navegação principal">
          {firebaseUser ? (
            <>
              {signedInNavItems.map((item) => {
                const active = isActive(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`text-[15px] font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                      active
                        ? 'text-[#006C98] border-[#006C98]'
                        : 'text-[#526575] border-transparent hover:text-[#152635]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              {isAdmin && (
                <Link
                  to="/admin"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    isActive('/admin')
                      ? 'bg-[#006C98] text-white'
                      : 'bg-[#EAF7FD] text-[#006C98] hover:bg-[#D6EEF9]'
                  }`}
                >
                  <ShieldCheck size={15} />
                  {t('navAdminPanel')}
                </Link>
              )}
            </>
          ) : (
            publicNavItems.map((item) =>
              item.to ? (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`text-[15px] font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    isActive(item.to)
                      ? 'text-[#006C98] border-[#006C98]'
                      : 'text-[#526575] border-transparent hover:text-[#152635]'
                  }`}
                >
                  {item.label}
                </Link>
              ) : (
                <a
                  key={item.label}
                  href={item.href}
                  className="text-[15px] font-medium whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-[#526575] hover:text-[#152635] transition-colors"
                >
                  {item.label}
                </a>
              )
            )
          )}
        </nav>

        {/* Zona 3: Idioma + Acções principais */}
        <div className="flex items-center gap-2.5 shrink-0">
          <LanguageSwitcher compact darkSurface={false} />

          {firebaseUser ? (
            <div className="hidden md:flex items-center gap-3">
              <Link
                to="/perfil"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#152635] hover:text-[#006C98] max-w-[180px] truncate"
              >
                <UserIcon size={16} color="#25A7E0" className="shrink-0" />
                <span className="truncate">{profile?.name || firebaseUser.email}</span>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D6E1E9] text-sm font-semibold text-[#152635] hover:bg-[#F5F8FB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut size={15} />
                {t('navSignOut')}
              </button>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2.5">
              <Link
                to="/entrar"
                className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-[#D6E1E9] bg-white hover:bg-[#F5F8FB] text-[#152635] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {t('navSignIn')}
              </Link>
              <Link
                to="/entrar?modo=criar"
                className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {t('navSignUp')}
              </Link>
            </div>
          )}

          {/* Botão menu mobile */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? t('closeMenu') : t('openMenu')}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#D6E1E9] text-[#152635] hover:bg-[#F5F8FB] cursor-pointer"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Menu móvel */}
      {mobileOpen && (
        <div className="md:hidden bg-white border-t border-[#D6E1E9] px-4 py-4 space-y-3">
          <nav className="flex flex-col gap-1">
            {firebaseUser ? (
              <>
                {signedInNavItems.map((item) => {
                  const active = isActive(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={`px-3 py-2.5 rounded-lg text-[15px] font-medium ${
                        active
                          ? 'bg-[#EAF7FD] text-[#006C98]'
                          : 'text-[#152635] hover:bg-[#F5F8FB]'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
                <Link
                  to="/perfil"
                  onClick={() => setMobileOpen(false)}
                  className={`px-3 py-2.5 rounded-lg text-[15px] font-medium ${
                    isActive('/perfil')
                      ? 'bg-[#EAF7FD] text-[#006C98]'
                      : 'text-[#152635] hover:bg-[#F5F8FB]'
                  }`}
                >
                  {t('navProfile')}
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className={`px-3 py-2.5 rounded-lg text-[15px] font-semibold inline-flex items-center gap-2 ${
                      isActive('/admin')
                        ? 'bg-[#006C98] text-white'
                        : 'bg-[#EAF7FD] text-[#006C98]'
                    }`}
                  >
                    <ShieldCheck size={16} />
                    {t('navAdminPanel')}
                  </Link>
                )}
              </>
            ) : (
              publicNavItems.map((item) =>
                item.to ? (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2.5 rounded-lg text-[15px] font-medium text-[#152635] hover:bg-[#F5F8FB]"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2.5 rounded-lg text-[15px] font-medium text-[#152635] hover:bg-[#F5F8FB]"
                  >
                    {item.label}
                  </a>
                )
              )
            )}
          </nav>

          <div className="pt-3 border-t border-[#D6E1E9]">
            {firebaseUser ? (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#152635] truncate">
                    {profile?.name || t('navProfile')}
                  </p>
                  <p className="text-xs text-[#526575] truncate">
                    {firebaseUser.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-4 py-2 rounded-lg border border-[#D6E1E9] text-sm font-semibold text-[#152635] hover:bg-[#F5F8FB] shrink-0 cursor-pointer"
                >
                  {t('navSignOut')}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  to="/entrar"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg border border-[#D6E1E9] text-[#152635] text-sm font-semibold"
                >
                  {t('navSignIn')}
                </Link>
                <Link
                  to="/entrar?modo=criar"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
                >
                  {t('navSignUp')}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
