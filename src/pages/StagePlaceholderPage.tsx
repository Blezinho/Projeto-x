import { Link } from 'react-router-dom';
import { ArrowLeft, Clock } from 'lucide-react';

interface StagePlaceholderProps {
  title: string;
  stageNumber: number;
  description: string;
}

export function StagePlaceholderPage({
  title,
  stageNumber,
  description,
}: StagePlaceholderProps) {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-12">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-[#D6E1E9] shadow-sm p-8 text-center">
        <div className="w-12 h-12 rounded-xl bg-[#EAF7FD] border border-[#D6E1E9] flex items-center justify-center mx-auto mb-4">
          <Clock size={22} color="#006C98" />
        </div>
        <p className="text-xs font-semibold text-[#006C98] mb-1">
          Etapa {stageNumber} do plano de construção
        </p>
        <h1 className="text-2xl font-bold text-[#152635]">{title}</h1>
        <p className="mt-2 text-sm text-[#526575] leading-relaxed">{description}</p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold transition-colors"
        >
          <ArrowLeft size={16} />
          Voltar ao marketplace
        </Link>
      </div>
    </div>
  );
}
