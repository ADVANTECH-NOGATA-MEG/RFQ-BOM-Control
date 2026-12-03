import { describe, it, expect, beforeEach } from 'vitest';
import {
  recordInteraction,
  getInteractionP95,
  getInteractionSummary,
  getSlaSummary,
  resetLatencyMetrics,
} from '../latencyMetricsService';

describe('latencyMetricsService', () => {
  beforeEach(() => {
    resetLatencyMetrics();
  });

  it('calculates p95 and enforces <=500ms threshold in sample set', () => {
    [120, 180, 220, 260, 300, 340, 380, 410, 450, 490].forEach((ms) => {
      recordInteraction('rfq.save', ms);
    });
    expect(getInteractionP95('rfq.save')).toBeLessThanOrEqual(500);
  });

  it('produces summary for tracked interactions', () => {
    [100, 200, 300].forEach((ms) => recordInteraction('rfq.list.refresh', ms));
    const summary = getInteractionSummary();
    expect(summary['rfq.list.refresh'].count).toBe(3);
    expect(summary['rfq.list.refresh'].p95).toBeGreaterThanOrEqual(200);
  });

  it('builds SLA summary for subfeature interactions', () => {
    [120, 180, 220, 260, 300].forEach((ms) => recordInteraction('subfeature.approval.transition', ms));
    [120, 180, 700].forEach((ms) => recordInteraction('subfeature.approval.escalation', ms));
    const sla = getSlaSummary({ prefix: 'subfeature.', thresholdMs: 500 });
    expect(sla.total).toBe(2);
    expect(sla.compliant).toBe(1);
    expect(sla.violating).toBe(1);
    expect(sla.worstP95).toBeGreaterThan(500);
  });
});
