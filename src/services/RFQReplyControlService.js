import { CurrencyService } from './CurrencyService';
import { t } from '../i18n/translator';

const normalizeStatus = (status) => {
  const s = String(status || 'draft').toLowerCase();
  if (s === 'submitted' || s === 'pending') return 'submitted_l1';
  return s;
};

const isPending = (status) => ['submitted_l1', 'submitted_l2', 'submitted_l3'].includes(normalizeStatus(status));
const isWon = (status) => normalizeStatus(status) === 'approved';
const isLost = (status) => normalizeStatus(status) === 'rejected';
const isClosed = (status) => isWon(status) || isLost(status);

const toDate = (value) => {
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
};

const formatMonthKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const getCloseTs = (rfq) => {
  const finalAt = rfq?.approvalTrail?.final?.approvedAt;
  if (finalAt) return toDate(finalAt);
  const rejectedAt = rfq?.approvalTrail?.rejected?.rejectedAt;
  if (rejectedAt) return toDate(rejectedAt);
  return null;
};

export const RFQReplyControlService = {
  getStatusLabel(status, lng = 'en') {
    return t(`status.${normalizeStatus(status)}`, {}, lng);
  },
  getMetrics(rfqs = [], veTargetJpy = 40000000) {
    const now = Date.now();
    const oneYearAgo = new Date(new Date().getFullYear(), 0, 1).getTime();
    const monthMap = new Map();

    for (let i = 11; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const key = formatMonthKey(d.getTime());
      monthMap.set(key, { month: key, total: 0, won: 0, lost: 0, pending: 0, winRate: 0 });
    }

    let wonYear = 0;
    let lostYear = 0;
    let pendingNow = 0;
    let veAmountJpy = 0;
    let over4Weeks = 0;
    const ltDays = [];
    const proposalLtDays = [];
    const ltBands = {
      lt2w: 0,   // <= 14 days
      w2to3: 0,  // 15-21 days
      w3to4: 0,  // 22-28 days
      gt4w: 0    // > 28 days
    };

    rfqs.forEach((rfq) => {
      const createdTs = toDate(rfq.timestamp);
      if (!createdTs) return;
      const status = normalizeStatus(rfq.status);
      const mk = formatMonthKey(createdTs);
      const row = monthMap.get(mk);
      if (row) {
        row.total += 1;
        if (isWon(status)) row.won += 1;
        else if (isLost(status)) row.lost += 1;
        else if (isPending(status)) row.pending += 1;
      }

      if (createdTs >= oneYearAgo) {
        if (isWon(status)) {
          wonYear += 1;
          const jpy = CurrencyService.convert(Number(rfq.total) || 0, rfq.displayCurrency || 'USD', 'JPY', CurrencyService.getCurrentRate().rate);
          veAmountJpy += jpy;
        } else if (isLost(status)) {
          lostYear += 1;
        }
      }

      if (isPending(status)) {
        pendingNow += 1;
        if (now - createdTs > 28 * 24 * 60 * 60 * 1000) over4Weeks += 1;
      }

      if (isClosed(status)) {
        const closedTs = getCloseTs(rfq);
        if (closedTs && closedTs >= createdTs) {
          const days = (closedTs - createdTs) / (1000 * 60 * 60 * 24);
          ltDays.push(days);
        }
      }

      // Quotation LT: RFQ creation -> final approval (approved only)
      if (isWon(status)) {
        const approvedTs = toDate(rfq?.approvalTrail?.final?.approvedAt);
        if (approvedTs && approvedTs >= createdTs) {
          const days = (approvedTs - createdTs) / (1000 * 60 * 60 * 24);
          proposalLtDays.push(days);
          if (days <= 14) ltBands.lt2w += 1;
          else if (days <= 21) ltBands.w2to3 += 1;
          else if (days <= 28) ltBands.w3to4 += 1;
          else ltBands.gt4w += 1;
        }
      }
    });

    const monthly = Array.from(monthMap.values()).map((m) => {
      const denom = m.won + m.lost;
      return { ...m, winRate: denom > 0 ? Math.round((m.won / denom) * 100) : 0 };
    });

    const totalOutcome = wonYear + lostYear + pendingNow;
    const wonPct = totalOutcome ? Math.round((wonYear / totalOutcome) * 100) : 0;
    const lostPct = totalOutcome ? Math.round((lostYear / totalOutcome) * 100) : 0;
    const pendingPct = totalOutcome ? Math.round((pendingNow / totalOutcome) * 100) : 0;

    const avgLtDays = ltDays.length ? Math.round((ltDays.reduce((a, b) => a + b, 0) / ltDays.length) * 10) / 10 : 0;
    const avgProposalLtDays = proposalLtDays.length ? Math.round((proposalLtDays.reduce((a, b) => a + b, 0) / proposalLtDays.length) * 10) / 10 : 0;
    const veProgressPct = veTargetJpy > 0 ? Math.min(100, Math.round((veAmountJpy / veTargetJpy) * 100)) : 0;

    return {
      monthly,
      outcome: {
        won: wonYear,
        lost: lostYear,
        pending: pendingNow,
        wonPct,
        lostPct,
        pendingPct
      },
      ve: {
        amountJpy: Math.round(veAmountJpy),
        targetJpy: veTargetJpy,
        progressPct: veProgressPct
      },
      lt: {
        avgDays: avgLtDays,
        over4Weeks
      },
      proposalLt: {
        avgDays: avgProposalLtDays,
        samples: proposalLtDays.length,
        bands: ltBands
      }
    };
  }
};
