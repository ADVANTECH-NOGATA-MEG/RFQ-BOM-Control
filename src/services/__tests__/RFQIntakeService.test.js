import { describe, it, expect, vi } from 'vitest';
import { RFQIntakeService } from '../RFQIntakeService';
import { StorageService } from '../StorageService';

vi.mock('../StorageService', () => ({
  StorageService: {
    getNextId: vi.fn(),
    getRFQs: vi.fn(),
  },
}));

describe('RFQIntakeService', () => {
  it('validates required fields', () => {
    const invalid = RFQIntakeService.validateRequiredFields({ customer: 'ATJ', quantity: 5 });
    expect(invalid.valid).toBe(false);
    expect(invalid.missing).toContain('partNo');
    expect(invalid.missing).toContain('dueDate');

    const valid = RFQIntakeService.validateRequiredFields({
      customer: 'ATJ',
      partNo: 'PN-001',
      quantity: 5,
      dueDate: '2026-06-01',
      currency: 'USD',
    });
    expect(valid.valid).toBe(true);
  });

  it('computes SLA deadline and priority', () => {
    const deadline = RFQIntakeService.computeSlaDeadline('2026-05-30T00:00:00.000Z', 24);
    expect(deadline).toBe('2026-05-31T00:00:00.000Z');
    expect(RFQIntakeService.getPriorityTag({ quantity: 12000 })).toBe('high');
    expect(RFQIntakeService.getPriorityTag({ quantity: 1200 })).toBe('medium');
    expect(RFQIntakeService.getPriorityTag({ quantity: 12 })).toBe('normal');
  });

  it('detects duplicate RFQ by customer/part/date window', async () => {
    StorageService.getRFQs.mockResolvedValue([
      { id: 'RFQ-1', customer: 'ACME', bomPartNo: 'P-100', dueDate: '2026-06-10' },
      { id: 'RFQ-2', customer: 'BETA', bomPartNo: 'P-200', dueDate: '2026-06-30' },
    ]);

    const duplicate = await RFQIntakeService.detectDuplicate({
      customer: 'acme',
      partNo: 'p-100',
      dueDate: '2026-06-12',
    });
    expect(duplicate.isDuplicate).toBe(true);
    expect(duplicate.matches).toHaveLength(1);

    const notDup = await RFQIntakeService.detectDuplicate({
      customer: 'acme',
      partNo: 'p-100',
      dueDate: '2026-08-12',
    });
    expect(notDup.isDuplicate).toBe(false);
  });

  it('generates next RFQ id via storage service', async () => {
    StorageService.getNextId.mockResolvedValue('RFQ-20260530-001');
    const id = await RFQIntakeService.generateNextRfqId();
    expect(id).toBe('RFQ-20260530-001');
  });
});
