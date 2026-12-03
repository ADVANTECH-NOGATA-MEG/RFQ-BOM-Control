import { describe, it, expect } from 'vitest';
import { FeatureCoverageService } from '../FeatureCoverageService';

describe('FeatureCoverageService', () => {
  it('returns 100-feature coverage summary', () => {
    const out = FeatureCoverageService.getCoverage();
    expect(out.total).toBe(100);
    expect(out.enabled).toBe(100);
    expect(out.implemented).toBeGreaterThan(0);
    expect(out.rows).toHaveLength(100);
    expect(out.completionPct).toBeGreaterThan(0);
    expect(out.rows[0].evidence).toBeDefined();
  });
});
