import { describe, it, expect } from 'vitest';
import { OpsReliabilityService } from '../OpsReliabilityService';

describe('OpsReliabilityService', () => {
  it('retries failed operation and succeeds', async () => {
    let attempts = 0;
    const result = await OpsReliabilityService.withRetry(async () => {
      attempts += 1;
      if (attempts < 3) throw new Error('temporary');
      return 'ok';
    }, { retries: 3, retryDelayMs: 1 });

    expect(result).toBe('ok');
    expect(attempts).toBe(3);
  });

  it('returns fallback read result on primary failure', async () => {
    const out = await OpsReliabilityService.safeRead(
      async () => { throw new Error('primary down'); },
      async () => [{ id: 1 }]
    );
    expect(out.ok).toBe(true);
    expect(out.source).toBe('fallback');
    expect(out.data).toHaveLength(1);
  });

  it('builds health snapshot and compensation decision', () => {
    const healthy = OpsReliabilityService.createHealthSnapshot({ apiOk: true, queueOk: true, backupOk: true, latencyP95: 120 });
    expect(healthy.status).toBe('healthy');

    const degraded = OpsReliabilityService.createHealthSnapshot({ apiOk: true, queueOk: false, backupOk: true, latencyP95: 620 });
    expect(degraded.status).toBe('degraded');

    expect(OpsReliabilityService.shouldCompensate({ hasPartialWrite: true, compensationAvailable: true })).toBe(true);
    expect(OpsReliabilityService.shouldCompensate({ hasPartialWrite: true, compensationAvailable: false })).toBe(false);
  });
});
