import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { auth } from '../lib/firebase';
import { LANGUAGE_OPTION_MAP, TranslationKey, translate } from '../lib/i18n';
import { SupportedLanguage } from '../types';
import { useAuth } from './AuthContext';

const LANG_STORAGE_KEY = 'pagefy_language_v1';

function readStoredLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'pt';
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (raw === 'pt' || raw === 'en' || raw === 'es' || raw === 'fr') {
      return raw;
    }
  } catch {
    // Ignora caso localStorage esteja indisponível
  }
  return 'pt';
}

function writeStoredLanguage(lang: SupportedLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignora
  }
}

interface LanguageContextValue {
  language: SupportedLanguage;
  locale: string;
  setLanguage: (lang: SupportedLanguage, options?: { persistRemote?: boolean }) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { firebaseUser, profile, updateUserProfile } = useAuth();
  const [language, setLanguageState] = useState<SupportedLanguage>(() =>
    readStoredLanguage()
  );

  // Sincroniza quando o perfil do Firestore carrega o idioma guardado do utilizador
  useEffect(() => {
    const profileLang = profile?.language;
    if (
      profileLang === 'pt' ||
      profileLang === 'en' ||
      profileLang === 'es' ||
      profileLang === 'fr'
    ) {
      setLanguageState(profileLang);
      writeStoredLanguage(profileLang);
    }
  }, [profile?.language]);

  // Mantém <html lang="..."> e Firebase Auth languageCode em sintonia
  useEffect(() => {
    const meta = LANGUAGE_OPTION_MAP[language] || LANGUAGE_OPTION_MAP.pt;
    if (typeof document !== 'undefined') {
      document.documentElement.lang = meta.htmlLang;
    }
    auth.languageCode = language;
  }, [language]);

  const setLanguage = useCallback(
    (next: SupportedLanguage, options?: { persistRemote?: boolean }) => {
      setLanguageState(next);
      writeStoredLanguage(next);
      if (options?.persistRemote && firebaseUser) {
        void updateUserProfile({ language: next }).catch(() => undefined);
      }
    },
    [firebaseUser, updateUserProfile]
  );

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) =>
      translate(language, key, vars),
    [language]
  );

  const locale = (LANGUAGE_OPTION_MAP[language] || LANGUAGE_OPTION_MAP.pt).locale;

  return (
    <LanguageContext.Provider value={{ language, locale, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage deve ser utilizado dentro de LanguageProvider');
  }
  return ctx;
}
