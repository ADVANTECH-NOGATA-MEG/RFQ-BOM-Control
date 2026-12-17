import { api } from './api.js';
import { t } from '../i18n/translator.js';

const normalizeWorkflowStatus = (status) => {
  const s = String(status || 'draft').toLowerCase();
  if (s === 'submitted' || s === 'pending') return 'submitted_l1';
  return s;
};

const isCloseStatus = (status) =>
  ['approved', 'rejected', 'closed'].includes(String(status || '').toLowerCase());

const canTransitionStatus = (fromStatus, toStatus, actor = {}) => {
  const from = normalizeWorkflowStatus(fromStatus);
  const to = normalizeWorkflowStatus(toStatus);
  const perms = actor.permissions || {};
  const isAdmin = String(actor.role || '').toLowerCase() === 'admin';
  if (from === to) return true;
  if (to === 'draft') return isAdmin;
  if (to === 'submitted_l1') return from === 'draft' && (isAdmin || !!perms.canApproveLevel1);
  if (to === 'submitted_l2') return from === 'submitted_l1' && (isAdmin || !!perms.canApproveLevel2);
  if (to === 'submitted_l3') return from === 'submitted_l2' && (isAdmin || !!perms.canApproveLevel3);
  if (to === 'approved') return from === 'submitted_l3' && (isAdmin || !!perms.canFinalizeApproval);
  if (to === 'rejected') {
    if (['approved', 'rejected', 'closed'].includes(from)) return false;
    return isAdmin || !!perms.canRejectRFQ;
  }
  return false;
};

const updateApprovalTrail = (trail = {}, fromStatus, toStatus, actor = {}) => {
  const now = new Date().toISOString();
  const to = normalizeWorkflowStatus(toStatus);
  const name = actor.name || actor.username || actor.email || 'Unknown';
  const next = { ...trail };
  if (to === 'submitted_l1') next.level1 = { approver: name, approvedAt: now };
  else if (to === 'submitted_l2') next.level2 = { approver: name, approvedAt: now };
  else if (to === 'submitted_l3') next.level3 = { approver: name, approvedAt: now };
  else if (to === 'approved') next.final = { approver: name, approvedAt: now, from: normalizeWorkflowStatus(fromStatus) };
  else if (to === 'rejected') next.rejected = { approver: name, rejectedAt: now, from: normalizeWorkflowStatus(fromStatus) };
  next.lastAction = { by: name, at: now, from: normalizeWorkflowStatus(fromStatus), to };
  return next;
};

export const buildExportHeaders = (lng = 'en') => [
  t('export.columns.id', {}, lng),
  t('export.columns.version', {}, lng),
  t('export.columns.bomPartNo', {}, lng),
  t('export.columns.bomDescription', {}, lng),
  t('export.columns.timestamp', {}, lng),
  t('export.columns.currency', {}, lng),
  t('export.columns.total', {}, lng),
  t('export.columns.status', {}, lng),
  t('export.columns.owner', {}, lng)
];

export const StorageService = {
  buildExportHeaders,

  getCount: async () => {
    const res = await api.get('/api/rfqs');
    return (res?.data || []).length;
  },

  getRFQs: async () => {
    const res = await api.get('/api/rfqs');
    return res?.data || [];
  },

  // options.createOnly: fail with status 409 instead of overwriting an RFQ that already exists.
  saveRFQ: async (rfq, { createOnly = false, ...options } = {}) => {
    await api.post(createOnly ? '/api/rfqs?create=1' : '/api/rfqs', rfq, options);
  },

  deleteRFQ: async (id, version) => {
    await api.del(`/api/rfqs/${encodeURIComponent(id)}/${encodeURIComponent(version)}`);
  },

  updateRFQStatus: async (id, version, status, actor = {}) => {
    const rfqs = await StorageService.getRFQs();
    const current = rfqs.find((r) => r.id === id && r.version === version);
    const fromStatus = normalizeWorkflowStatus(current?.status || 'draft');
    const toStatus = normalizeWorkflowStatus(status);

    if (!canTransitionStatus(fromStatus, toStatus, actor)) {
      throw new Error(`Permission denied for status transition ${fromStatus} -> ${toStatus}`);
    }

    const trail = updateApprovalTrail(current?.approvalTrail || {}, fromStatus, toStatus, actor);
    const closeTime = isCloseStatus(toStatus) ? new Date().toISOString() : (current?.closeTime || null);

    await api.post('/api/rfqs', {
      ...current,
      status: toStatus,
      approvalTrail: trail,
      closeTime
    });
  },

  batchUpdateStatus: async (selections, status, actor = {}) => {
    for (const { id, version } of selections) {
      await StorageService.updateRFQStatus(id, version, status, actor);
    }
  },

  batchDelete: async (selections) => {
    await api.post('/api/rfqs/batch-delete', { selections });
  },

  getStatusCounts: async () => {
    const rfqs = await StorageService.getRFQs();
    const normalized = rfqs.map((r) => normalizeWorkflowStatus(r.status));
    return {
      total: rfqs.length,
      draft: normalized.filter((s) => s === 'draft').length,
      submitted_l1: normalized.filter((s) => s === 'submitted_l1').length,
      submitted_l2: normalized.filter((s) => s === 'submitted_l2').length,
      submitted_l3: normalized.filter((s) => s === 'submitted_l3').length,
      submitted: normalized.filter((s) => ['submitted_l1', 'submitted_l2', 'submitted_l3'].includes(s)).length,
      approved: normalized.filter((s) => s === 'approved').length,
      rejected: normalized.filter((s) => s === 'rejected').length
    };
  },

  getNextId: async () => {
    const rfqs = await StorageService.getRFQs();
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const prefix = `RFQ-${todayStr}`;
    if (!rfqs.length) return `${prefix}-001`;
    const todayRfqs = rfqs.filter((r) => r.id.startsWith(prefix));
    if (!todayRfqs.length) return `${prefix}-001`;
    const maxNum = Math.max(...todayRfqs.map((r) => parseInt(r.id.split('-').pop()) || 0));
    return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
  },

  getAverageLeadTimeDays: async () => {
    const rfqs = await StorageService.getRFQs();
    const parse = (s) => { if (!s) return null; const t = new Date(s).getTime(); return isNaN(t) ? null : t; };
    const times = rfqs
      .filter((r) => isCloseStatus(r.status))
      .map((r) => {
        const open = parse(r.timestamp);
        const close = parse(r.closeTime);
        if (!open || !close || close < open) return null;
        return (close - open) / 86400000;
      })
      .filter((v) => v !== null);
    if (!times.length) return null;
    return Number((times.reduce((s, v) => s + v, 0) / times.length).toFixed(1));
  }
};
