import { describe, it, expect, vi } from 'vitest';
import { IntegrationHubService } from '../IntegrationHubService';

vi.mock('../api', () => ({
  api: {
    integration: {
      drySync: vi.fn().mockResolvedValue({ data: {
        crmSync: { ok: true, detail: {} },
        erpSync: { ok: true, detail: {} },
        plmPdmSync: { ok: true, detail: {} },
        quoteToSo: { ok: true, detail: { quoteId: 'RFQ-001' } },
        contractLinkage: { ok: true, detail: {} },
        eSign: { ok: true, detail: {} },
        ssoAd: { ok: true, detail: {} },
        webhookBus: { ok: true, detail: {} },
        biExport: { ok: true, detail: {} },
        mailServerSync: { ok: true, detail: {} },
      } }),
      crmSync: vi.fn().mockResolvedValue({ data: { ok: true } }),
      erpSync: vi.fn().mockResolvedValue({ data: { ok: true } }),
      quoteToSo: vi.fn().mockResolvedValue({ data: { ok: true } }),
      biExport: vi.fn().mockResolvedValue({ data: { ok: true } }),
    },
  },
}));

describe('IntegrationHubService', () => {
  it('runs 10 integration dry-sync steps', async () => {
    const out = await IntegrationHubService.runDrySync({ quoteId: 'RFQ-001', version: 'V2' });
    expect(Object.keys(out)).toHaveLength(10);
    expect(out.crmSync.ok).toBe(true);
    expect(out.erpSync.ok).toBe(true);
    expect(out.quoteToSo.detail.quoteId).toBe('RFQ-001');
    expect(out.webhookBus.ok).toBe(true);
  });
});
