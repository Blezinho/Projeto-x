import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { LANGUAGE_OPTION_MAP, SUPPORTED_LANGUAGES } from '../lib/i18n';
import { CountryFlag } from './CountryFlag';

interface LanguageSwitcherProps {
  compact?: boolean;
  darkSurface?: boolean;
}

export function LanguageSwitcher({
  compact = true,
  darkSurface = true,
}: LanguageSwitcherProps) {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    function onPointerDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const current = LANGUAGE_OPTION_MAP[language] || LANGUAGE_OPTION_MAP.pt;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t('languageLabel')}: ${current.label}`}
        title={`${t('languageLabel')}: ${current.label}`}
        className={`h-10 px-2.5 rounded-xl border flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          darkSurface
            ? 'border-[#D6E1E9] dark:border-[#243444] bg-white dark:bg-[#16222E] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B] text-[#152635] dark:text-[#F1F5F9]'
            : 'border-[#D6E1E9] bg-white hover:bg-[#F5F8FB] text-[#152635]'
        }`}
      >
        <CountryFlag language={current.code} size="sm" />
        <span className={compact ? 'hidden sm:inline' : 'inline'}>
          {compact ? current.shortCode : current.label}
        </span>
        <ChevronDown
          size={14}
          className={`text-[#798B99] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('languageLabel')}
          className={`absolute right-0 mt-2 w-56 rounded-2xl border shadow-lg p-1.5 z-50 ${
            darkSurface
              ? 'bg-white dark:bg-[#16222E] border-[#D6E1E9] dark:border-[#243444]'
              : 'bg-white border-[#D6E1E9]'
          }`}
        >
          {SUPPORTED_LANGUAGES.map((opt) => {
            const active = opt.code === language;
            return (
              <button
                key={opt.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setLanguage(opt.code, { persistRemote: true });
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                  active
                    ? darkSurface
                      ? 'bg-[#EAF7FD] dark:bg-[#006C98]/30 text-[#006C98] dark:text-[#66C7F0]'
                      : 'bg-[#EAF7FD] text-[#006C98]'
                    : darkSurface
                      ? 'text-[#152635] dark:text-[#F1F5F9] hover:bg-[#F5F8FB] dark:hover:bg-[#1C2C3B]'
                      : 'text-[#152635] hover:bg-[#F5F8FB]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <CountryFlag language={opt.code} size="md" />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold leading-tight truncate">
                      {opt.label}
                    </span>
                    <span
                      className={`block text-[11px] leading-tight truncate ${
                        darkSurface
                          ? 'text-[#526575] dark:text-[#94A3B8]'
                          : 'text-[#526575]'
                      }`}
                    >
                      {opt.country[language]}
                    </span>
                  </span>
                </span>
                {active && <Check size={14} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
