import React from 'react';
import { AppSidebarShell } from '../AppSidebarShell';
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

export function AdminLayout({
  activeView,
  onSelectView,
  notifications,
  children,
}: AdminLayoutProps) {
  return (
    <AppSidebarShell
      adminActiveView={activeView}
      onSelectAdminView={onSelectView}
      adminNotifications={notifications}
    >
      {children}
    </AppSidebarShell>
  );
}
