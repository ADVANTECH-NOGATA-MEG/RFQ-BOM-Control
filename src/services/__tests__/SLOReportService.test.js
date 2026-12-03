import { describe, it, expect, vi, beforeEach } from 'vitest';
import { recordInteraction, resetLatencyMetrics } from '../latencyMetricsService';
import { SLOReportService } from '../SLOReportService';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    ops: {
      healthSnapshot: vi.fn().mockResolvedValue({
        data: { status: 'healthy', latencyP95: 220, metrics: {} },
      }),
    },
  },
}));

describe('SLOReportService', () => {
  beforeEach(() => {
    resetLatencyMetrics();
  });

  it('builds combined UI/API SLO report', async () => {
    [120, 180, 210, 240].forEach((ms) => recordInteraction('rfq.refresh', ms));
    const report = await SLOReportService.getReport();
    expect(report.ui.rows.length).toBeGreaterThan(0);
    expect(report.ui.worstP95).toBeLessThanOrEqual(500);
    expect(report.api.p95).toBe(220);
    expect(report.overallPass).toBe(true);
  });

  it('fails overall when API evidence is missing', async () => {
    vi.mocked(api.ops.healthSnapshot).mockRejectedValueOnce(new Error('offline'));
    [100, 110, 120].forEach((ms) => recordInteraction('rfq.refresh', ms));
    const report = await SLOReportService.getReport();
    expect(report.api.hasEvidence).toBe(false);
    expect(report.api.pass).toBe(false);
    expect(report.overallPass).toBe(false);
  });
});
