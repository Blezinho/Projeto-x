import { SupportedLanguage } from '../types';

interface CountryFlagProps {
  language: SupportedLanguage;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-5 h-3.5',
  md: 'w-6 h-4',
  lg: 'w-8 h-5.5',
};

export function CountryFlag({
  language,
  size = 'md',
  className = '',
}: CountryFlagProps) {
  const baseClass = `${SIZE_CLASSES[size]} inline-block shrink-0 rounded-[3px] overflow-hidden ring-1 ring-black/10 dark:ring-white/15 ${className}`;

  if (language === 'pt') {
    // Bandeira de Moçambique
    return (
      <svg
        viewBox="0 0 36 24"
        className={baseClass}
        aria-hidden="true"
      >
        <rect width="36" height="8" y="0" fill="#007168" />
        <rect width="36" height="1" y="7.5" fill="#FFFFFF" />
        <rect width="36" height="7" y="8.5" fill="#111827" />
        <rect width="36" height="1" y="15.5" fill="#FFFFFF" />
        <rect width="36" height="8" y="16" fill="#FCE100" />
        <polygon points="0,0 15,12 0,24" fill="#D21034" />
        <polygon
          points="5.6,9.2 6.4,11.3 8.6,11.3 6.8,12.6 7.5,14.7 5.6,13.4 3.7,14.7 4.4,12.6 2.6,11.3 4.8,11.3"
          fill="#FCE100"
        />
      </svg>
    );
  }

  if (language === 'en') {
    // Bandeira do Reino Unido
    return (
      <svg viewBox="0 0 36 24" className={baseClass} aria-hidden="true">
        <rect width="36" height="24" fill="#012169" />
        <path d="M0,0 L36,24 M36,0 L0,24" stroke="#FFFFFF" strokeWidth="4.2" />
        <path d="M0,0 L36,24 M36,0 L0,24" stroke="#C8102E" strokeWidth="2" />
        <path d="M18,0 V24 M0,12 H36" stroke="#FFFFFF" strokeWidth="6.5" />
        <path d="M18,0 V24 M0,12 H36" stroke="#C8102E" strokeWidth="3.8" />
      </svg>
    );
  }

  if (language === 'es') {
    // Bandeira de Espanha
    return (
      <svg viewBox="0 0 36 24" className={baseClass} aria-hidden="true">
        <rect width="36" height="6" y="0" fill="#AA151B" />
        <rect width="36" height="12" y="6" fill="#F1BF00" />
        <rect width="36" height="6" y="18" fill="#AA151B" />
        <rect x="8.5" y="9" width="3.5" height="5.5" rx="1" fill="#AA151B" />
        <rect x="9.3" y="10" width="1.9" height="3.2" rx="0.5" fill="#F1BF00" />
      </svg>
    );
  }

  // Bandeira de França
  return (
    <svg viewBox="0 0 36 24" className={baseClass} aria-hidden="true">
      <rect width="12" height="24" x="0" fill="#002395" />
      <rect width="12" height="24" x="12" fill="#FFFFFF" />
      <rect width="12" height="24" x="24" fill="#ED2939" />
    </svg>
  );
}
