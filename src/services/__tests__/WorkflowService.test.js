import { describe, it, expect } from 'vitest';
import { WorkflowService } from '../WorkflowService';

describe('WorkflowService', () => {
  it('returns allowed transitions based on role permissions', () => {
    const actor = { role: 'pm', permissions: { canApproveLevel2: true } };
    expect(WorkflowService.getAllowedTransitions('submitted_l1', actor)).toContain('submitted_l2');
    expect(WorkflowService.getAllowedTransitions('submitted_l1', actor)).not.toContain('approved');
  });

  it('builds approval trail for transition', () => {
    const trail = WorkflowService.buildApprovalTrail({}, 'submitted_l2', 'submitted_l3', { name: 'Alice' });
    expect(trail.level3.approver).toBe('Alice');
    expect(trail.lastAction.to).toBe('submitted_l3');
  });

  it('adds escalation metadata when stale', () => {
    const rfq = { timestamp: '2026-05-01T00:00:00.000Z', status: 'submitted_l1' };
    const out = WorkflowService.applyEscalationMeta(rfq, new Date('2026-05-03T12:00:00.000Z').getTime(), 24);
    expect(out.escalation.escalated).toBe(true);
    expect(out.escalation.ageHours).toBeGreaterThan(24);
  });
});
