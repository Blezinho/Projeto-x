export type AdminView =
  | 'dashboard'
  | 'ebooks-list'
  | 'ebooks-new'
  | 'sales-orders'
  | 'sales-confirm'
  | 'sales-links'
  | 'clients-access'
  | 'refunds'
  | 'reviews'
  | 'reports'
  | 'settings';

export type DashboardPeriod = 'today' | '7d' | '30d' | 'last_month';

export type AdminThemeMode = 'light' | 'dark';
