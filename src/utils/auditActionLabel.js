import { t } from '../i18n/translator';

/**
 * Human-readable label for an audit action code (e.g. SAVE_BOM -> "Save BOM").
 * Unknown codes never leak the raw translation key: they render as "Other (CODE)".
 */
export function getAuditActionLabel(action, language) {
    const code = String(action || '').trim();
    if (!code) return t('audit.unknownAction', { action: '-' }, language);
    const key = `audit.actionLabels.${code}`;
    const label = t(key, {}, language);
    return label === key ? t('audit.unknownAction', { action: code }, language) : label;
}
