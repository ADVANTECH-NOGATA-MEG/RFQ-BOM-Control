import { describe, expect, it } from 'vitest';
import { buildExportHeaders } from '../StorageService';

describe('StorageService export headers localization', () => {
    it('builds Japanese headers from translator keys', () => {
        expect(buildExportHeaders('ja')).toEqual([
            'RFQ ID',
            'バージョン',
            'BOM品番',
            'BOM説明',
            '作成日時',
            '通貨',
            '合計金額',
            'ステータス',
            '担当者'
        ]);
    });
});
