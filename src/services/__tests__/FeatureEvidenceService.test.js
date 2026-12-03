import { describe, it, expect } from 'vitest';
import { FeatureEvidenceService } from '../FeatureEvidenceService';

describe('FeatureEvidenceService', () => {
  it('returns evidence rows for all 100 features', () => {
    const rows = FeatureEvidenceService.getEvidenceRows();
    expect(rows).toHaveLength(100);
    rows.forEach((row) => {
      expect(typeof row.evidence.ui).toBe('boolean');
      expect(typeof row.evidence.api).toBe('boolean');
      expect(typeof row.evidence.test).toBe('boolean');
      expect(['implemented', 'partial', 'planned']).toContain(row.status);
    });
  });
});
