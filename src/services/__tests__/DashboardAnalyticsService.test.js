import { describe, it, expect, vi } from 'vitest';
import { DashboardAnalyticsService } from '../DashboardAnalyticsService';

vi.mock('../api', () => ({
  api: {
    analytics: {
      overview: vi.fn().mockResolvedValue({ data: { kpis: { rfqTotal: 1 }, quality: { avgMarginPct: 20, missingKeyFields: 0 }, risk: { overdue: 0, lowMarginCount: 0, pendingApprovals: 0 } } }),
      risk: vi.fn().mockResolvedValue({ data: { overdue: 1 } }),
      quality: vi.fn().mockResolvedValue({ data: { avgMarginPct: 22 } }),
    },
  },
}));

describe('DashboardAnalyticsService', () => {
  it('wraps analytics API endpoints', async () => {
    const overview = await DashboardAnalyticsService.getOverview();
    const risk = await DashboardAnalyticsService.getRisk();
    const quality = await DashboardAnalyticsService.getQuality();
    expect(overview.quality.avgMarginPct).toBe(20);
    expect(risk.overdue).toBe(1);
    expect(quality.avgMarginPct).toBe(22);
  });
});
