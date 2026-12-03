import { StorageService } from './StorageService';
import { AnalyticsService } from './AnalyticsService';

const CLOSED_STATUSES = new Set(['approved', 'rejected', 'closed']);
const ACTIVE_STATUSES = ['draft', 'submitted_l1', 'submitted_l2', 'submitted_l3', 'comparison'];
const OVERDUE_MS = 7 * 24 * 60 * 60 * 1000;
const normalizeStatus = (status) => {
  const s = String(status || 'draft').toLowerCase();
  if (s === 'submitted' || s === 'pending') return 'submitted_l1';
  return s;
};

export const DashboardMetricsService = {
  async getOverview() {
    const rfqs = await StorageService.getRFQs();
    const now = Date.now();

    const normalized = rfqs.map((rfq) => ({
      ...rfq,
      status: normalizeStatus(rfq.status),
    }));

    const countByStatus = (status) => normalized.filter((rfq) => rfq.status === status).length;

    const overdue = normalized.filter((rfq) => {
      const createdAt = new Date(rfq.timestamp).getTime();
      if (!Number.isFinite(createdAt)) return false;
      return now - createdAt > OVERDUE_MS && !CLOSED_STATUSES.has(rfq.status);
    }).length;

    const closed = normalized.filter((rfq) => CLOSED_STATUSES.has(rfq.status)).length;
    const total = normalized.length;

    const funnel = {
      draft: countByStatus('draft'),
      submitted: countByStatus('submitted_l1') + countByStatus('submitted_l2') + countByStatus('submitted_l3'),
      submittedL1: countByStatus('submitted_l1'),
      submittedL2: countByStatus('submitted_l2'),
      submittedL3: countByStatus('submitted_l3'),
      comparison: countByStatus('comparison'),
      approved: countByStatus('approved'),
      rejected: countByStatus('rejected'),
      closed,
      active: normalized.filter((rfq) => ACTIVE_STATUSES.includes(rfq.status)).length,
    };

    const expanded = AnalyticsService.buildExpandedIndicators(normalized);

    return {
      kpis: {
        rfqTotal: total,
        overdue,
        weeklyCloseRate: total ? Math.round((closed / total) * 100) : 0,
      },
      funnel,
      expanded,
      alerts: overdue ? [{ type: 'overdue', message: `${overdue} RFQs are overdue` }] : [],
    };
  },
};
