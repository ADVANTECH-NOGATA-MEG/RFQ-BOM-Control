import { beforeEach, describe, expect, it, vi } from 'vitest';

const getMock = vi.fn();
const postMock = vi.fn();
const delMock = vi.fn();

vi.mock('../api.js', () => ({
  api: {
    get: (...args) => getMock(...args),
    post: (...args) => postMock(...args),
    del: (...args) => delMock(...args),
  },
}));

import { BOMService } from '../BOMService.js';

describe('BOMService fallback', () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    delMock.mockReset();
  });

  it('falls back to legacy /boms when /api/boms fails', async () => {
    getMock
      .mockRejectedValueOnce(new Error('API down'))
      .mockResolvedValueOnce({ data: [{ id: 'BOM-1', top_part_no: 'P-1', name: 'A', items: [] }] });

    const rows = await BOMService.getAll();

    expect(getMock).toHaveBeenNthCalledWith(1, '/api/boms');
    expect(getMock).toHaveBeenNthCalledWith(2, '/boms');
    expect(rows).toHaveLength(1);
    expect(rows[0].topPartNo).toBe('P-1');
  });

  it('falls back on save path as well', async () => {
    postMock
      .mockRejectedValueOnce(new Error('API down'))
      .mockResolvedValueOnce({ data: { id: 'BOM-2', top_part_no: 'P-2', items: [] } });

    const saved = await BOMService.save({ id: 'BOM-2', topPartNo: 'P-2', items: [] });

    expect(postMock).toHaveBeenNthCalledWith(1, '/api/boms', expect.any(Object));
    expect(postMock).toHaveBeenNthCalledWith(2, '/boms', expect.any(Object));
    expect(saved.id).toBe('BOM-2');
  });
});
