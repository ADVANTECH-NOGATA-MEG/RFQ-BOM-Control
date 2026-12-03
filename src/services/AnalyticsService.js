const normalizeStatus = (status) => {
  const s = String(status || 'draft').toLowerCase();
  if (s === 'submitted' || s === 'pending') return 'submitted_l1';
  return s;
};

const toNum = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const AnalyticsService = {
  buildMarginHealth(rfqs = []) {
    const margins = rfqs
      .map((r) => toNum(r.marginPct, null))
      .filter((v) => v !== null);
    if (!margins.length) return { avgMarginPct: 0, lowMarginCount: 0 };
    const avgMarginPct = Number((margins.reduce((s, n) => s + n, 0) / margins.length).toFixed(2));
    const lowMarginCount = margins.filter((m) => m < 10).length;
    return { avgMarginPct, lowMarginCount };
  },

  buildApprovalThroughput(rfqs = []) {
    const pending = rfqs.filter((r) => ['submitted_l1', 'submitted_l2', 'submitted_l3'].includes(normalizeStatus(r.status))).length;
    const approved = rfqs.filter((r) => normalizeStatus(r.status) === 'approved').length;
    return { pending, approved };
  },

  buildAgingBuckets(rfqs = [], now = Date.now()) {
    const buckets = { lt7d: 0, d7to14: 0, d14to30: 0, gt30d: 0 };
    rfqs.forEach((r) => {
      const ts = new Date(r.timestamp).getTime();
      if (!Number.isFinite(ts)) return;
      const days = (now - ts) / 86400000;
      if (days < 7) buckets.lt7d += 1;
      else if (days < 14) buckets.d7to14 += 1;
      else if (days < 30) buckets.d14to30 += 1;
      else buckets.gt30d += 1;
    });
    return buckets;
  },

  buildExpandedIndicators(rfqs = []) {
    return {
      marginHealth: this.buildMarginHealth(rfqs),
      approvalThroughput: this.buildApprovalThroughput(rfqs),
      quoteAging: this.buildAgingBuckets(rfqs),
      dataQualityScore: Math.max(0, 100 - rfqs.filter((r) => !r.id || !r.version).length * 5),
    };
  },
};

export default AnalyticsService;
