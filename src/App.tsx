import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppSidebarShell } from './components/AppSidebarShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { WhatsAppFloatingButton } from './components/WhatsAppFloatingButton';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { ThemeProvider } from './contexts/ThemeContext';
import {
  loadActivateAccessPage,
  loadAdminPage,
  loadAuthPage,
  loadEbookDetailPage,
  loadLibraryPage,
  loadOrdersPage,
  loadPrivacyPage,
  loadProfilePage,
  loadPublicSaleLinkPage,
  loadReaderPage,
  loadTermsPage,
  loadVerifyEmailActionPage,
} from './lib/routePrefetch';
import { MarketplacePage } from './pages/MarketplacePage';

const ActivateAccessPage = lazy(loadActivateAccessPage);
const AdminPage = lazy(loadAdminPage);
const AuthPage = lazy(loadAuthPage);
const EbookDetailPage = lazy(loadEbookDetailPage);
const LibraryPage = lazy(loadLibraryPage);
const OrdersPage = lazy(loadOrdersPage);
const PrivacyPage = lazy(loadPrivacyPage);
const ProfilePage = lazy(loadProfilePage);
const PublicSaleLinkPage = lazy(loadPublicSaleLinkPage);
const ReaderPage = lazy(loadReaderPage);
const TermsPage = lazy(loadTermsPage);
const VerifyEmailActionPage = lazy(loadVerifyEmailActionPage);

function RouteFallback() {
  return (
    <div className="min-h-[45vh] flex items-center justify-center p-6">
      <div className="w-8 h-8 rounded-full border-2 border-[#D6E1E9] border-t-[#006C98] animate-spin" aria-label="A carregar página" />
    </div>
  );
}

function AppShell() {
  const location = useLocation();
  const { firebaseUser } = useAuth();

  const isAdminRoute = location.pathname.startsWith('/admin');
  const isReaderRoute = location.pathname.startsWith('/ler/');
  const isAuthOrActionRoute =
    location.pathname.startsWith('/entrar') ||
    location.pathname.startsWith('/verificar-email') ||
    location.pathname.startsWith('/v/') ||
    location.pathname.startsWith('/activar/');

  const routeElements = (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<MarketplacePage />} />
        <Route path="/entrar" element={<AuthPage />} />
        <Route path="/verificar-email" element={<VerifyEmailActionPage />} />
        <Route path="/ebook/:ebookId" element={<EbookDetailPage />} />
        <Route path="/compras" element={<OrdersPage />} />
        <Route path="/biblioteca" element={<LibraryPage />} />
        <Route path="/perfil" element={<ProfilePage />} />
        <Route path="/ler/:ebookId" element={<ReaderPage />} />
        <Route path="/v/:ebookId" element={<PublicSaleLinkPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/activar/:token" element={<ActivateAccessPage />} />
        <Route path="/termos" element={<TermsPage />} />
        <Route path="/privacidade" element={<PrivacyPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );

  // Leitor protegido em ecrã inteiro (sem cabeçalho/menu lateral da plataforma)
  if (isReaderRoute) {
    return <div className="min-h-screen bg-[#F5F8FB] text-[#152635]">{routeElements}</div>;
  }

  // Painel Admin já utiliza AdminLayout -> AppSidebarShell
  if (isAdminRoute) {
    return <>{routeElements}</>;
  }

  // Após o login, utiliza a mesma estrutura moderna estilo Tutora com menu lateral filtrado pelo perfil
  if (firebaseUser && !isAuthOrActionRoute) {
    return <AppSidebarShell>{routeElements}</AppSidebarShell>;
  }

  // Páginas públicas / pré-login
  return (
    <div className="min-h-screen flex flex-col bg-[#F5F8FB] text-[#152635]">
      <Header />
      <main className="flex-1">{routeElements}</main>
      <Footer />
      <WhatsAppFloatingButton />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <LanguageProvider>
            <BrowserRouter>
              <AppShell />
            </BrowserRouter>
          </LanguageProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
