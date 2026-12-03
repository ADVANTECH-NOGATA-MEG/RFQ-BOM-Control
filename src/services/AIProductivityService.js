const toNum = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const safeText = (value) => String(value || '').trim();

export const AIProductivityService = {
  quoteDraftGenerator({ customer = 'Unknown Customer', partNo = 'N/A', quantity = 0, dueDate = '' } = {}) {
    return {
      title: `Draft quote for ${customer}`,
      summary: `RFQ for ${partNo}, qty ${toNum(quantity, 0)}, target due ${safeText(dueDate) || 'TBD'}.`,
      confidence: 0.78,
    };
  },

  legalTermAssistant({ region = 'global', paymentDays = 30 } = {}) {
    return {
      terms: [`Jurisdiction: ${region}`, `Payment: Net ${toNum(paymentDays, 30)} days`, 'Warranty: 12 months limited'],
      risk: 'low',
    };
  },

  anomalyDetector({ marginPct = 0, amount = 0 } = {}) {
    const lowMargin = toNum(marginPct, 0) < 10;
    const highAmount = toNum(amount, 0) >= 100000;
    return {
      flagged: lowMargin && highAmount,
      reasons: lowMargin && highAmount ? ['low_margin_high_amount'] : [],
    };
  },

  semanticSearch(query = '', rfqs = []) {
    const q = safeText(query).toLowerCase();
    return (rfqs || [])
      .filter((r) => `${r.id || ''} ${r.bomPartNo || ''} ${r.createdBy || ''}`.toLowerCase().includes(q))
      .slice(0, 5);
  },

  similarRfqRecommendation(target = {}, rfqs = []) {
    const partNo = safeText(target.partNo || target.bomPartNo).toLowerCase();
    return (rfqs || [])
      .filter((r) => safeText(r.partNo || r.bomPartNo).toLowerCase() === partNo)
      .slice(0, 3);
  },

  nextTaskAutomation({ status = 'draft', isOverdue = false } = {}) {
    if (isOverdue) return { code: 'ESCALATE', task: 'Escalate overdue RFQ' };
    if (String(status).toLowerCase().includes('submitted')) return { code: 'APPROVAL_FOLLOW', task: 'Remind approver queue' };
    return { code: 'COMPLETE_INTAKE', task: 'Validate RFQ intake fields' };
  },

  autoSummary(rfq = {}) {
    return `RFQ ${rfq.id || 'N/A'} for ${rfq.bomPartNo || 'N/A'} is ${rfq.status || 'draft'} with total ${toNum(rfq.total, 0)}.`;
  },

  mobileQuickApproval(actor = {}) {
    const can = !!actor?.permissions?.canApproveLevel1 || !!actor?.permissions?.canFinalizeApproval || String(actor?.role || '').toLowerCase() === 'admin';
    return { enabled: can, channel: can ? 'mobile' : 'restricted' };
  },

  bulkActionShortcut(ids = [], action = 'submit_l1') {
    return { action, count: (ids || []).length, accepted: (ids || []).length > 0 };
  },

  personalizedActionHome({ pending = 0, overdue = 0, drafts = 0 } = {}) {
    return {
      primary: overdue > 0 ? 'Clear overdue queue' : pending > 0 ? 'Process approvals' : 'Prepare draft submissions',
      widgets: { pending, overdue, drafts },
    };
  },
};

export default AIProductivityService;
