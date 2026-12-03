import { api } from './api.js';
import { AuditService } from './AuditService.js';
import { BOMService } from './BOMService.js';
import { StorageService } from './StorageService.js';
import { MaterialService } from './MaterialService.js';

export const DatabaseOpsService = {
  async getHealth() {
    const startedAt = Date.now();
    try {
      const res = await api.get('/api/health');
      return {
        healthy: !!res?.data?.ok,
        latencyMs: Date.now() - startedAt,
        lastCheckedAt: new Date().toISOString(),
        lastError: null
      };
    } catch (e) {
      return {
        healthy: false,
        latencyMs: Date.now() - startedAt,
        lastCheckedAt: new Date().toISOString(),
        lastError: e.message
      };
    }
  },

  async getTableStats() {
    const [rfqCount, matCount, bomCount, auditCount] = await Promise.allSettled([
      StorageService.getCount(),
      MaterialService.getCount(),
      BOMService.getCount(),
      AuditService.getCount()
    ]);
    return [
      { table: 'rfqs', count: rfqCount.value || 0, status: rfqCount.status === 'fulfilled' ? 'ok' : 'error' },
      { table: 'materials', count: matCount.value || 0, status: matCount.status === 'fulfilled' ? 'ok' : 'error' },
      { table: 'boms', count: bomCount.value || 0, status: bomCount.status === 'fulfilled' ? 'ok' : 'error' },
      { table: 'audit_logs', count: auditCount.value || 0, status: auditCount.status === 'fulfilled' ? 'ok' : 'error' }
    ];
  },

  async getBackupStatus() {
    const res = await api.get('/api/backup/status');
    return res?.data || null;
  },

  async setBackupEnabled(enabled) {
    const res = await api.post('/api/backup/enabled', { enabled });
    return res?.data || null;
  },

  async listBackups() {
    const res = await api.get('/api/backup/list');
    return res?.data || [];
  },

  async restoreFromBackup(name) {
    const res = await api.post('/api/backup/restore', { name });
    return res?.data || null;
  },

  async createBackupSnapshot(operator = 'System') {
    const res = await api.post('/api/backup/trigger', {});
    const raw = res?.data || {};
    const snapshot = {
      id: `backup-${Date.now()}`,
      ...raw,
      createdAt: raw.at || new Date().toISOString(),
    };
    await AuditService.logBackupSnapshotCreated(operator, snapshot.id);
    return snapshot;
  }
};
