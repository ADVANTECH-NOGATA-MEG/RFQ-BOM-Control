import { describe, expect, test } from 'vitest';
import { getAuditActionLabel } from '../auditActionLabel';

describe('getAuditActionLabel', () => {
  test('translates actions reported by testers in all languages', () => {
    for (const lang of ['en', 'ja', 'zh-TW']) {
      for (const action of ['SAVE_BOM', 'INLINE_EDIT', 'BACKUP_CREATE', 'BATCH_DELETE_RFQ', 'UPDATE_ROLES']) {
        expect(getAuditActionLabel(action, lang)).not.toContain('audit.');
      }
    }
    expect(getAuditActionLabel('SAVE_BOM', 'en')).toBe('Save BOM');
    expect(getAuditActionLabel('SAVE_BOM', 'zh-TW')).toBe('儲存 BOM');
  });
  test('unknown action shows a safe default with the code', () => {
    expect(getAuditActionLabel('SOMETHING_NEW', 'en')).toBe('Other (SOMETHING_NEW)');
    expect(getAuditActionLabel('', 'ja')).not.toContain('audit.');
  });
});
