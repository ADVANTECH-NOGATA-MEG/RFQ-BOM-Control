import { createContext, useContext, useMemo, useState } from 'react';
import { LANGUAGE_STORAGE_KEY, resolveLanguage } from '../i18n/config';

const LanguageContext = createContext(null);

function getStoredLanguage() {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function LanguageProvider({ children, initialLanguage }) {
  const [language, setLanguageState] = useState(() => {
    const override = initialLanguage ?? getStoredLanguage();
    const browser = typeof navigator !== 'undefined' ? navigator.language : 'en';
    return resolveLanguage({ override, browser });
  });

  const setLanguage = (nextLanguage) => {
    const resolved = resolveLanguage({ override: nextLanguage, browser: language });
    setLanguageState(resolved);

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, resolved);
      } catch {
        // no-op: storage can fail in private mode or restricted environments
      }
    }
  };

  const value = useMemo(
    () => ({ language, setLanguage }),
    [language]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }

  return context;
}
