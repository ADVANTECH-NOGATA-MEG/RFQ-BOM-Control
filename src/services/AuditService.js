import { api } from './api.js';

export const AuditService = {
  getCount: async () => {
    const res = await api.get('/api/audit');
    return (res?.data || []).length;
  },

  getLogs: async (filter = {}) => {
    const params = new URLSearchParams();
    if (filter.user) params.set('user', filter.user);
    if (filter.action && filter.action !== 'All') params.set('action', filter.action);
    if (filter.dateFrom) params.set('dateFrom', filter.dateFrom);
    if (filter.dateTo) params.set('dateTo', filter.dateTo);
    const res = await api.get(`/api/audit?${params}`);
    return (res?.data || []).map((log) => ({
      id: log.id,
      timestamp: log.timestamp,
      user: log.user_name,
      action: log.action,
      target: log.target,
      details: log.details
    }));
  },

  logAction: async (userName, action, target, details = '') => {
    await api.post('/api/audit', {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      user_name: userName || 'System',
      action,
      target,
      details
    });
  },

  logBackupSnapshotCreated: async (userName, snapshotId) => {
    await AuditService.logAction(userName, 'BACKUP_CREATE', 'database', snapshotId);
  }
};
