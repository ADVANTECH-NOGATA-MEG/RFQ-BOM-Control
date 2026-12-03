import { describe, it, expect } from 'vitest';
import {
  sortBomsForTimeline,
  resolveBaselineAndDefaultTarget,
  calcBomTotalCost,
  buildCostTrendSeries,
  buildWaterfallBuckets,
} from '../BOMCostCompare';

describe('BOMCostCompare', () => {
  const boms = [
    { id: 'BOM-A', version: 'V3', updatedAt: '2026-06-01T00:00:00.000Z', items: [{ qty: 2, unitPrice: 10, currency: 'USD' }] },
    { id: 'BOM-A', version: 'V1', updatedAt: '2026-05-01T00:00:00.000Z', items: [{ qty: 1, unitPrice: 10, currency: 'USD' }] },
    { id: 'BOM-A', version: 'V2', updatedAt: '2026-05-20T00:00:00.000Z', items: [{ qty: 2, unitPrice: 9, currency: 'USD' }] },
  ];

  it('sorts by semantic version asc then updatedAt then id', () => {
    const sorted = sortBomsForTimeline(boms);
    expect(sorted.map((b) => b.version)).toEqual(['V1', 'V2', 'V3']);
  });

  it('resolves baseline as earliest and default target as latest', () => {
    const sorted = sortBomsForTimeline(boms);
    const r = resolveBaselineAndDefaultTarget(sorted);
    expect(r.baselineId).toBe('BOM-A::V1');
    expect(r.defaultTargetId).toBe('BOM-A::V3');
  });

  it('calculates total cost from qty * unitPrice', () => {
    const total = calcBomTotalCost(boms[0], 150, 'USD');
    expect(total.totalCostBaseUSD).toBe(20);
    expect(total.totalCostDisplay).toBe(20);
  });

  it('builds trend series in sorted order', () => {
    const s = buildCostTrendSeries(sortBomsForTimeline(boms), 150, 'USD');
    expect(s).toHaveLength(3);
    expect(s[0].label).toContain('V1');
  });

  it('builds waterfall buckets with net delta', () => {
    const baseline = { id: 'B1', version: 'V1', items: [{ partNo: 'P1', qty: 1, unitPrice: 10, currency: 'USD' }] };
    const target = { id: 'B1', version: 'V2', items: [{ partNo: 'P1', qty: 2, unitPrice: 15, currency: 'USD' }, { partNo: 'P2', qty: 1, unitPrice: 5, currency: 'USD' }] };
    const wf = buildWaterfallBuckets(baseline, target, 150, 'USD');
    expect(wf.netDelta).toBeGreaterThan(0);
    expect(wf.buckets.some((b) => b.key === 'added')).toBe(true);
  });
});
