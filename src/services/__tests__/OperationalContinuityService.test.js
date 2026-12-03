import { describe, it, expect, vi } from 'vitest';
import { OperationalContinuityService } from '../OperationalContinuityService';

vi.mock('../api', () => ({
  api: {
    backup: {
      status: vi.fn().mockResolvedValue({ data: { enabled: true, lastBackupAt: '2026-05-31T00:00:00.000Z' } }),
      trigger: vi.fn().mockResolvedValue({ data: { ok: true, backupFile: 'manual-test.zip' } }),
    },
  },
}));

describe('OperationalContinuityService', () => {
  it('loads and triggers backup via API', async () => {
    const status = await OperationalContinuityService.getBackupStatus();
    const trigger = await OperationalContinuityService.triggerBackup();
    expect(status.enabled).toBe(true);
    expect(trigger.ok).toBe(true);
  });
});
