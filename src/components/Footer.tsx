import { Link } from 'react-router-dom';
import { ADMIN_EMAIL, ADMIN_WHATSAPP, GUARANTEE_DAYS } from '../config';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';

export function Footer() {
  const { firebaseUser } = useAuth();
  const { t } = useLanguage();

  return (
    <footer className="bg-white border-t border-[#D6E1E9]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm text-[#526575]">
        <div className="space-y-2">
          <p className="font-bold text-base text-[#152635]">Pagefy Moçambique</p>
          <p className="text-xs leading-relaxed">
            {t('footerTagline', { days: GUARANTEE_DAYS })}
          </p>
        </div>

        <div className="space-y-2">
          <p className="font-semibold text-[#152635]">{t('footerContacts')}</p>
          <p className="text-xs">
            WhatsApp:{' '}
            <a
              href={`https://wa.me/${ADMIN_WHATSAPP}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#006C98] font-medium hover:underline"
            >
              +258 84 578 7603
            </a>
          </p>
          <p className="text-xs">
            Email:{' '}
            <a
              href={`mailto:${ADMIN_EMAIL}`}
              className="text-[#006C98] font-medium hover:underline"
            >
              {ADMIN_EMAIL}
            </a>
          </p>
        </div>

        <div className="space-y-2">
          <p className="font-semibold text-[#152635]">{t('footerNavLegal')}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
            {firebaseUser ? (
              <>
                <Link to="/" className="hover:text-[#152635] transition-colors">
                  {t('navMarketplace')}
                </Link>
                <Link to="/biblioteca" className="hover:text-[#152635] transition-colors">
                  {t('navLibrary')}
                </Link>
                <Link to="/compras" className="hover:text-[#152635] transition-colors">
                  {t('navOrdersShort')}
                </Link>
              </>
            ) : (
              <>
                <Link to="/entrar" className="hover:text-[#152635] transition-colors">
                  {t('navSignIn')}
                </Link>
                <Link to="/entrar?modo=criar" className="hover:text-[#152635] transition-colors">
                  {t('navSignUp')}
                </Link>
              </>
            )}
            <Link to="/termos" className="hover:text-[#152635] transition-colors">
              {t('navTerms')}
            </Link>
            <Link to="/privacidade" className="hover:text-[#152635] transition-colors">
              {t('navPrivacyShort')}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
