import { describe, expect, it } from 'vitest';
import { ImportValidationService } from '../ImportValidationService';

describe('ImportValidationService.dryRun', () => {
  it('returns row-level errors when partNo is missing or qty is not greater than 0', () => {
    const rows = [
      { partNo: '', qty: 1 },
      { partNo: 'ATJ-001', qty: 0 },
      { partNo: 'ATJ-002', qty: -5 },
      { partNo: 'ATJ-003', qty: 2 },
    ];

    const result = ImportValidationService.dryRun(rows);

    expect(result.isValid).toBe(false);
    expect(result.errorCount).toBe(3);
    expect(result.validRows).toHaveLength(1);
    expect(result.errors).toEqual([
      {
        rowIndex: 0,
        rowNumber: 1,
        errors: ['partNo is required'],
      },
      {
        rowIndex: 1,
        rowNumber: 2,
        errors: ['qty must be greater than 0'],
      },
      {
        rowIndex: 2,
        rowNumber: 3,
        errors: ['qty must be greater than 0'],
      },
    ]);
  });

  it('passes when all rows are valid', () => {
    const rows = [
      { partNo: 'ATJ-001', qty: 1 },
      { partNo: 'ATJ-002', qty: '3' },
    ];

    const result = ImportValidationService.dryRun(rows);

    expect(result.isValid).toBe(true);
    expect(result.errorCount).toBe(0);
    expect(result.errors).toEqual([]);
    expect(result.validRows).toHaveLength(2);
  });
});
