import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { AdminClientsAccessSection } from '../components/admin/AdminClientsAccessSection';
import { AdminDashboardView } from '../components/admin/AdminDashboardView';
import { AdminEbooksSection } from '../components/admin/AdminEbooksSection';
import {
  AdminRefundsSection,
  AdminReportsSection,
  AdminReviewsSection,
  AdminSettingsSection,
} from '../components/admin/AdminExtraSections';
import { AdminLayout } from '../components/admin/AdminLayout';
import { AdminSalesSection } from '../components/admin/AdminSalesSection';
import {
  AdminView,
  DashboardPeriod,
} from '../components/admin/adminTypes';
import { ADMIN_EMAIL } from '../config';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  subscribeAllEbooks,
  subscribeAllEntitlements,
  subscribeAllOrders,
  subscribeAllReviews,
  subscribeAllUsers,
} from '../lib/admin';
import { subscribeAllRefunds } from '../lib/refunds';
import {
  Ebook,
  Entitlement,
  Order,
  Refund,
  Review,
  UserProfile,
} from '../types';

const DEFAULT_NICHES = [
  'Finanças Pessoais',
  'Empreendedorismo',
  'Gastronomia',
  'Tecnologia',
  'Desenvolvimento Pessoal',
  'Educação',
  'Marketing Digital',
];

const VALID_VIEWS: AdminView[] = [
  'dashboard',
  'ebooks-list',
  'ebooks-new',
  'sales-orders',
  'sales-confirm',
  'sales-links',
  'clients-access',
  'refunds',
  'reviews',
  'reports',
  'settings',
];

export function AdminPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    firebaseUser,
    profile,
    loading: authLoading,
    isAdmin,
    isAdminEmailUnverified,
    resendVerificationEmail,
    signInWithGoogle,
    signOut,
  } = useAuth();
  const { themeMode, toggleTheme } = useTheme();

  const secParam = searchParams.get('sec') as AdminView | null;
  const initialView: AdminView =
    secParam && VALID_VIEWS.includes(secParam) ? secParam : 'dashboard';

  const [activeView, setActiveView] = useState<AdminView>(initialView);
  const [period, setPeriod] = useState<DashboardPeriod>('30d');

  useEffect(() => {
    if (secParam && VALID_VIEWS.includes(secParam) && secParam !== activeView) {
      setActiveView(secParam);
    }
  }, [secParam, activeView]);

  function handleSelectView(view: AdminView) {
    setFeedback(null);
    setActiveView(view);
    setSearchParams(view === 'dashboard' ? {} : { sec: view }, { replace: true });
  }

  const [ebooks, setEbooks] = useState<Ebook[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [entitlements, setEntitlements] = useState<Entitlement[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [niches, setNiches] = useState<string[]>(DEFAULT_NICHES);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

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
    const unsubRev = subscribeAllReviews(setReviews);
    const unsubU = subscribeAllUsers(setUsers);
    return () => {
      unsubE();
      unsubO();
      unsubEnt();
      unsubRef();
      unsubRev();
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

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );
  const pendingRefundsCount = useMemo(
    () => refunds.filter((r) => r.status === 'pending').length,
    [refunds]
  );

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F5F8FB] flex items-center justify-center p-6">
        <div className="w-full max-w-4xl bg-white rounded-[22px] border border-[#D6E1E9] p-8 animate-pulse h-48" />
      </div>
    );
  }

  if (isAdminEmailUnverified) {
    return (
      <div className="min-h-screen bg-[#F5F8FB] flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-[22px] border border-[#D6E1E9] shadow-sm p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF7E6] border border-[#F2D299] flex items-center justify-center mx-auto">
            <ShieldAlert size={22} color="#8A5700" />
          </div>
          <h1 className="text-xl font-bold text-[#152635]">
            Verifica o email de administrador
          </h1>
          <p className="text-sm text-[#526575] leading-relaxed">
            Iniciaste sessão com <strong>{ADMIN_EMAIL}</strong>, mas o email ainda não foi verificado no Firebase. Para proteger o painel administrativo, confirma o link enviado ou entra com a conta Google.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="px-5 py-2.5 rounded-full bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold cursor-pointer"
            >
              Entrar com Google
            </button>
            <button
              type="button"
              onClick={async () => {
                await resendVerificationEmail();
                setFeedback({
                  type: 'success',
                  text: 'Email de verificação reenviado.',
                });
              }}
              className="px-5 py-2.5 rounded-full border border-[#D6E1E9] text-[#152635] text-sm font-semibold cursor-pointer"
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

  async function handleAdminSignOut() {
    await signOut();
    navigate('/');
  }

  return (
    <AdminLayout
      activeView={activeView}
      onSelectView={handleSelectView}
      themeMode={themeMode}
      onToggleTheme={toggleTheme}
      adminName={profile?.name || 'Administrador Pagefy'}
      adminEmail={firebaseUser.email || ADMIN_EMAIL}
      adminPhotoUrl={firebaseUser.photoURL}
      notifications={{
        pendingOrdersCount,
        pendingRefundsCount,
      }}
      onSignOut={handleAdminSignOut}
    >
      {feedback && (
        <div
          role="status"
          className={`mb-6 p-4 rounded-[18px] border text-sm flex items-start justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-[#EBF7F0] dark:bg-[#122D1E] border-[#B8DEC6] dark:border-[#217346] text-[#217346] dark:text-[#4ADE80]'
              : feedback.type === 'warning'
                ? 'bg-[#FEF7E6] dark:bg-[#2C220E] border-[#F2D299] dark:border-[#785315] text-[#8A5700] dark:text-[#FCD34D]'
                : 'bg-[#FEF2F2] dark:bg-[#3B1719] border-[#F7C6C2] dark:border-[#991B1B] text-[#B42318] dark:text-[#F87171]'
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

      {activeView === 'dashboard' && (
        <AdminDashboardView
          ebooks={ebooks}
          orders={orders}
          entitlements={entitlements}
          refunds={refunds}
          users={users}
          period={period}
          onChangePeriod={setPeriod}
          onNavigate={handleSelectView}
        />
      )}

      {(activeView === 'ebooks-list' || activeView === 'ebooks-new') && (
        <AdminEbooksSection
          mode={activeView}
          ebooks={ebooks}
          niches={niches}
          onAddNiche={(n) =>
            setNiches((prev) => (prev.includes(n) ? prev : [...prev, n]))
          }
          sellerUid={firebaseUser.uid}
          onSwitchMode={(m) => handleSelectView(m)}
          onFeedback={setFeedback}
        />
      )}

      {(activeView === 'sales-orders' ||
        activeView === 'sales-confirm' ||
        activeView === 'sales-links') && (
        <AdminSalesSection
          mode={activeView}
          orders={orders}
          ebooks={ebooks}
          userMap={userMap}
          adminEmail={firebaseUser.email || ADMIN_EMAIL}
          onFeedback={setFeedback}
        />
      )}

      {activeView === 'clients-access' && (
        <AdminClientsAccessSection
          users={users}
          entitlements={entitlements}
          ebooks={ebooks}
          userMap={userMap}
          ebookMap={ebookMap}
          adminEmail={firebaseUser.email || ADMIN_EMAIL}
          onFeedback={setFeedback}
        />
      )}

      {activeView === 'refunds' && (
        <AdminRefundsSection
          refunds={refunds}
          orders={orders}
          entitlements={entitlements}
          userMap={userMap}
          ebookMap={ebookMap}
          adminEmail={firebaseUser.email || ADMIN_EMAIL}
          onFeedback={setFeedback}
        />
      )}

      {activeView === 'reviews' && (
        <AdminReviewsSection
          reviews={reviews}
          ebookMap={ebookMap}
          onFeedback={setFeedback}
        />
      )}

      {activeView === 'reports' && (
        <AdminReportsSection
          orders={orders}
          ebooks={ebooks}
          refunds={refunds}
        />
      )}

      {activeView === 'settings' && (
        <AdminSettingsSection
          niches={niches}
          onAddNiche={(n) =>
            setNiches((prev) => (prev.includes(n) ? prev : [...prev, n]))
          }
        />
      )}
    </AdminLayout>
  );
}
