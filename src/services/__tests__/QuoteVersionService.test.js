import { describe, it, expect } from 'vitest';
import { QuoteVersionService } from '../QuoteVersionService';

describe('QuoteVersionService', () => {
  it('normalizes and clones next version', () => {
    expect(QuoteVersionService.normalizeVersion('1')).toBe('V1');
    const cloned = QuoteVersionService.cloneAsNextVersion({ id: 'RFQ-1', version: 'V2', status: 'approved' });
    expect(cloned.version).toBe('V3');
    expect(cloned.status).toBe('draft');
  });

  it('compares version differences by part number', () => {
    const diff = QuoteVersionService.compareVersions(
      { version: 'V1', items: [{ partNo: 'A', qty: 1, unitPrice: 10 }, { partNo: 'B', qty: 2, unitPrice: 5 }] },
      { version: 'V2', items: [{ partNo: 'A', qty: 1, unitPrice: 12 }, { partNo: 'C', qty: 1, unitPrice: 8 }] }
    );
    expect(diff.baseVersion).toBe('V1');
    expect(diff.nextVersion).toBe('V2');
    expect(diff.changedCount).toBe(3);
    expect(diff.changes.some((c) => c.type === 'added' && c.partNo === 'C')).toBe(true);
    expect(diff.changes.some((c) => c.type === 'removed' && c.partNo === 'B')).toBe(true);
    expect(diff.changes.some((c) => c.type === 'changed' && c.partNo === 'A')).toBe(true);
  });
});
