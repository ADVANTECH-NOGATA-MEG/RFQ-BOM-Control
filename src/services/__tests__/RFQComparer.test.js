import { describe, it, expect, vi } from 'vitest';
import { RFQComparer } from '../RFQComparer';

vi.mock('../CurrencyService', () => ({
  CurrencyService: {
    convert: vi.fn((value) => Number(value) || 0),
  },
}));

describe('RFQComparer', () => {
  const baseline = {
    id: 'RFQ-1',
    version: 'V1',
    displayCurrency: 'USD',
    items: [
      { partNo: 'A', qty: 1, unitPrice: 10, currency: 'USD' },
      { partNo: 'B', qty: 2, unitPrice: 5, currency: 'USD' },
    ],
  };

  const target = {
    id: 'RFQ-2',
    version: 'V3',
    displayCurrency: 'USD',
    items: [
      { partNo: 'A', qty: 1, unitPrice: 11, currency: 'USD' },
      { partNo: 'C', qty: 4, unitPrice: 1, currency: 'USD' },
    ],
  };

  it('builds cost series in selection order', () => {
    const rows = RFQComparer.buildCostSeries([baseline, target], 'USD', 150);
    expect(rows.map((r) => r.key)).toEqual(['RFQ-1::V1', 'RFQ-2::V3']);
    expect(rows[0].total).toBe(20);
    expect(rows[1].total).toBe(15);
  });

  it('builds baseline-relative deltas', () => {
    const deltas = RFQComparer.buildDeltaSeries(baseline, [target], 'USD', 150);
    expect(deltas[0].baselineTotal).toBe(20);
    expect(deltas[0].targetTotal).toBe(15);
    expect(deltas[0].delta).toBe(-5);
  });

  it('compares items by partNo and aggregates statuses', () => {
    const rows = RFQComparer.compareItems(baseline, target, 'USD', 150);
    const stats = RFQComparer.aggregateDiffStats(rows);
    expect(stats.added).toBe(1);
    expect(stats.removed).toBe(1);
    expect(stats.modified).toBe(1);
    expect(stats.unchanged).toBe(0);
  });
});
