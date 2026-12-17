import { useEffect, useState } from 'react';
import {
  TRANSLATIONS,
  type ColorMode,
  type LanguageCode,
} from '../i18n/translations';

const PREFS_KEY = 'cifralab_prefs_v1';

interface StudioPreferences {
  language: LanguageCode;
  colorMode: ColorMode;
}

const DEFAULT_PREFS: StudioPreferences = {
  language: 'pt',
  colorMode: 'dark',
};

function loadPreferences(): StudioPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    const sharedLanguage = window.localStorage.getItem('navarro_interface_language');
    const sharedTheme = window.localStorage.getItem('navarro_theme_preference');
    const sharedColorMode = sharedTheme === 'system'
      ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : sharedTheme === 'light' || sharedTheme === 'dark' ? sharedTheme : null;
    if (!raw) return {
      ...DEFAULT_PREFS,
      language: sharedLanguage === 'en' ? 'en' : 'pt',
      colorMode: sharedColorMode ?? DEFAULT_PREFS.colorMode,
    };
    const parsed = JSON.parse(raw) as Partial<StudioPreferences>;
    const validLangs: LanguageCode[] = ['pt', 'en', 'es', 'fr', 'de'];
    return {
      language: sharedLanguage === 'en' || sharedLanguage === 'pt'
        ? sharedLanguage
        : validLangs.includes(parsed.language as LanguageCode)
          ? (parsed.language as LanguageCode)
          : 'pt',
      colorMode: sharedColorMode ?? (parsed.colorMode === 'light' ? 'light' : 'dark'),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function usePreferences() {
  const [prefs, setPrefs] = useState<StudioPreferences>(() => loadPreferences());

  useEffect(() => {
    const onLanguageChange = (event: Event) => {
      const language = event instanceof CustomEvent ? event.detail : null;
      if (language !== 'pt' && language !== 'en') return;
      setPrefs((current) => current.language === language ? current : { ...current, language });
    };
    const onThemeChange = (event: Event) => {
      const colorMode = event instanceof CustomEvent ? event.detail : null;
      if (colorMode !== 'light' && colorMode !== 'dark') return;
      setPrefs((current) => current.colorMode === colorMode ? current : { ...current, colorMode });
    };
    window.addEventListener('navarro:preferences-changed', onLanguageChange);
    window.addEventListener('navarro:theme-changed', onThemeChange);
    return () => {
      window.removeEventListener('navarro:preferences-changed', onLanguageChange);
      window.removeEventListener('navarro:theme-changed', onThemeChange);
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    // Match NAVARRO's shared dark/light theme contract.
    root.dataset.theme = prefs.colorMode;
    root.classList.toggle('dark', prefs.colorMode === 'dark');
    root.lang = prefs.language === 'pt' ? 'pt-BR' : prefs.language;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
      if (prefs.language === 'pt' || prefs.language === 'en') {
        window.localStorage.setItem('navarro_interface_language', prefs.language);
        window.dispatchEvent(new CustomEvent('navarro:preferences-changed', { detail: prefs.language }));
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs]);

  const setLanguage = (language: LanguageCode) =>
    setPrefs((prev) => ({ ...prev, language }));

  const toggleColorMode = () =>
    setPrefs((prev) => ({
      ...prev,
      colorMode: prev.colorMode === 'dark' ? 'light' : 'dark',
    }));

  return {
    language: prefs.language,
    colorMode: prefs.colorMode,
    t: TRANSLATIONS[prefs.language],
    setLanguage,
    toggleColorMode,
  };
}
