import { describe, it, expect } from 'vitest';
import { ComplianceService } from '../ComplianceService';

describe('ComplianceService', () => {
  it('enforces field-level access for sensitive fields', () => {
    const payload = { id: 'RFQ-1', cost: 100, marginPct: 8, title: 'Quote A' };
    const viewer = { role: 'viewer', permissions: { canViewPrices: false } };
    const out = ComplianceService.enforceFieldLevelAccess(payload, viewer);
    expect(out.id).toBe('RFQ-1');
    expect(out.title).toBe('Quote A');
    expect(out.cost).toBeUndefined();
    expect(out.marginPct).toBeUndefined();
  });

  it('locks approved records unless admin', () => {
    const rfq = { status: 'approved' };
    const userResult = ComplianceService.validateMutation(rfq, { role: 'user' }, { reason: 'update' });
    expect(userResult.allowed).toBe(false);
    expect(userResult.reason).toBe('approved_record_locked');

    const adminResult = ComplianceService.validateMutation(rfq, { role: 'admin' }, { reason: 'update' });
    expect(adminResult.allowed).toBe(true);
  });

  it('requires change reason and detects anomaly alerts', () => {
    const noReason = ComplianceService.validateMutation({ status: 'draft' }, { role: 'user' }, {});
    expect(noReason.allowed).toBe(false);
    expect(noReason.reason).toBe('change_reason_required');

    expect(ComplianceService.shouldTriggerAnomalyAlert({ marginPct: 8, amount: 150000, floor: 10, highValue: 100000 })).toBe(true);
    expect(ComplianceService.shouldTriggerAnomalyAlert({ marginPct: 20, amount: 150000, floor: 10, highValue: 100000 })).toBe(false);
  });
});
