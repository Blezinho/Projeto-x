export const loadAuthPage = () =>
  import('../pages/AuthPage').then((m) => ({ default: m.AuthPage }));

export const loadVerifyEmailActionPage = () =>
  import('../pages/VerifyEmailActionPage').then((m) => ({
    default: m.VerifyEmailActionPage,
  }));

export const loadEbookDetailPage = () =>
  import('../pages/EbookDetailPage').then((m) => ({
    default: m.EbookDetailPage,
  }));

export const loadOrdersPage = () =>
  import('../pages/OrdersPage').then((m) => ({ default: m.OrdersPage }));

export const loadLibraryPage = () =>
  import('../pages/LibraryPage').then((m) => ({ default: m.LibraryPage }));

export const loadReaderPage = () =>
  import('../pages/ReaderPage').then((m) => ({ default: m.ReaderPage }));

export const loadPublicSaleLinkPage = () =>
  import('../pages/PublicSaleLinkPage').then((m) => ({
    default: m.PublicSaleLinkPage,
  }));

export const loadAdminPage = () =>
  import('../pages/AdminPage').then((m) => ({ default: m.AdminPage }));

export const loadActivateAccessPage = () =>
  import('../pages/ActivateAccessPage').then((m) => ({
    default: m.ActivateAccessPage,
  }));

export const loadTermsPage = () =>
  import('../pages/TermsPage').then((m) => ({ default: m.TermsPage }));

export const loadPrivacyPage = () =>
  import('../pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }));

export const loadProfilePage = () =>
  import('../pages/ProfilePage').then((m) => ({ default: m.ProfilePage }));

const prefetched = new Set<string>();

function runOnce(key: string, loader: () => Promise<unknown>): void {
  if (prefetched.has(key)) return;
  prefetched.add(key);
  void loader().catch(() => {
    prefetched.delete(key);
  });
}

export function prefetchEbookDetail(): void {
  runOnce('ebook', loadEbookDetailPage);
}

export function prefetchReader(): void {
  runOnce('reader', loadReaderPage);
}

export function prefetchLibrary(): void {
  runOnce('library', loadLibraryPage);
}

export function prefetchRoute(path: string): void {
  if (path.startsWith('/ebook/')) {
    prefetchEbookDetail();
  } else if (path.startsWith('/ler/')) {
    prefetchReader();
  } else if (path.startsWith('/biblioteca')) {
    prefetchLibrary();
  } else if (path.startsWith('/compras')) {
    runOnce('orders', loadOrdersPage);
  } else if (path.startsWith('/admin')) {
    runOnce('admin', loadAdminPage);
  } else if (path.startsWith('/entrar')) {
    runOnce('auth', loadAuthPage);
  } else if (path.startsWith('/termos')) {
    runOnce('terms', loadTermsPage);
  } else if (path.startsWith('/privacidade')) {
    runOnce('privacy', loadPrivacyPage);
  } else if (path.startsWith('/perfil')) {
    runOnce('profile', loadProfilePage);
  }
}
