import { describe, it, expect, vi } from 'vitest';
import { QuoteGenerationService } from '../QuoteGenerationService';

vi.mock('../api', () => ({
  api: {
    quote: {
      preview: vi.fn().mockResolvedValue({ data: { subtotal: 123, lines: 2 } }),
      validityCheck: vi.fn().mockResolvedValue({ data: { valid: true, reason: null } }),
      approvalLockCheck: vi.fn().mockResolvedValue({ data: { locked: true, canSend: true } }),
    },
  },
}));

describe('QuoteGenerationService', () => {
  it('wraps quote API endpoints', async () => {
    const preview = await QuoteGenerationService.previewQuote({ items: [{ qty: 1, unitPrice: 123 }] });
    expect(preview.subtotal).toBe(123);

    const validity = await QuoteGenerationService.checkValidity({ validUntil: '2099-01-01' });
    expect(validity.valid).toBe(true);

    const lock = await QuoteGenerationService.checkApprovalLock({ status: 'approved' });
    expect(lock.canSend).toBe(true);
  });
});
