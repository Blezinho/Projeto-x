import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { WhatsAppFloatingButton } from './components/WhatsAppFloatingButton';
import { AuthProvider } from './contexts/AuthContext';
import { ActivateAccessPage } from './pages/ActivateAccessPage';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { EbookDetailPage } from './pages/EbookDetailPage';
import { LibraryPage } from './pages/LibraryPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { OrdersPage } from './pages/OrdersPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { PublicSaleLinkPage } from './pages/PublicSaleLinkPage';
import { ReaderPage } from './pages/ReaderPage';
import { TermsPage } from './pages/TermsPage';
import { VerifyEmailActionPage } from './pages/VerifyEmailActionPage';

function AppShell() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F8FB] text-[#152635]">
      {!isAdminRoute && <Header />}
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<MarketplacePage />} />
          <Route path="/entrar" element={<AuthPage />} />
          <Route path="/verificar-email" element={<VerifyEmailActionPage />} />
          <Route path="/ebook/:ebookId" element={<EbookDetailPage />} />
          <Route path="/compras" element={<OrdersPage />} />
          <Route path="/biblioteca" element={<LibraryPage />} />
          <Route path="/ler/:ebookId" element={<ReaderPage />} />
          <Route path="/v/:ebookId" element={<PublicSaleLinkPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/activar/:token" element={<ActivateAccessPage />} />
          <Route path="/termos" element={<TermsPage />} />
          <Route path="/privacidade" element={<PrivacyPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!isAdminRoute && <Footer />}
      {!isAdminRoute && <WhatsAppFloatingButton />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
