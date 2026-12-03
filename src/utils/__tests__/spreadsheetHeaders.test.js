import { describe, expect, it } from 'vitest';
import { parseSpreadsheetRows } from '../spreadsheetHeaders';
import { analyzeHeaders } from '../../services/ColumnMapper';

describe('parseSpreadsheetRows', () => {
  it('repairs a tab-joined first header so batch BOM headers auto-map cleanly', () => {
    const rawRows = [
      {
        '製品ATJ品番\t製品品目内容\t親品目ATJ品番\t親品目内容\t構成品ATJ品番\t構成品目内容\t組み立て品当たり数量': 'ADV-001',
        __EMPTY: 'Main Product',
        __EMPTY_1: 'ADV-001',
        __EMPTY_2: 'Main Product',
        __EMPTY_3: 'COMP-001',
        __EMPTY_4: 'Component 1',
        __EMPTY_5: 2,
      },
    ];

    const parsedRows = parseSpreadsheetRows(rawRows);
    const headers = Object.keys(parsedRows[0]);
    const analysis = analyzeHeaders(headers, 'bomBatch');

    expect(headers).toEqual([
      '製品ATJ品番',
      '製品品目内容',
      '親品目ATJ品番',
      '親品目内容',
      '構成品ATJ品番',
      '構成品目内容',
      '組み立て品当たり数量',
    ]);
    expect(parsedRows[0]['製品ATJ品番']).toBe('ADV-001');
    expect(parsedRows[0]['構成品ATJ品番']).toBe('COMP-001');
    expect(analysis.suggestions).toEqual([]);
    expect(analysis.unmapped).toEqual([]);
    expect(analysis.mapping.productPN).toBe(0);
    expect(analysis.mapping.componentPN).toBe(4);
    expect(analysis.mapping.qty).toBe(6);
  });
});
