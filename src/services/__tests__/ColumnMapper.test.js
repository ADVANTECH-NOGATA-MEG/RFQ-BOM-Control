import { describe, expect, it } from 'vitest';
import { analyzeHeaders } from '../ColumnMapper';

describe('ColumnMapper analyzeHeaders', () => {
  it('keeps backward compatibility when content-aware scoring is not enabled', () => {
    const headers = ['Component', 'Amount'];
    const result = analyzeHeaders(headers, 'bom');

    expect(result.mapping.qty).toBe(1);
    expect(result.mapping.partNo).toBeUndefined();
  });

  it('uses optional content-aware scoring to map ambiguous headers', () => {
    const headers = ['Component', 'Amount'];
    const rows = [
      { Component: 'ATJ-001', Amount: 3 },
      { Component: 'ATJ-002', Amount: 2 },
    ];

    const result = analyzeHeaders(headers, 'bom', {
      contentAware: true,
      sampleRows: rows,
    });

    expect(result.mapping.partNo).toBe(0);
    expect(result.mapping.qty).toBe(1);
    expect(result.suggestions).toEqual([]);
    expect(result.unmapped).toEqual([]);
  });
});
