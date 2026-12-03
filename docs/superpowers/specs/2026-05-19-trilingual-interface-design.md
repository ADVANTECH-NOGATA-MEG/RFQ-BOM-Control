# RFQ Control System Trilingual Interface Design (EN / ZH-TW / JA)

Date: 2026-05-19  
Scope: Frontend, backend text output, and export content localization

## 1. Objectives

- Deliver three interface languages: English, Traditional Chinese, and Japanese.
- Use English as the source-of-truth language.
- Default language selection should follow browser language, with user override support.
- Cover frontend UI text, backend-facing user messages, and export content in the same i18n strategy.
- Translation workflow for phase 1: machine-translate all target languages, then human review before release.

## 2. User Decisions Captured

- Coverage: Full stack + export content localization.
- Language switch behavior: Auto-detect browser language, user can override.
- Source language: English.
- Japanese tone: concise labels/buttons + formal explanatory text.
- Translation process: machine translation first, human review before production.

## 3. Architecture

## 3.1 Language Resolution

Resolution order at app startup:
1. `user_override` (e.g., `localStorage.rfq_lang`)
2. Browser language (`navigator.language`) mapped to supported set
3. Fallback to `en`

Supported language codes:
- `en`
- `zh-TW`
- `ja`

## 3.2 Translation Resources

- Use structured translation keys, e.g.:
  - `nav.overview`
  - `quote.status.pending`
  - `errors.auth.invalid_credentials`
- Frontend locale files:
  - `src/locales/en/*.json`
  - `src/locales/zh-TW/*.json`
  - `src/locales/ja/*.json`
- Backend and export modules must resolve text from the same key set.
- Prevent key drift with either:
  - shared key constants module (recommended), or
  - shared locales package used by frontend and backend.

## 3.3 Frontend Integration

- Initialize i18n provider near app root.
- Replace hardcoded UI strings with `t(key, params)`.
- Add language selector in the shell/header for manual override.
- Persist selected language in local storage.

## 3.4 Backend and Export Integration

- Backend user-facing messages (notifications/status text) must use localization keys.
- Export content (column headers, status labels, summary text) must be language-aware.
- Language source for export:
  - default: current user UI language
  - optional: explicit `lng` parameter in export request

## 4. Data Flow

1. App loads and reads `localStorage.rfq_lang`.
2. If not present, app reads browser language and maps to `en/zh-TW/ja`.
3. i18n initializes and renders UI text.
4. User changes language in UI selector.
5. App updates active language, persists override, and applies immediately.
6. Requests for localized backend/export content include `lng`.
7. Backend resolves text by key and returns localized output.

## 5. Error Handling and Fallbacks

- Unsupported language code -> fallback to `en`.
- Missing target-language key -> fallback to `en` for that key.
- Missing interpolation variable -> fallback to English template and log structured error.
- Export localization load failure -> continue export in English and log fallback event.

Required logging metadata for localization failures:
- `module`
- `key`
- `lng`
- `error_type` (missing_key, missing_param, load_failure)
- timestamp

## 6. Observability

- Frontend dev mode warning for missing translation keys.
- Backend centralized logging for localization misses.
- Add automated completeness check in CI to block release when keys are missing for required scope.

## 7. Testing Strategy

## 7.1 Unit Tests

1. Language resolution precedence (`override > browser > en`).
2. Key fallback (`ja/zh-TW` missing -> `en`).
3. Interpolation correctness across all languages.

## 7.2 Integration Tests

1. UI text updates across core pages after language switch.
2. Form validation and error messages localize correctly.
3. Exported headers/status labels match selected language.
4. Backend localized responses respect `lng`.

## 7.3 Regression and Quality Gates

1. CI translation completeness check.
2. Hardcoded-string scan for prioritized UI surfaces.
3. Manual review checklist for Japanese tone rules:
   - concise interactive labels
   - formal explanatory text

## 8. Phase 1 Delivery Scope

1. Build i18n foundation (provider, resolver, language switcher, persistence).
2. Localize core frontend pages:
   - Login
   - Dashboard shell + Overview
   - Quotation Management
   - Materials
   - BOM Management
   - Audit Log
   - User Management
   - Role Management
   - Database Control
3. Localize backend user-facing messages relevant to these flows.
4. Localize export headers and status text for the same flows.
5. Implement fallback + missing-key logging + CI completeness check.
6. Run machine translation for `zh-TW` and `ja`, then complete human review pass before release.

## 9. Out of Scope (Phase 1)

- Additional languages beyond `en/zh-TW/ja`
- Full TMS platform integration (e.g., Lokalise/Phrase)
- Rewriting non-user-facing internal logs except localization error logs

## 10. Risks and Mitigations

- Risk: key drift between frontend and backend  
  Mitigation: shared key module and CI validation.

- Risk: partial localization at runtime  
  Mitigation: strict fallback + missing-key alerts + release gating.

- Risk: Japanese tone inconsistency  
  Mitigation: explicit style checklist in human review QA.
