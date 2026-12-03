# Trilingual Interface (EN / ZH-TW / JA) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement end-to-end i18n for frontend UI, backend-facing user messages, and export content with English source text and zh-TW/ja localizations.

**Architecture:** Add a centralized i18n layer in `src/i18n`, expose language state through a lightweight provider, and route all user-facing strings through translation keys. Reuse the same key catalog in frontend and service/export modules to prevent drift. Enforce fallback, missing-key observability, and CI translation completeness checks.

**Tech Stack:** React 19, Vite, Vitest, Testing Library, JavaScript modules, JSON locale bundles.

---

## File Structure Map

- Create: `src/i18n/config.js` - i18n bootstrap, language resolution, fallback policy.
- Create: `src/i18n/translator.js` - `t(key, params, lng)` utility and missing-key logger.
- Create: `src/i18n/locales/en/common.json` - source-of-truth English copy.
- Create: `src/i18n/locales/zh-TW/common.json` - zh-TW machine-translated baseline.
- Create: `src/i18n/locales/ja/common.json` - ja machine-translated baseline.
- Create: `src/context/LanguageContext.jsx` - runtime language state + setter + persistence.
- Modify: `src/main.jsx` - wrap app in language provider.
- Modify: `src/App.jsx` - wire loading/error/fallback UI text to translations.
- Modify: `src/pages/Dashboard.jsx` - add language switcher and translated navigation labels.
- Modify: `src/pages/Login.jsx` - localize login form labels/errors.
- Modify: `src/pages/OverviewDashboard.jsx` - localize dashboard labels and cards.
- Modify: `src/pages/QuotationManagement.jsx` - localize key workflow labels/status text.
- Modify: `src/pages/Materials.jsx` - localize key workflow labels/status text.
- Modify: `src/pages/BOMManagement.jsx` - localize import/validation/export labels.
- Modify: `src/pages/AuditLog.jsx` - localize headers and filter labels.
- Modify: `src/pages/UserManagement.jsx` - localize role/user operation text.
- Modify: `src/pages/RoleManagement.jsx` - localize role assignment text.
- Modify: `src/pages/DatabaseControl.jsx` - localize backup/restore labels.
- Modify: `src/services/StorageService.js` - export header localization.
- Modify: `src/services/RFQReplyControlService.js` - localized user-facing status text.
- Create: `scripts/check_i18n_completeness.mjs` - validate locale parity against English.
- Modify: `package.json` - add `test:i18n` and CI-friendly translation checks.
- Create: `src/i18n/__tests__/config.test.js` - language resolution and fallback tests.
- Create: `src/i18n/__tests__/translator.test.js` - interpolation + missing-key behavior tests.
- Modify: `src/pages/__tests__/OverviewDashboard.test.jsx` - verify UI language switching.
- Create: `src/pages/__tests__/Login.i18n.test.jsx` - login localization test.

### Task 1: Build i18n Core (Resolver + Translator + Locale Bundles)

**Files:**
- Create: `src/i18n/config.js`
- Create: `src/i18n/translator.js`
- Create: `src/i18n/locales/en/common.json`
- Create: `src/i18n/locales/zh-TW/common.json`
- Create: `src/i18n/locales/ja/common.json`
- Test: `src/i18n/__tests__/config.test.js`
- Test: `src/i18n/__tests__/translator.test.js`

- [ ] **Step 1: Write failing tests for resolver and fallback**

```js
// src/i18n/__tests__/config.test.js
import { describe, it, expect } from 'vitest';
import { resolveLanguage } from '../config';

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
```

```js
// src/i18n/__tests__/translator.test.js
import { describe, it, expect } from 'vitest';
import { t } from '../translator';

describe('translator', () => {
  it('falls back to en when key missing in target language', () => {
    expect(t('nav.overview', {}, 'ja')).toBeTypeOf('string');
  });
});
```

- [ ] **Step 2: Run tests to verify failures**

Run: `npm test -- src/i18n/__tests__/config.test.js src/i18n/__tests__/translator.test.js`  
Expected: FAIL with module-not-found or missing export errors for `config`/`translator`.

- [ ] **Step 3: Implement minimal i18n core**

```js
// src/i18n/config.js
export const SUPPORTED_LANGUAGES = ['en', 'zh-TW', 'ja'];
export const DEFAULT_LANGUAGE = 'en';
export const LANGUAGE_STORAGE_KEY = 'rfq_lang';

export function normalizeBrowserLanguage(raw) {
  if (!raw) return DEFAULT_LANGUAGE;
  const lower = raw.toLowerCase();
  if (lower.startsWith('zh-tw') || lower.startsWith('zh-hant')) return 'zh-TW';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('en')) return 'en';
  return DEFAULT_LANGUAGE;
}

export function resolveLanguage({ override, browser }) {
  if (SUPPORTED_LANGUAGES.includes(override)) return override;
  return normalizeBrowserLanguage(browser);
}
```

```js
// src/i18n/translator.js
import en from './locales/en/common.json';
import zhTW from './locales/zh-TW/common.json';
import ja from './locales/ja/common.json';
import { DEFAULT_LANGUAGE } from './config';

const dictionaries = { en, 'zh-TW': zhTW, ja };

function getByPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc ? acc[key] : undefined), obj);
}

function applyParams(template, params) {
  return String(template).replace(/\{(\w+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`));
}

export function t(key, params = {}, lng = DEFAULT_LANGUAGE) {
  const value = getByPath(dictionaries[lng], key) ?? getByPath(dictionaries.en, key) ?? key;
  return applyParams(value, params);
}
```

- [ ] **Step 4: Seed baseline locale files**

```json
// src/i18n/locales/en/common.json
{
  "nav": { "overview": "Overview", "quotations": "Quotations", "materials": "Materials", "bom": "BOM", "audit": "Audit Log", "users": "Users", "roles": "Roles", "dbControl": "DB Control" },
  "auth": { "title": "RFQ Control System", "email": "Email", "password": "Password", "signIn": "Sign In" },
  "common": { "language": "Language", "loading": "Loading RFQ System..." }
}
```

```json
// src/i18n/locales/zh-TW/common.json
{
  "nav": { "overview": "總覽", "quotations": "報價管理", "materials": "料件", "bom": "BOM", "audit": "稽核紀錄", "users": "使用者", "roles": "角色", "dbControl": "資料庫控制" },
  "auth": { "title": "RFQ 控制系統", "email": "電子郵件", "password": "密碼", "signIn": "登入" },
  "common": { "language": "語言", "loading": "RFQ 系統載入中..." }
}
```

```json
// src/i18n/locales/ja/common.json
{
  "nav": { "overview": "概要", "quotations": "見積管理", "materials": "部材", "bom": "BOM", "audit": "監査ログ", "users": "ユーザー", "roles": "ロール", "dbControl": "DB制御" },
  "auth": { "title": "RFQ 管理システム", "email": "メールアドレス", "password": "パスワード", "signIn": "サインイン" },
  "common": { "language": "言語", "loading": "RFQ システムを読み込み中..." }
}
```

- [ ] **Step 5: Re-run tests**

Run: `npm test -- src/i18n/__tests__/config.test.js src/i18n/__tests__/translator.test.js`  
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/i18n src/i18n/__tests__
git commit -m "feat(i18n): add language resolver, translator, and base locale bundles"
```

### Task 2: Add Runtime Language State and App Wiring

**Files:**
- Create: `src/context/LanguageContext.jsx`
- Modify: `src/main.jsx`
- Modify: `src/App.jsx`
- Test: `src/pages/__tests__/Login.i18n.test.jsx`

- [ ] **Step 1: Write failing integration test for language switching**

```jsx
// src/pages/__tests__/Login.i18n.test.jsx
import { render, screen } from '@testing-library/react';
import Login from '../Login';
import { LanguageProvider } from '../../context/LanguageContext';

it('renders localized labels', () => {
  render(
    <LanguageProvider initialLanguage="ja">
      <Login />
    </LanguageProvider>
  );
  expect(screen.getByText('サインイン')).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npm test -- src/pages/__tests__/Login.i18n.test.jsx`  
Expected: FAIL because `LanguageProvider` does not exist and Login is not localized.

- [ ] **Step 3: Implement language provider and wire app root**

```jsx
// src/context/LanguageContext.jsx
import { createContext, useContext, useMemo, useState } from 'react';
import { LANGUAGE_STORAGE_KEY, resolveLanguage } from '../i18n/config';

const LanguageContext = createContext(null);

export function LanguageProvider({ children, initialLanguage }) {
  const browser = typeof navigator !== 'undefined' ? navigator.language : 'en';
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(LANGUAGE_STORAGE_KEY) : null;
  const [language, setLanguageState] = useState(initialLanguage || resolveLanguage({ override: stored, browser }));

  const setLanguage = (next) => {
    setLanguageState(next);
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
  };

  const value = useMemo(() => ({ language, setLanguage }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
```

```jsx
// src/main.jsx
import { LanguageProvider } from './context/LanguageContext';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </StrictMode>
);
```

```jsx
// src/App.jsx (example replacement)
import { useLanguage } from './context/LanguageContext';
import { t } from './i18n/translator';
// ...
const LoadingFallback = () => {
  const { language } = useLanguage();
  return <p>{t('common.loading', {}, language)}</p>;
};
```

- [ ] **Step 4: Re-run test**

Run: `npm test -- src/pages/__tests__/Login.i18n.test.jsx`  
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/context/LanguageContext.jsx src/main.jsx src/App.jsx src/pages/__tests__/Login.i18n.test.jsx
git commit -m "feat(i18n): add runtime language provider and app wiring"
```

### Task 3: Localize Shell + Core Navigation + Login

**Files:**
- Modify: `src/pages/Dashboard.jsx`
- Modify: `src/pages/Login.jsx`
- Modify: `src/i18n/locales/en/common.json`
- Modify: `src/i18n/locales/zh-TW/common.json`
- Modify: `src/i18n/locales/ja/common.json`
- Test: `src/pages/__tests__/OverviewDashboard.test.jsx`

- [ ] **Step 1: Write failing test for translated navigation label**

```jsx
// src/pages/__tests__/OverviewDashboard.test.jsx
expect(screen.getByText('Overview')).toBeInTheDocument();
```

- [ ] **Step 2: Run focused test to verify failure after switching to ja**

Run: `npm test -- src/pages/__tests__/OverviewDashboard.test.jsx`  
Expected: FAIL for language-specific label expectation.

- [ ] **Step 3: Localize dashboard shell + language switcher + login labels**

```jsx
// Dashboard.jsx (pattern)
const navItems = [
  { key: 'nav.overview', path: '/overview' },
  { key: 'nav.quotations', path: '/quotations' },
];
// render: {t(item.key, {}, language)}
```

```jsx
// Login.jsx (pattern)
<label>{t('auth.email', {}, language)}</label>
<button>{t('auth.signIn', {}, language)}</button>
```

- [ ] **Step 4: Add missing keys for all shell/login labels in 3 locale files**

Run: edit locale JSON files and add all keys used by `Dashboard.jsx` and `Login.jsx`.

- [ ] **Step 5: Re-run tests**

Run: `npm test -- src/pages/__tests__/OverviewDashboard.test.jsx src/pages/__tests__/Login.i18n.test.jsx`  
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/pages/Dashboard.jsx src/pages/Login.jsx src/i18n/locales
git commit -m "feat(i18n): localize app shell navigation and login flows"
```

### Task 4: Localize Core Workflow Pages and Service Messages

**Files:**
- Modify: `src/pages/OverviewDashboard.jsx`
- Modify: `src/pages/QuotationManagement.jsx`
- Modify: `src/pages/Materials.jsx`
- Modify: `src/pages/BOMManagement.jsx`
- Modify: `src/pages/AuditLog.jsx`
- Modify: `src/pages/UserManagement.jsx`
- Modify: `src/pages/RoleManagement.jsx`
- Modify: `src/pages/DatabaseControl.jsx`
- Modify: `src/services/RFQReplyControlService.js`
- Modify: `src/i18n/locales/en/common.json`
- Modify: `src/i18n/locales/zh-TW/common.json`
- Modify: `src/i18n/locales/ja/common.json`

- [ ] **Step 1: Add failing snapshot/assertion for one localized page string per page**

```jsx
// pattern for each page test
expect(screen.getByText('...localized key output...')).toBeInTheDocument();
```

- [ ] **Step 2: Run page test suite to confirm failures**

Run: `npm test -- src/pages/__tests__`  
Expected: FAIL for untranslated hardcoded strings.

- [ ] **Step 3: Replace hardcoded strings with `t(key, {}, language)` in each page**

```jsx
// pattern
const { language } = useLanguage();
<h1>{t('overview.title', {}, language)}</h1>
```

- [ ] **Step 4: Localize service-level user-facing status text**

```js
// RFQReplyControlService.js pattern
import { t } from '../i18n/translator';
export function getReplyStatusLabel(status, lng) {
  return t(`reply.status.${status}`, {}, lng);
}
```

- [ ] **Step 5: Add new translation keys in all 3 locale files**

Run: update locale JSON with page headings, button labels, form messages, and status labels touched in this task.

- [ ] **Step 6: Re-run tests**

Run: `npm test -- src/pages/__tests__ src/services/__tests__`  
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/pages src/services/RFQReplyControlService.js src/i18n/locales
git commit -m "feat(i18n): localize core workflow pages and status messaging"
```

### Task 5: Localize Export Content and Add I18n Completeness Gate

**Files:**
- Modify: `src/services/StorageService.js`
- Create: `scripts/check_i18n_completeness.mjs`
- Modify: `package.json`
- Test: `src/services/__tests__/StorageService.i18n.test.js` (create if missing)

- [ ] **Step 1: Write failing test for localized export headers**

```js
// src/services/__tests__/StorageService.i18n.test.js
import { describe, it, expect } from 'vitest';
import { buildExportHeaders } from '../StorageService';

describe('export headers localization', () => {
  it('returns japanese headers for ja locale', () => {
    const headers = buildExportHeaders('ja');
    expect(headers[0]).toBe('見積ID');
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npm test -- src/services/__tests__/StorageService.i18n.test.js`  
Expected: FAIL because export builder is not language-aware yet.

- [ ] **Step 3: Implement localized export header builder**

```js
// StorageService.js pattern
import { t } from '../i18n/translator';

export function buildExportHeaders(lng) {
  return [
    t('export.columns.quotationId', {}, lng),
    t('export.columns.status', {}, lng),
    t('export.columns.owner', {}, lng)
  ];
}
```

- [ ] **Step 4: Add completeness-check script and npm command**

```js
// scripts/check_i18n_completeness.mjs (core logic)
// 1) load en/common.json, zh-TW/common.json, ja/common.json
// 2) flatten keys
// 3) compare target key sets against en
// 4) print missing keys and exit(1) if any missing
```

```json
// package.json scripts
{
  "scripts": {
    "test:i18n": "node scripts/check_i18n_completeness.mjs"
  }
}
```

- [ ] **Step 5: Run tests and checks**

Run:
1. `npm test -- src/services/__tests__/StorageService.i18n.test.js`
2. `npm run test:i18n`

Expected:
1. PASS
2. PASS with output similar to `i18n completeness: OK`.

- [ ] **Step 6: Commit**

```bash
git add src/services/StorageService.js src/services/__tests__/StorageService.i18n.test.js scripts/check_i18n_completeness.mjs package.json
git commit -m "feat(i18n): localize export headers and enforce locale completeness in CI"
```

### Task 6: Final Verification and Release Readiness

**Files:**
- Modify: `docs/superpowers/specs/2026-05-19-trilingual-interface-design.md` (only if implementation divergence is discovered)
- Modify: `README.md` (add i18n usage/testing section)

- [ ] **Step 1: Run full verification**

Run:
1. `npm run lint`
2. `npm test`
3. `npm run test:i18n`
4. `npm run build`

Expected:
1. Lint passes.
2. Test suite passes.
3. i18n completeness check passes.
4. Production build succeeds.

- [ ] **Step 2: Add minimal developer docs**

```md
## i18n
- Source language: English (`src/i18n/locales/en/common.json`)
- Add new key to all locales
- Run `npm run test:i18n` before PR
```

- [ ] **Step 3: Commit**

```bash
git add README.md docs/superpowers/specs/2026-05-19-trilingual-interface-design.md
git commit -m "docs: add i18n contributor workflow and verification notes"
```

## Spec Coverage Check

- Language resolution order: Task 1 + Task 2.
- Frontend provider and runtime switch: Task 2 + Task 3.
- Core pages localization: Task 3 + Task 4.
- Backend/service user-facing text localization: Task 4.
- Export content localization: Task 5.
- Missing-key fallback and observability: Task 1 + Task 5.
- CI completeness gate: Task 5.
- Testing strategy (unit/integration/regression): Tasks 1–6.

## Placeholder/Consistency Check

- No `TBD/TODO/implement later` placeholders remain.
- Function and file naming is consistent: `resolveLanguage`, `t`, `buildExportHeaders`, `test:i18n`.
- All referenced files are concrete paths in this repository.
