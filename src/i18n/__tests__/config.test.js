import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LANGUAGE,
  normalizeBrowserLanguage,
  resolveLanguage,
} from '../config';

describe('normalizeBrowserLanguage', () => {
  it('maps zh-hant variants to zh-TW', () => {
    expect(normalizeBrowserLanguage('zh-Hant-HK')).toBe('zh-TW');
  });

  it('falls back to default language for unsupported values', () => {
    expect(normalizeBrowserLanguage('fr-FR')).toBe(DEFAULT_LANGUAGE);
    expect(normalizeBrowserLanguage()).toBe(DEFAULT_LANGUAGE);
  });
});

describe('resolveLanguage', () => {
  it('prefers user override', () => {
    expect(resolveLanguage({ override: 'ja', browser: 'en-US' })).toBe('ja');
  });

  it('uses mapped browser language when no override', () => {
    expect(resolveLanguage({ override: null, browser: 'zh-TW' })).toBe('zh-TW');
  });

  it('falls back to en for unsupported browser language', () => {
    expect(resolveLanguage({ override: null, browser: 'fr-FR' })).toBe('en');
  });
});
