import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { EbookCover } from '../components/EbookCover';
import { GUARANTEE_DAYS } from '../config';
import { fetchEbookById } from '../hooks/useEbooks';
import {
  buildSaleLinkWhatsAppMessage,
  buildSaleLinkWhatsAppUrl,
} from '../lib/whatsapp';
import { Ebook, formatMZN } from '../types';

export function PublicSaleLinkPage() {
  const { ebookId } = useParams<{ ebookId: string }>();
  const [ebook, setEbook] = useState<Ebook | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!ebookId) return;
      setLoading(true);
      try {
        const found = await fetchEbookById(ebookId);
        if (active) setEbook(found);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [ebookId]);

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-12">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-[#D6E1E9] p-8 animate-pulse space-y-4">
          <div className="h-6 bg-[#D6E1E9] rounded w-2/3" />
          <div className="h-4 bg-[#D6E1E9] rounded w-1/2" />
          <div className="h-12 bg-[#EAF7FD] rounded-xl w-full" />
        </div>
      </div>
    );
  }

  if (!ebook) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#D6E1E9] p-8 text-center">
          <h1 className="text-xl font-bold text-[#152635]">
            Link de venda indisponível
          </h1>
          <p className="mt-2 text-sm text-[#526575]">
            Não encontrámos este e-book no catálogo da Pagefy.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
          >
            Explorar marketplace
          </Link>
        </div>
      </div>
    );
  }

  const whatsappUrl = buildSaleLinkWhatsAppUrl({
    ebookTitle: ebook.title,
    price: ebook.price,
  });
  const whatsappMessage = buildSaleLinkWhatsAppMessage({
    ebookTitle: ebook.title,
    price: ebook.price,
  });

  async function handleCopyMessage() {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Silencioso caso a área de transferência não esteja disponível
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] py-10 px-4">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-[#D6E1E9] shadow-sm overflow-hidden">
        <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
          <div className="sm:col-span-4 max-w-[200px] mx-auto sm:max-w-none w-full">
            <div className="rounded-xl overflow-hidden border border-[#D6E1E9]">
              <EbookCover src={ebook.coverUrl} title={ebook.title} />
            </div>
          </div>

          <div className="sm:col-span-8 space-y-4">
            <div className="text-xs font-medium text-[#526575]">
              {ebook.niche} · <span className="uppercase">{ebook.fileType}</span> · {ebook.author}
            </div>

            <h1 className="text-2xl font-bold text-[#152635] leading-snug">
              {ebook.title}
            </h1>

            <p className="text-sm text-[#526575] leading-relaxed line-clamp-3">
              {ebook.description}
            </p>

            <div className="pt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#152635] tabular-nums">
                {formatMZN(ebook.price)}
              </span>
              <span className="text-xs text-[#526575]">
                Pagamento único via M-Pesa ou e-Mola
              </span>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white font-semibold text-sm transition-colors whitespace-nowrap"
              >
                <MessageCircle size={18} />
                Comprar pelo WhatsApp
                <ExternalLink size={14} />
              </a>

              <Link
                to={`/ebook/${ebook.id}`}
                className="inline-flex items-center justify-center px-4 py-3 rounded-lg border border-[#D6E1E9] text-[#152635] hover:bg-[#F5F8FB] font-semibold text-sm transition-colors whitespace-nowrap"
              >
                Ver detalhes no site
              </Link>
            </div>
          </div>
        </div>

        <div className="bg-[#F5F8FB] border-t border-[#D6E1E9] px-6 sm:px-8 py-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#526575]">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone size={14} color="#25A7E0" />
              Atendimento directo por WhatsApp · M-Pesa / e-Mola
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={14} color="#217346" />
              Garantia de {GUARANTEE_DAYS} dias após activação
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-[#D6E1E9] text-xs text-[#526575]">
            <p className="truncate">{whatsappMessage}</p>
            <button
              type="button"
              onClick={handleCopyMessage}
              className="inline-flex items-center gap-1 text-[#006C98] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copiado' : 'Copiar texto'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
