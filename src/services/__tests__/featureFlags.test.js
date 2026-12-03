import { describe, it, expect } from 'vitest';
import { isFeatureEnabled, getFeatureGroupStatus, listFeatures } from '../featureFlags';

describe('featureFlags', () => {
  it('returns false for unknown feature and true for known enabled feature', () => {
    expect(isFeatureEnabled('unknown.feature')).toBe(false);
    expect(isFeatureEnabled('rfq.intake.wizard')).toBe(true);
  });

  it('returns grouped status summary', () => {
    const summary = getFeatureGroupStatus('rfq.intake');
    expect(summary.total).toBeGreaterThan(0);
    expect(summary.enabled).toBeGreaterThan(0);
    expect(summary.enabled).toBeLessThanOrEqual(summary.total);
  });

  it('contains full 100-feature integration registry', () => {
    const features = listFeatures();
    const keys = Object.keys(features);
    expect(keys).toHaveLength(100);
    expect(keys.every((k) => features[k] === true)).toBe(true);
    expect(keys).toContain('rfq.intake.wizard');
    expect(keys).toContain('pricing.simulationSandbox');
    expect(keys).toContain('dashboard.funnelAnalytics');
    expect(keys).toContain('integration.crmSync');
    expect(keys).toContain('compliance.fieldLevelAcl');
    expect(keys).toContain('ops.uatSandboxChannel');
  });
});
