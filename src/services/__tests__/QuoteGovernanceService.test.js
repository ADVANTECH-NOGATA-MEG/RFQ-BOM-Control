import { describe, it, expect, vi } from 'vitest';
import { QuoteGovernanceService } from '../QuoteGovernanceService';

vi.mock('../api', () => ({
  api: {
    quote: {
      secureExportWatermark: vi.fn().mockResolvedValue({ data: { enabled: true, watermark: 'CONFIDENTIAL-RFQ-1-V1' } }),
      retentionPolicyCheck: vi.fn().mockResolvedValue({ data: { retain: true, ageDays: 120, keepDays: 365 } }),
      customerViewRules: vi.fn().mockResolvedValue({ data: { policy: 'standard_view', fields: { showUnitPrice: true } } }),
    },
  },
}));

describe('QuoteGovernanceService', () => {
  it('wraps quote governance endpoints', async () => {
    const wm = await QuoteGovernanceService.secureExportWatermark({ quoteId: 'RFQ-1', version: 'V1' });
    const retention = await QuoteGovernanceService.retentionPolicyCheck({ createdAt: new Date().toISOString(), keepDays: 365 });
    const rules = await QuoteGovernanceService.customerViewRules({ customerTier: 'standard' });
    expect(wm.enabled).toBe(true);
    expect(retention.retain).toBe(true);
    expect(rules.policy).toBe('standard_view');
  });
});
