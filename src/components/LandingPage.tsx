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

const FAQ_ITEMS = [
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
];

export function LandingPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="bg-[#F5F8FB] text-[#152635]">
      {/* Secção Hero principal */}
      <section className="bg-white border-b border-[#D6E1E9]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <h1 className="text-[28px] sm:text-[40px] lg:text-[44px] font-bold text-[#152635] leading-[1.14] tracking-tight max-w-xl">
              A forma simples de ler e-books em Moçambique
            </h1>

            <p className="text-base sm:text-lg text-[#526575] leading-relaxed max-w-xl">
              Adquire o direito de leitura associado à tua conta, paga em meticais por M-Pesa ou e-Mola via WhatsApp e lê em PDF ou EPUB em qualquer dispositivo.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                to="/entrar?modo=criar"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#006C98] hover:bg-[#005676] text-white text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
              >
                Criar conta gratuita
                <ArrowRight size={17} />
              </Link>
              <Link
                to="/entrar"
                className="inline-flex items-center justify-center px-6 py-3 rounded-xl border border-[#D6E1E9] bg-white hover:bg-[#EAF7FD] text-[#006C98] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
              >
                Entrar para ver catálogo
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
              Como funciona a Pagefy
            </h2>
            <p className="mt-2 text-base text-[#526575]">
              Em três passos simples passas da escolha ao leitor protegido, sem precisar de cartão internacional.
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
              Perguntas frequentes
            </h2>
            <p className="mt-2 text-base text-[#526575]">
              Respostas rápidas sobre pagamentos, activação e leitura na plataforma.
            </p>
          </div>

          <div className="divide-y divide-[#D6E1E9] border-t border-b border-[#D6E1E9]">
            {FAQ_ITEMS.map((item, idx) => {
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
                Pronto para começar a ler?
              </h3>
              <p className="text-sm text-[#526575] mt-1">
                Cria a tua conta em menos de um minuto e explora os e-books disponíveis.
              </p>
            </div>
            <Link
              to="/entrar?modo=criar"
              className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              Criar conta
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
