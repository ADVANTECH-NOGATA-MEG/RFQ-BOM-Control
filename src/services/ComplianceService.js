const SENSITIVE_FIELDS = new Set(['cost', 'marginPct', 'internalNotes', 'floorPrice']);

const roleOf = (actor = {}) => String(actor.role || '').toLowerCase();

export const ComplianceService = {
  canAccessField(field, actor = {}) {
    if (!field) return true;
    if (!SENSITIVE_FIELDS.has(field)) return true;
    if (roleOf(actor) === 'admin') return true;
    return !!actor.permissions?.canViewPrices;
  },

  enforceFieldLevelAccess(payload = {}, actor = {}) {
    const redacted = { ...payload };
    Object.keys(redacted).forEach((key) => {
      if (!this.canAccessField(key, actor)) {
        delete redacted[key];
      }
    });
    return redacted;
  },

  isImmutableAfterApproval(rfq = {}) {
    const status = String(rfq.status || '').toLowerCase();
    return status === 'approved' || status === 'closed';
  },

  canMutateApprovedRecord(actor = {}) {
    return roleOf(actor) === 'admin';
  },

  validateMutation(rfq = {}, actor = {}, mutation = {}) {
    const immutable = this.isImmutableAfterApproval(rfq);
    if (immutable && !this.canMutateApprovedRecord(actor)) {
      return { allowed: false, reason: 'approved_record_locked' };
    }
    if (!mutation?.reason || String(mutation.reason).trim() === '') {
      return { allowed: false, reason: 'change_reason_required' };
    }
    return { allowed: true, reason: null };
  },

  shouldTriggerAnomalyAlert({ marginPct = 0, amount = 0, floor = 10, highValue = 100000 } = {}) {
    const marginRisk = Number(marginPct) < Number(floor);
    const valueRisk = Number(amount) >= Number(highValue);
    return marginRisk && valueRisk;
  },
};

export default ComplianceService;
