import { describe, it, expect } from 'vitest';
import { AIProductivityService } from '../AIProductivityService';

describe('AIProductivityService', () => {
  it('provides deterministic AI helpers for RFQ workflows', () => {
    const draft = AIProductivityService.quoteDraftGenerator({ customer: 'ACME', partNo: 'P-1', quantity: 20, dueDate: '2026-06-30' });
    expect(draft.title).toContain('ACME');

    const anomaly = AIProductivityService.anomalyDetector({ marginPct: 8, amount: 200000 });
    expect(anomaly.flagged).toBe(true);

    const summary = AIProductivityService.autoSummary({ id: 'RFQ-1', bomPartNo: 'ASSY-1', status: 'submitted_l1', total: 300 });
    expect(summary).toContain('RFQ RFQ-1');

    const quickApproval = AIProductivityService.mobileQuickApproval({ role: 'admin', permissions: {} });
    expect(quickApproval.enabled).toBe(true);

    const home = AIProductivityService.personalizedActionHome({ pending: 2, overdue: 1, drafts: 5 });
    expect(home.primary).toBe('Clear overdue queue');
  });
});
