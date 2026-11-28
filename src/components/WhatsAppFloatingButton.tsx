import { MessageCircle } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { ADMIN_WHATSAPP } from '../config';

export function WhatsAppFloatingButton() {
  const location = useLocation();

  // Não sobrepor ao leitor em ecrã inteiro
  if (location.pathname.startsWith('/ler/')) {
    return null;
  }

  const href = `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(
    'Olá equipa Pagefy! Gostava de tirar uma dúvida sobre os e-books.'
  )}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar pelo WhatsApp Pagefy"
      className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 h-11 px-4 rounded-full bg-[#217346] hover:bg-[#1a5c38] text-white text-sm font-semibold shadow-md transition-transform hover:-translate-y-0.5"
    >
      <MessageCircle size={18} />
      <span className="hidden sm:inline">WhatsApp</span>
    </a>
  );
}
