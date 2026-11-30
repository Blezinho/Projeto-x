export type UserRole = 'user' | 'seller' | 'admin';
export type SupportedLanguage = 'pt' | 'en' | 'es' | 'fr';

export interface UserProfile {
  uid: string;
  name: string;
  fullName?: string;
  email: string;
  phone?: string;
  birthDate?: string;
  language?: SupportedLanguage;
  coverPhotoUrl?: string;
  avatarUrl?: string;
  role: UserRole;
  createdAt: string;
  updatedAt?: string;
}

export type EbookFileType = 'pdf' | 'epub';
export type EbookStatus = 'draft' | 'published' | 'unlisted';

export interface Ebook {
  id: string;
  sellerId?: string;
  title: string;
  author: string;
  description: string;
  niche: string;
  price: number;
  currency: 'MZN';
  coverUrl: string;
  filePath: string;
  fileType: EbookFileType;
  status: EbookStatus;
  salesCount: number;
  ratingAvg: number;
  ratingCount: number;
  pageCount?: number;
  createdAt: string;
}

export type OrderOrigin = 'marketplace' | 'whatsapp_link';
export type OrderStatus = 'pending' | 'confirmed' | 'cancelled' | 'refunded';
export type PaymentMethod = 'mpesa' | 'emola';

export interface OrderPayment {
  method: PaymentMethod;
  amount: number;
  reference: string;
  confirmedAt: string;
}

export interface Order {
  id: string;
  code: string;
  ebookId: string;
  ebookTitle: string;
  agreedPrice: number;
  userId?: string;
  buyerPhone?: string;
  origin: OrderOrigin;
  status: OrderStatus;
  payment?: OrderPayment;
  activationToken?: string;
  activationExpiresAt?: string;
  activationUsedAt?: string;
  createdAt: string;
}

export interface ActivationTokenDoc {
  id: string;
  orderId: string;
  ebookId: string;
  ebookTitle: string;
  buyerPhone: string;
  expiresAt: string;
  expiresAtTs: unknown;
  revoked: boolean;
  usedAt?: string;
  claimedByUid?: string;
  confirmedPhone?: string;
  createdAt: string;
}

export type EntitlementStatus = 'active' | 'revoked';

export interface EntitlementHistoryEntry {
  action: 'granted' | 'revoked' | 'restored';
  reason: string;
  date: string;
  adminEmail: string;
}

export interface Entitlement {
  id: string;
  userId: string;
  ebookId: string;
  orderId: string;
  status: EntitlementStatus;
  grantedAt: string;
  guaranteeEndsAt: string;
  history: EntitlementHistoryEntry[];
}

export interface ReadingProgress {
  id: string;
  userId: string;
  ebookId: string;
  position: string;
  percent: number;
  updatedAt: string;
}

export interface Bookmark {
  id: string;
  userId: string;
  ebookId: string;
  position: string;
  label: string;
  createdAt: string;
}

export interface Review {
  id: string;
  userId: string;
  userName: string;
  ebookId: string;
  rating: number;
  comment?: string;
  verified: boolean;
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
}

export type RefundStatus = 'pending' | 'completed' | 'rejected';

export interface Refund {
  id: string;
  orderId: string;
  userId: string;
  ebookId: string;
  requestedAt: string;
  reason?: string;
  status: RefundStatus;
  refundReference?: string;
  completedAt?: string;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; color: string; bg: string; border: string }
> = {
  pending: {
    label: 'A aguardar pagamento',
    color: '#8A5700',
    bg: '#FEF7E6',
    border: '#F2D299',
  },
  confirmed: {
    label: 'Pagamento confirmado',
    color: '#217346',
    bg: '#EBF7F0',
    border: '#B8DEC6',
  },
  cancelled: {
    label: 'Cancelado',
    color: '#526575',
    bg: '#F1F5F8',
    border: '#D6E1E9',
  },
  refunded: {
    label: 'Reembolsado',
    color: '#B42318',
    bg: '#FEF2F2',
    border: '#F7C6C2',
  },
};

export const ENTITLEMENT_STATUS_META: Record<
  EntitlementStatus,
  { label: string; color: string; bg: string; border: string }
> = {
  active: {
    label: 'Acesso activo',
    color: '#217346',
    bg: '#EBF7F0',
    border: '#B8DEC6',
  },
  revoked: {
    label: 'Acesso revogado',
    color: '#B42318',
    bg: '#FEF2F2',
    border: '#F7C6C2',
  },
};

export const EBOOK_STATUS_META: Record<
  EbookStatus,
  { label: string; color: string; bg: string; border: string }
> = {
  published: {
    label: 'Publicado',
    color: '#217346',
    bg: '#EBF7F0',
    border: '#B8DEC6',
  },
  draft: {
    label: 'Rascunho',
    color: '#8A5700',
    bg: '#FEF7E6',
    border: '#F2D299',
  },
  unlisted: {
    label: 'Retirado da montra',
    color: '#526575',
    bg: '#F1F5F8',
    border: '#D6E1E9',
  },
};

export function formatMZN(amount: number): string {
  const formatted = new Intl.NumberFormat('pt-MZ', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
  return `${formatted} MZN`;
}

export function formatRating(avg: number): string {
  return avg.toFixed(1).replace('.', ',');
}

const LOCALE_BY_LANG: Record<SupportedLanguage, string> = {
  pt: 'pt-MZ',
  en: 'en-GB',
  es: 'es-ES',
  fr: 'fr-FR',
};

export function formatDateMZ(iso: string, lang: SupportedLanguage = 'pt'): string {
  try {
    return new Intl.DateTimeFormat(LOCALE_BY_LANG[lang] || 'pt-MZ', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function normalizePhoneMZ(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('258')) return digits;
  if (digits.length === 9 && digits.startsWith('8')) {
    return `258${digits}`;
  }
  return digits;
}
