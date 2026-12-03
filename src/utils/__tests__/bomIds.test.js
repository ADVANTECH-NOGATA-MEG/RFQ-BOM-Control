import { describe, expect, it } from 'vitest';
import { getNextBomIds } from '../bomIds';

describe('getNextBomIds', () => {
  it('allocates sequential BOM ids from the highest sequence of the same day', () => {
    const ids = getNextBomIds(
      [
        'BOM-20260507-001',
        'BOM-20260507-003',
        'BOM-20260506-009',
        'OTHER-20260507-999',
      ],
      3,
      new Date('2026-05-07T09:00:00+09:00')
    );

    expect(ids).toEqual([
      'BOM-20260507-004',
      'BOM-20260507-005',
      'BOM-20260507-006',
    ]);
  });
});
