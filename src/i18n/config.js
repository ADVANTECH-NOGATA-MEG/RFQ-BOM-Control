export const SUPPORTED_LANGUAGES = ['en', 'zh-TW', 'ja'];
export const DEFAULT_LANGUAGE = 'en';
export const LANGUAGE_STORAGE_KEY = 'rfq_lang';

export function normalizeBrowserLanguage(raw) {
  if (!raw || typeof raw !== 'string') {
    return DEFAULT_LANGUAGE;
  }

  const lower = raw.toLowerCase();
  if (lower.startsWith('zh-tw') || lower.startsWith('zh-hant')) {
    return 'zh-TW';
  }
  if (lower.startsWith('ja')) {
    return 'ja';
  }
  if (lower.startsWith('en')) {
    return 'en';
  }

  return DEFAULT_LANGUAGE;
}

export function resolveLanguage({ override, browser } = {}) {
  if (SUPPORTED_LANGUAGES.includes(override)) {
    return override;
  }

  return normalizeBrowserLanguage(browser);
}
