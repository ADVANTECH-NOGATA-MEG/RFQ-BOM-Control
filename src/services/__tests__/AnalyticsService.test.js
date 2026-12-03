import { describe, it, expect } from 'vitest';
import { AnalyticsService } from '../AnalyticsService';

describe('AnalyticsService', () => {
  const rows = [
    { id: '1', version: 'V1', status: 'submitted_l1', marginPct: 12, timestamp: '2026-05-25T00:00:00.000Z' },
    { id: '2', version: 'V1', status: 'approved', marginPct: 8, timestamp: '2026-05-10T00:00:00.000Z' },
    { id: '3', version: 'V2', status: 'submitted_l2', marginPct: 18, timestamp: '2026-04-10T00:00:00.000Z' },
  ];

  it('computes margin health', () => {
    const out = AnalyticsService.buildMarginHealth(rows);
    expect(out.avgMarginPct).toBeGreaterThan(0);
    expect(out.lowMarginCount).toBe(1);
  });

  it('computes approval throughput and aging', () => {
    const tp = AnalyticsService.buildApprovalThroughput(rows);
    expect(tp.pending).toBe(2);
    expect(tp.approved).toBe(1);

    const aging = AnalyticsService.buildAgingBuckets(rows, new Date('2026-05-30T00:00:00.000Z').getTime());
    expect(aging.lt7d + aging.d7to14 + aging.d14to30 + aging.gt30d).toBe(3);
  });

  it('builds expanded indicators', () => {
    const out = AnalyticsService.buildExpandedIndicators(rows);
    expect(out.marginHealth).toBeDefined();
    expect(out.approvalThroughput).toBeDefined();
    expect(out.quoteAging).toBeDefined();
    expect(out.dataQualityScore).toBeGreaterThan(0);
  });
});
