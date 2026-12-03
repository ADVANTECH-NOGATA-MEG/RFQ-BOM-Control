import { api } from './api.js';

export const MaterialService = {
  init: async () => {},

  getCount: async () => {
    const res = await api.get('/api/materials?pageSize=1');
    return res?.meta?.total || 0;
  },

  getMaterial: async (partNo) => {
    if (!partNo) return null;
    const res = await api.get(`/api/materials?keyword=${encodeURIComponent(partNo)}&pageSize=50`);
    return (res?.data || []).find((r) => r.partNo === partNo) || null;
  },

  findByMPN: async (mpn) => {
    if (!mpn) return null;
    const kw = String(mpn).toLowerCase();
    const res = await api.get(`/api/materials?keyword=${encodeURIComponent(mpn)}&pageSize=50`);
    return (res?.data || []).find((r) => String(r.mpn || '').toLowerCase() === kw) || null;
  },

  findByATJ: async (atjPartNo) => {
    if (!atjPartNo) return null;
    const kw = String(atjPartNo).toLowerCase();
    const res = await api.get(`/api/materials?keyword=${encodeURIComponent(atjPartNo)}&pageSize=50`);
    return (res?.data || []).find((r) =>
      String(r.partNo || '').toLowerCase() === kw ||
      String(r.atjPartNo || '').toLowerCase() === kw
    ) || null;
  },

  findSmart: async (mpn, atjPartNo) => {
    if (mpn) {
      const r = await MaterialService.findByMPN(mpn);
      if (r) return r;
    }
    if (atjPartNo) {
      const r = await MaterialService.findByATJ(atjPartNo);
      if (r) return r;
    }
    return MaterialService.getMaterial(mpn || atjPartNo);
  },

  search: async (term, page = 1, pageSize = 50, sortBy = 'date-desc') => {
    const params = new URLSearchParams({ page, pageSize });
    if (term?.trim()) params.set('keyword', term.trim());
    const res = await api.get(`/api/materials?${params}`);
    return {
      items: res?.data || [],
      total: res?.meta?.total || 0,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil((res?.meta?.total || 0) / pageSize))
    };
  },

  getPage: async (page = 1, pageSize = 50, sortBy = 'date-desc') =>
    MaterialService.search('', page, pageSize, sortBy),

  searchAutocomplete: async (term, limit = 5) => {
    if (!term || term.length < 2) return [];
    const res = await api.get(`/api/materials?keyword=${encodeURIComponent(term)}&pageSize=${limit}`);
    return res?.data || [];
  },

  getAll: async () => {
    const res = await api.get('/api/materials?pageSize=500');
    return res?.data || [];
  },

  saveMaterial: async (material, _changedBy = 'System') => {
    await api.post('/api/materials', { ...material, updatedAt: new Date().toISOString() });
    return { success: true, storage: 'local' };
  },

  deleteMaterial: async (partNo) => {
    await api.del(`/api/materials/${encodeURIComponent(partNo)}`);
  },

  deleteBatch: async (partNos) => {
    if (!partNos?.length) return 0;
    const res = await api.post('/api/materials/batch-delete', { partNos });
    return res?.meta?.deletedCount || 0;
  },

  clearAll: async () => {
    await api.post('/api/materials/clear', {});
    return true;
  },

  previewMerge: async (items) => {
    const res = await api.post('/api/materials/preview-merge', { items });
    return res?.data || { toAdd: [], toUpdate: [], conflicts: [] };
  },

  importMaterials: async (items, _changedBy = 'System', onProgress = null) => {
    const CHUNK = 500;
    let added = 0;
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      await api.post('/api/materials/import', { items: chunk });
      added += chunk.length;
      if (onProgress) {
        onProgress({ processed: Math.min(i + CHUNK, items.length), total: items.length, added, updated: 0, skipped: 0 });
      }
    }
    return { added, updated: 0, skipped: 0, errors: [], syncWarnings: [] };
  },

  importBOM: async (bomRows, masterRows, changedBy = 'System', onProgress = null) => {
    const masterMap = {};
    (masterRows || []).forEach((row) => {
      const key = row.mpn || row.atjPartNo || row.partNo;
      if (key) masterMap[key.trim().toLowerCase()] = row;
    });
    const enriched = bomRows.map((bom) => {
      const mpnKey = bom.mpn ? bom.mpn.trim().toLowerCase() : '';
      const atjKey = bom.atjPartNo ? bom.atjPartNo.trim().toLowerCase() : '';
      const master = masterMap[mpnKey] || masterMap[atjKey] || {};
      return {
        partNo: bom.atjPartNo || bom.partNo || bom.mpn || '',
        mpn: bom.mpn || master.mpn || '',
        atjPartNo: bom.atjPartNo || master.atjPartNo || '',
        description: bom.description || master.description || '',
        currentPrice: Number(bom.currentPrice || master.currentPrice) || 0,
        currency: bom.currency || master.currency || 'USD',
        unit: bom.unit || master.unit || 'pcs',
        category: bom.category || master.category || 'General',
        vendor: master.vendor || bom.vendor || ''
      };
    }).filter((i) => i.partNo);
    return MaterialService.importMaterials(enriched, changedBy, onProgress);
  },

  parsePastedData: (text) => {
    const lines = text.trim().split('\n');
    if (lines.length < 2) return [];
    const headers = lines[0].split('\t').map((h) => h.trim());
    const normalize = (h) => h.toLowerCase().replace(/[\s\-_\/]/g, '');
    const colMap = {};
    headers.forEach((h, i) => {
      const n = normalize(h);
      if (['mpn', '廠商料號', 'manufacturerpartnumber', 'mfgpn', 'mfrpn', '製品atj品番'].includes(n)) colMap.mpn = i;
      else if (['atjpartno', 'atjpn', 'atj料號', '構成品atj品番', '構成品atj料號', '親品目atj品番'].includes(n)) colMap.atjPartNo = i;
      else if (['品目内容', '品目內容', '品名', 'description', 'desc', '構成品品目内容', '製品品目内容', '親品目内容'].includes(n)) colMap.description = i;
      else if (['partnumber', 'partno', 'pn', '料號'].includes(n)) colMap.partNo = i;
      else if (['unitprice', 'price', '單價', '単価', '价格', '価格', '價格', '価額', '金額', '金额', 'currentprice', 'amount'].includes(n)) colMap.currentPrice = i;
      else if (['currency', '幣別', '通貨', '貨幣', '货币', 'ccy'].includes(n)) colMap.currency = i;
      else if (['unit', '單位'].includes(n)) colMap.unit = i;
      else if (['category', '分類', '類別'].includes(n)) colMap.category = i;
      else if (['vendor', '廠商', 'supplier'].includes(n)) colMap.vendor = i;
    });
    const items = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split('\t');
      if (cols.length < 2) continue;
      const get = (k) => colMap[k] !== undefined ? (cols[colMap[k]] || '').trim() : '';
      items.push({
        mpn: get('mpn'), atjPartNo: get('atjPartNo'), description: get('description'),
        partNo: get('partNo') || get('atjPartNo') || get('mpn'),
        currentPrice: Number(get('currentPrice')) || 0,
        unit: get('unit') || 'pcs', category: get('category') || 'General',
        vendor: get('vendor'), currency: get('currency') || 'JPY'
      });
    }
    return items;
  }
};
