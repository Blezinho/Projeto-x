import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  MessageCircle,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { GUARANTEE_DAYS } from '../config';
import { useLanguage } from '../contexts/LanguageContext';
import { SupportedLanguage } from '../types';

const FAQ_BY_LANG: Record<SupportedLanguage, Array<{ q: string; a: string }>> = {
  pt: [
    {
      q: 'Preciso de cartão bancário internacional para comprar?',
      a: 'Não. Todos os direitos de leitura na Pagefy são pagos em meticais (MZN) por M-Pesa ou e-Mola, combinando directamente pelo nosso WhatsApp oficial.',
    },
    {
      q: 'Como recebo o e-book depois de pagar?',
      a: 'Assim que o administrador confirma a transacção M-Pesa ou e-Mola, o título aparece de imediato na secção “Minha biblioteca” da tua conta. Se comprares antes de criar conta, recebes um link único de activação válido por 48 horas.',
    },
    {
      q: 'Posso ler no telemóvel e continuar no computador?',
      a: 'Sim. O direito de leitura fica associado à tua conta Pagefy. Podes entrar no telemóvel, tablet ou computador e retomar exactamente da página ou passagem onde paraste.',
    },
    {
      q: `Como funciona a garantia de ${GUARANTEE_DAYS} dias?`,
      a: `Durante ${GUARANTEE_DAYS} dias a contar da primeira activação do acesso, podes solicitar devolução directamente na página “Compras”. Após análise, o reembolso é enviado por M-Pesa ou e-Mola.`,
    },
    {
      q: 'Posso descarregar o ficheiro PDF ou EPUB para partilhar?',
      a: 'Não. A Pagefy comercializa direitos de leitura online dentro da plataforma, com marca de água do teu email. A cópia, impressão ou partilha de ficheiros é proibida.',
    },
  ],
  en: [
    {
      q: 'Do I need an international bank card to buy?',
      a: 'No. All reading rights on Pagefy are paid in Meticais (MZN) via M-Pesa or e-Mola, arranged directly through our official WhatsApp.',
    },
    {
      q: 'How do I receive the e-book after paying?',
      a: 'Once the administrator confirms your M-Pesa or e-Mola payment, the title appears immediately in your “My Library” section.',
    },
    {
      q: 'Can I read on my phone and continue on my computer?',
      a: 'Yes. Reading access is linked to your Pagefy account so you can switch devices and pick up right where you left off.',
    },
    {
      q: `How does the ${GUARANTEE_DAYS}-day guarantee work?`,
      a: `Within ${GUARANTEE_DAYS} days of activation, you can request a refund directly on the “My Purchases” page.`,
    },
    {
      q: 'Can I download the PDF or EPUB file to share?',
      a: 'No. Pagefy provides protected online reading within the platform with your email watermark.',
    },
  ],
  es: [
    {
      q: '¿Necesito tarjeta bancaria internacional para comprar?',
      a: 'No. Todos los derechos de lectura en Pagefy se pagan en meticales (MZN) por M-Pesa o e-Mola directamente por WhatsApp.',
    },
    {
      q: '¿Cómo recibo el e-book después de pagar?',
      a: 'En cuanto el administrador confirma tu pago por M-Pesa o e-Mola, el título aparece de inmediato en “Mi biblioteca”.',
    },
    {
      q: '¿Puedo leer en el móvil y seguir en el ordenador?',
      a: 'Sí. Tu acceso queda asociado a tu cuenta Pagefy para continuar en cualquier dispositivo desde la última página.',
    },
    {
      q: `¿Cómo funciona la garantía de ${GUARANTEE_DAYS} días?`,
      a: `Durante ${GUARANTEE_DAYS} días desde la activación, puedes solicitar la devolución en “Mis compras”.`,
    },
    {
      q: '¿Puedo descargar el PDF o EPUB para compartirlo?',
      a: 'No. Pagefy ofrece lectura protegida en línea con marca de agua de tu correo electrónico.',
    },
  ],
  fr: [
    {
      q: 'Ai-je besoin d’une carte bancaire internationale ?',
      a: 'Non. Tous les accès sur Pagefy se paient en meticais (MZN) via M-Pesa ou e-Mola directement sur notre WhatsApp officiel.',
    },
    {
      q: 'Comment recevoir l’e-book après le paiement ?',
      a: 'Dès confirmation du paiement par l’administrateur, le titre apparaît immédiatement dans « Ma bibliothèque ».',
    },
    {
      q: 'Puis-je lire sur téléphone et continuer sur ordinateur ?',
      a: 'Oui. Votre accès est lié à votre compte Pagefy pour reprendre exactement où vous vous êtes arrêté.',
    },
    {
      q: `Comment fonctionne la garantie de ${GUARANTEE_DAYS} jours ?`,
      a: `Pendant ${GUARANTEE_DAYS} jours après l’activation, vous pouvez demander un remboursement dans « Mes achats ».`,
    },
    {
      q: 'Puis-je télécharger le PDF ou l’EPUB pour le partager ?',
      a: 'Non. Pagefy propose une lecture protégée en ligne avec le filigrane de votre adresse email.',
    },
  ],
};

export function LandingPage() {
  const { language, t } = useLanguage();
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const faqItems = FAQ_BY_LANG[language] || FAQ_BY_LANG.pt;

  return (
    <div className="bg-[#F5F8FB] text-[#152635]">
      {/* Secção Hero principal */}
      <section className="bg-white border-b border-[#D6E1E9]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <h1 className="text-[28px] sm:text-[40px] lg:text-[44px] font-bold text-[#152635] leading-[1.14] tracking-tight max-w-xl">
              {t('landingHeroTitle')}
            </h1>

            <p className="text-base sm:text-lg text-[#526575] leading-relaxed max-w-xl">
              {t('landingHeroSubtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                to="/entrar?modo=criar"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#006C98] hover:bg-[#005676] text-white text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
              >
                {t('landingCreateAccount')}
                <ArrowRight size={17} />
              </Link>
              <Link
                to="/entrar"
                className="inline-flex items-center justify-center px-6 py-3 rounded-xl border border-[#D6E1E9] bg-white hover:bg-[#EAF7FD] text-[#006C98] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
              >
                {t('landingSignInCatalog')}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-[#D6E1E9] bg-[#EAF7FD] shadow-sm aspect-[4/3]">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_pagefy_reading_1795853540388.jpg"
                  alt="Leitura digital da Pagefy em tablet e telemóvel"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                  <BookOpen size={44} color="#25A7E0" />
                  <p className="mt-3 text-base font-semibold text-[#152635]">
                    Leitura digital sincronizada
                  </p>
                  <p className="mt-1 text-sm text-[#526575]">
                    Telemóvel, tablet e computador na mesma conta Pagefy
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Faixa métodos de pagamento e garantia */}
      <section
        id="pagamentos"
        className="bg-[#EAF7FD]/60 border-b border-[#D6E1E9]"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-[#D6E1E9] p-5 flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-lg bg-[#EAF7FD] flex items-center justify-center shrink-0">
              <Smartphone size={20} color="#006C98" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#152635]">M-Pesa</h2>
              <p className="text-sm text-[#526575] mt-0.5">
                Pagamento directo em MZN pelo teu telemóvel Vodacom, confirmado via WhatsApp.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#D6E1E9] p-5 flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-lg bg-[#EAF7FD] flex items-center justify-center shrink-0">
              <MessageCircle size={20} color="#006C98" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#152635]">e-Mola</h2>
              <p className="text-sm text-[#526575] mt-0.5">
                Transferência simples em meticais pela rede Movitel com atendimento humano rápido.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#D6E1E9] p-5 flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-lg bg-[#EBF7F0] flex items-center justify-center shrink-0">
              <ShieldCheck size={20} color="#217346" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#152635]">
                Garantia de {GUARANTEE_DAYS} dias
              </h2>
              <p className="text-sm text-[#526575] mt-0.5">
                Pede devolução em “Compras” dentro de {GUARANTEE_DAYS} dias após activação se não ficares satisfeito.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Como funciona em 3 passos */}
      <section id="como-funciona" className="py-14 sm:py-18">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-10">
            <h2 className="text-[26px] sm:text-[32px] font-bold text-[#152635] leading-tight">
              {t('landingHowTitle')}
            </h2>
            <p className="mt-2 text-base text-[#526575]">
              {t('landingHowSubtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-2xl border border-[#D6E1E9] p-6 sm:p-7 space-y-3">
              <span className="inline-block text-sm font-bold text-[#25A7E0] tabular-nums">
                01. Escolhe
              </span>
              <h3 className="text-lg font-bold text-[#152635]">
                Cria conta e escolhe o e-book
              </h3>
              <p className="text-sm text-[#526575] leading-relaxed">
                Inicia sessão na Pagefy para consultar o catálogo completo, ver descrições, avaliações verificadas e escolher o título certo.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#D6E1E9] p-6 sm:p-7 space-y-3">
              <span className="inline-block text-sm font-bold text-[#25A7E0] tabular-nums">
                02. Paga pelo WhatsApp
              </span>
              <h3 className="text-lg font-bold text-[#152635]">
                Combina e paga em MZN
              </h3>
              <p className="text-sm text-[#526575] leading-relaxed">
                Solicita acesso com código único, envia a mensagem pronta para o nosso WhatsApp e realiza o pagamento por M-Pesa ou e-Mola.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#D6E1E9] p-6 sm:p-7 space-y-3">
              <span className="inline-block text-sm font-bold text-[#25A7E0] tabular-nums">
                03. Lê na tua biblioteca
              </span>
              <h3 className="text-lg font-bold text-[#152635]">
                Retoma sempre de onde paraste
              </h3>
              <p className="text-sm text-[#526575] leading-relaxed">
                Após confirmação, o acesso fica activo na tua biblioteca para leres em PDF ou EPUB no telemóvel, tablet ou computador.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Perguntas frequentes em acordeão */}
      <section id="faq" className="bg-white border-t border-[#D6E1E9] py-14 sm:py-18">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <div className="mb-8">
            <h2 className="text-[26px] sm:text-[32px] font-bold text-[#152635] leading-tight">
              {t('landingFaqTitle')}
            </h2>
            <p className="mt-2 text-base text-[#526575]">
              {t('landingFaqSubtitle')}
            </p>
          </div>

          <div className="divide-y divide-[#D6E1E9] border-t border-b border-[#D6E1E9]">
            {faqItems.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                  >
                    <span className="text-base font-semibold text-[#152635] group-hover:text-[#006C98] transition-colors">
                      {item.q}
                    </span>
                    <ChevronDown
                      size={18}
                      color="#526575"
                      className={`shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-[#006C98]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-5 pr-8 text-sm text-[#526575] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-10 p-6 sm:p-8 rounded-2xl bg-[#EAF7FD] border border-[#D6E1E9] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-[#152635]">
                {t('landingReadyTitle')}
              </h3>
              <p className="text-sm text-[#526575] mt-1">
                {t('landingReadySubtitle')}
              </p>
            </div>
            <Link
              to="/entrar?modo=criar"
              className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              {t('navSignUp')}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
