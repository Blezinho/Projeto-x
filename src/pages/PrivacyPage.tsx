import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ADMIN_EMAIL } from '../config';

export function PrivacyPage() {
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
              Política de Privacidade
            </h1>
            <p className="text-sm text-[#526575] mt-1">
              Como tratamos os teus dados de conta, compras e leitura na Pagefy.
            </p>
          </header>

          <section className="space-y-2 text-sm text-[#526575] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635]">1. Dados recolhidos</h2>
            <p>
              Recolhemos apenas o nome, endereço de email, contacto telefónico (quando fornecido), registos de pedidos M-Pesa/e-Mola, direitos de leitura e o teu progresso/marcadores de leitura.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#526575] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635]">
              2. Utilização da marca de água
            </h2>
            <p>
              O teu endereço de email é apresentado de forma discreta sobre as páginas do leitor apenas para identificar a licença pessoal e desencorajar a cópia ou distribuição não autorizada.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#526575] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635]">
              3. Armazenamento e segurança
            </h2>
            <p>
              Os dados são armazenados no Firebase (Authentication, Cloud Firestore e Storage) com regras de acesso restrito ao titular da conta e ao administrador autorizado ({ADMIN_EMAIL}).
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
