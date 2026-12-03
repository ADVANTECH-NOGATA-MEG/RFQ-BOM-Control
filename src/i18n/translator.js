import en from './locales/en/common.json';
import zhTW from './locales/zh-TW/common.json';
import ja from './locales/ja/common.json';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from './config';

const dictionaries = {
  en,
  'zh-TW': zhTW,
  ja,
};

function getByPath(obj, path) {
  return String(path)
    .split('.')
    .reduce((acc, key) => (acc && typeof acc === 'object' ? acc[key] : undefined), obj);
}

function interpolate(template, params) {
  return String(template).replace(/\{(\w+)\}/g, (_, name) => {
    if (Object.prototype.hasOwnProperty.call(params, name)) {
      return String(params[name]);
    }
    return `{${name}}`;
  });
}

function getLanguageDictionary(lng) {
  if (SUPPORTED_LANGUAGES.includes(lng)) {
    return dictionaries[lng];
  }
  return dictionaries[DEFAULT_LANGUAGE];
}

export function t(key, params = {}, lng = DEFAULT_LANGUAGE) {
  const activeDictionary = getLanguageDictionary(lng);
  const translated = getByPath(activeDictionary, key);
  const fallback = getByPath(dictionaries[DEFAULT_LANGUAGE], key);
  const value = translated ?? fallback ?? key;

  return interpolate(value, params);
}
