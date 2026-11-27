import { Link } from 'react-router-dom';
import { GUARANTEE_DAYS } from '../config';

export function Footer() {
  return (
    <footer className="bg-white border-t border-[#D6E1E9]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[#526575]">
        <div>
          <p className="font-semibold text-[#152635]">Pagefy Moçambique</p>
          <p className="text-xs mt-0.5">
            Direitos de leitura digital em PDF e EPUB · Pagamento por M-Pesa e e-Mola (MZN) · Garantia de {GUARANTEE_DAYS} dias
          </p>
        </div>

        <div className="flex items-center gap-5 text-sm">
          <Link to="/" className="hover:text-[#152635] transition-colors">
            Marketplace
          </Link>
          <Link to="/biblioteca" className="hover:text-[#152635] transition-colors">
            Minha biblioteca
          </Link>
          <Link to="/compras" className="hover:text-[#152635] transition-colors">
            Compras
          </Link>
        </div>
      </div>
    </footer>
  );
}
