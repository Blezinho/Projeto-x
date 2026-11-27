import { ADMIN_WHATSAPP, CURRENCY } from '../config';
import { normalizePhoneMZ } from '../types';

export function generateOrderCode(): string {
  const digits = Math.floor(10000 + Math.random() * 90000);
  return `PGF-${digits}`;
}

export function buildMarketplaceWhatsAppMessage(params: {
  ebookTitle: string;
  price: number;
  orderCode: string;
}): string {
  return `Olá! Quero solicitar acesso ao e-book ${params.ebookTitle} na Pagefy. Preço: ${params.price} ${CURRENCY}. Código do pedido: ${params.orderCode}.`;
}

export function buildMarketplaceWhatsAppUrl(params: {
  ebookTitle: string;
  price: number;
  orderCode: string;
}): string {
  const message = buildMarketplaceWhatsAppMessage(params);
  return `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(message)}`;
}

export function buildSaleLinkWhatsAppMessage(params: {
  ebookTitle: string;
  price: number;
}): string {
  return `Olá! Quero adquirir acesso ao e-book "${params.ebookTitle}" na Pagefy (${params.price} ${CURRENCY}).`;
}

export function buildSaleLinkWhatsAppUrl(params: {
  ebookTitle: string;
  price: number;
}): string {
  const message = buildSaleLinkWhatsAppMessage(params);
  return `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(message)}`;
}

export function buildActivationWhatsAppUrl(params: {
  buyerPhone: string;
  ebookTitle: string;
  activationUrl: string;
}): string {
  const phone = normalizePhoneMZ(params.buyerPhone);
  const message = `Olá! O teu pagamento do e-book "${params.ebookTitle}" na Pagefy foi confirmado. Acede ao link privado (válido por 48h e de uso único) para activar na tua conta: ${params.activationUrl}`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
