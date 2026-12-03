import { describe, it, expect, vi } from 'vitest';
import { ComplianceReportingService } from '../ComplianceReportingService';

vi.mock('../api', () => ({
  api: {
    compliance: {
      summary: vi.fn().mockResolvedValue({ data: { highRiskAlerts: 2, internalControlScore: 90 } }),
      internalControlReport: vi.fn().mockResolvedValue({ data: { reportId: 'ctrl_1' } }),
    },
  },
}));

describe('ComplianceReportingService', () => {
  it('loads compliance summary and control report', async () => {
    const summary = await ComplianceReportingService.getSummary();
    const report = await ComplianceReportingService.getInternalControlReport();
    expect(summary.highRiskAlerts).toBe(2);
    expect(report.reportId).toBe('ctrl_1');
  });
});
