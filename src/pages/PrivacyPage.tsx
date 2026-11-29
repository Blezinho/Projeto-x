import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { ADMIN_EMAIL } from '../config';

export function PrivacyPage() {
  return (
    <div className="py-4 sm:py-6">
      <div className="max-w-3xl mx-auto">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#006C98] dark:text-[#66C7F0] hover:text-[#005676] mb-5"
        >
          <ArrowLeft size={16} />
          Voltar ao início
        </Link>

        <article className="bg-white dark:bg-[#16222E] rounded-[22px] border border-[#D6E1E9] dark:border-[#243444] shadow-xs p-6 sm:p-10 space-y-6">
          <header className="border-b border-[#D6E1E9] dark:border-[#243444] pb-5">
            <h1 className="text-[24px] sm:text-[30px] font-bold text-[#152635] dark:text-[#F1F5F9]">
              Privacidade e Segurança
            </h1>
            <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
              Como protegemos os teus dados de conta e os direitos de leitura na Pagefy.
            </p>
          </header>

          <div className="p-4 rounded-xl bg-[#EAF7FD] dark:bg-[#006C98]/20 border border-[#25A7E0]/40 flex items-start gap-3">
            <ShieldCheck size={18} color="#006C98" className="shrink-0 mt-0.5" />
            <p className="text-sm font-semibold text-[#152635] dark:text-[#F1F5F9]">
              Leitura pessoal protegida com marca de água do teu email. Capturas de ecrã, cópia, impressão e partilha são proibidas.
            </p>
          </div>

          <section className="space-y-2 text-sm text-[#526575] dark:text-[#94A3B8] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635] dark:text-[#F1F5F9]">
              1. Dados recolhidos
            </h2>
            <p>
              Recolhemos apenas o nome, endereço de email, contacto telefónico (quando fornecido), registos de pedidos M-Pesa/e-Mola, direitos de leitura e o teu progresso/marcadores de leitura.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#526575] dark:text-[#94A3B8] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635] dark:text-[#F1F5F9]">
              2. Marca de água e protecção anti-captura no leitor
            </h2>
            <p>
              Ao abrir qualquer e-book comprado na Pagefy, o leitor apresenta o teu email em marca de água visível sobre o conteúdo, bloqueia menu de contexto, cópia, impressão e atalhos de captura de ecrã, e oculta automaticamente o livro se a janela perder foco.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#526575] dark:text-[#94A3B8] leading-relaxed">
            <h2 className="text-base font-bold text-[#152635] dark:text-[#F1F5F9]">
              3. Armazenamento e controlo de acesso
            </h2>
            <p>
              Os dados e ficheiros originais são armazenados no Firebase (Authentication, Cloud Firestore e Storage privado) com validação no servidor em cada abertura de página e acesso restrito ao titular da conta e ao administrador autorizado ({ADMIN_EMAIL}).
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
