import { describe, expect, it } from 'vitest';
import { t } from '../translator';

describe('translator', () => {
  it('returns translated string in requested language', () => {
    expect(t('auth.signIn', {}, 'ja')).toBe('サインイン');
  });

  it('falls back to en when key missing in target language', () => {
    expect(t('nav.quotations', {}, 'zh-CN')).toBe('Quotations');
  });

  it('falls back to key when missing in all dictionaries', () => {
    expect(t('nonexistent.path', {}, 'ja')).toBe('nonexistent.path');
  });

  it('applies interpolation params', () => {
    expect(t('common.welcome', { name: 'Aki' }, 'ja')).toBe('ようこそ、Akiさん！');
  });

  it('keeps unresolved placeholder when parameter is missing', () => {
    expect(t('common.welcome', {}, 'en')).toBe('Welcome, {name}!');
  });
});
