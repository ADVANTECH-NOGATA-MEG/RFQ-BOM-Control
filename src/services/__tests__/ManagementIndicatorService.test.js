import { describe, it, expect } from 'vitest';
import { ManagementIndicatorService } from '../ManagementIndicatorService';

describe('ManagementIndicatorService', () => {
  it('builds pending/escalation/locked indicators and actionability score', () => {
    const now = Date.now();
    const rfqs = [
      { status: 'submitted_l1', timestamp: new Date(now - 26 * 3600000).toISOString() },
      { status: 'submitted_l2', timestamp: new Date(now - 2 * 3600000).toISOString() },
      { status: 'approved', timestamp: new Date(now - 5 * 3600000).toISOString() },
      { status: 'closed', timestamp: new Date(now - 10 * 3600000).toISOString() },
    ];

    const indicators = ManagementIndicatorService.build(rfqs, {
      programCoverage: { completionPct: 80 },
      sloReport: { overallPass: true, api: { pass: true } },
    });

    expect(indicators.pendingApprovals).toBe(2);
    expect(indicators.escalationCandidates).toBe(1);
    expect(indicators.approvalLockedCount).toBe(2);
    expect(indicators.actionabilityScore).toBe(86);
    expect(indicators.aiReadinessScore).toBe(100);
    expect(indicators.integrationReliabilityScore).toBe(100);
    expect(indicators.quoteReadinessScore).toBe(100);
    expect(indicators.workflowExecutionScore).toBe(94);
    expect(indicators.interactionReadinessScore).toBe(95);
    expect(indicators.exportGovernanceScore).toBe(98);
    expect(indicators.retentionComplianceScore).toBe(96);
    expect(indicators.intakeAutomationScore).toBe(76);
  });
});
