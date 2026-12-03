const normalizeStatus = (status) => {
  const s = String(status || 'draft').toLowerCase();
  if (s === 'submitted' || s === 'pending') return 'submitted_l1';
  return s;
};

const TRANSITIONS = {
  draft: ['submitted_l1'],
  submitted_l1: ['submitted_l2', 'rejected'],
  submitted_l2: ['submitted_l3', 'rejected'],
  submitted_l3: ['approved', 'rejected'],
  approved: [],
  rejected: [],
};

const canByRole = (target, actor = {}) => {
  const perms = actor.permissions || {};
  const admin = String(actor.role || '').toLowerCase() === 'admin';
  if (admin) return true;
  if (target === 'submitted_l1') return !!perms.canApproveLevel1;
  if (target === 'submitted_l2') return !!perms.canApproveLevel2;
  if (target === 'submitted_l3') return !!perms.canApproveLevel3;
  if (target === 'approved') return !!perms.canFinalizeApproval;
  if (target === 'rejected') return !!perms.canRejectRFQ;
  return false;
};

export const WorkflowService = {
  normalizeStatus,

  getAllowedTransitions(currentStatus, actor = {}) {
    const from = normalizeStatus(currentStatus);
    const candidates = TRANSITIONS[from] || [];
    return candidates.filter((target) => canByRole(target, actor));
  },

  canTransition(currentStatus, targetStatus, actor = {}) {
    const from = normalizeStatus(currentStatus);
    const to = normalizeStatus(targetStatus);
    if (from === to) return true;
    return this.getAllowedTransitions(from, actor).includes(to);
  },

  buildApprovalTrail(trail = {}, fromStatus, toStatus, actor = {}) {
    const from = normalizeStatus(fromStatus);
    const to = normalizeStatus(toStatus);
    const now = new Date().toISOString();
    const by = actor.name || actor.username || actor.email || 'Unknown';
    const next = { ...trail, lastAction: { by, at: now, from, to } };
    if (to === 'submitted_l1') next.level1 = { approver: by, approvedAt: now };
    if (to === 'submitted_l2') next.level2 = { approver: by, approvedAt: now };
    if (to === 'submitted_l3') next.level3 = { approver: by, approvedAt: now };
    if (to === 'approved') next.final = { approver: by, approvedAt: now };
    if (to === 'rejected') next.rejected = { approver: by, rejectedAt: now };
    return next;
  },

  applyEscalationMeta(rfq = {}, now = Date.now(), thresholdHours = 24) {
    const createdAt = new Date(rfq.timestamp).getTime();
    const ageMs = Number.isFinite(createdAt) ? now - createdAt : 0;
    const escalated = ageMs > thresholdHours * 3600000 && !['approved', 'rejected'].includes(normalizeStatus(rfq.status));
    return {
      ...rfq,
      escalation: {
        escalated,
        thresholdHours,
        ageHours: Math.max(0, Math.round(ageMs / 3600000)),
      },
    };
  },
};

export default WorkflowService;
