import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { AuthProvider } from './contexts/AuthContext';
import { ActivateAccessPage } from './pages/ActivateAccessPage';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { EbookDetailPage } from './pages/EbookDetailPage';
import { LibraryPage } from './pages/LibraryPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { OrdersPage } from './pages/OrdersPage';
import { PublicSaleLinkPage } from './pages/PublicSaleLinkPage';
import { ReaderPage } from './pages/ReaderPage';
import { VerifyEmailActionPage } from './pages/VerifyEmailActionPage';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen flex flex-col bg-[#F5F8FB] text-[#152635]">
            <Header />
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
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
            <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
