import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { ADMIN_EMAIL, GUARANTEE_DAYS } from '../config';

export function TermsPage() {
  return (
    <div className="bg-[#F5F8FB] min-h-[calc(100vh-4rem)] py-10">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#006C98] hover:text-[#005676] mb-6"
        >
          <ArrowLeft size={16} />
          Voltar ao início
        </Link>

        <article className="bg-white rounded-2xl border border-[#D6E1E9] shadow-xs p-6 sm:p-10 space-y-6">
          <header className="border-b border-[#D6E1E9] pb-5">
            <h1 className="text-[26px] sm:text-[32px] font-bold text-[#152635]">
              Termos de Uso da Pagefy
            </h1>
            <p className="text-sm text-[#526575] mt-1">
              Condições aplicáveis aos direitos de leitura digital em Moçambique.
            </p>
          </header>

          <div className="p-4 rounded-xl bg-[#EAF7FD] border border-[#25A7E0]/40 flex items-start gap-3">
            <ShieldAlert size={18} color="#006C98" className="shrink-0 mt-0.5" />
            <p className="text-sm font-semibold text-[#152635]">
              Conteúdo protegido, com marca de água do teu email. A partilha é proibida.
            </p>
          </div>

          <section className="space-y-2 text-sm text-[#526575] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635]">
              1. Natureza do serviço (direito de leitura)
            </h2>
            <p>
              Ao concluir um pedido na Pagefy, o utilizador adquire uma licença pessoal, intransmissível e não exclusiva de leitura digital associada à sua conta Pagefy. Não é vendido o ficheiro fonte para redistribuição nem para transferência livre fora do leitor da plataforma.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#526575] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635]">
              2. Pagamentos em MZN e activação
            </h2>
            <p>
              Os pagamentos são realizados em meticais (MZN) por M-Pesa ou e-Mola após atendimento via WhatsApp. A libertação do acesso ocorre depois da confirmação manual da referência de transacção pelo administrador.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#526575] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635]">
              3. Garantia de {GUARANTEE_DAYS} dias
            </h2>
            <p>
              O leitor dispõe de {GUARANTEE_DAYS} dias de garantia a contar da primeira activação efectiva do e-book. Quando o reembolso é confirmado dentro do prazo, o valor é devolvido por M-Pesa ou e-Mola e o direito de leitura é revogado.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#526575] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635]">
              4. Propriedade intelectual e marca de água
            </h2>
            <p>
              Conteúdo protegido, com marca de água do teu email. A partilha é proibida. É interdita a reprodução, impressão, captura sistemática, venda ou partilha de credenciais de acesso com terceiros, podendo resultar na revogação do acesso sem prejuízo das medidas legais aplicáveis.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#526575] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635]">5. Suporte</h2>
            <p>
              Para dúvidas ou apoio técnico, contacta a administração pelo email{' '}
              <strong className="text-[#152635]">{ADMIN_EMAIL}</strong> ou pelo WhatsApp +258 84 578 7603.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
