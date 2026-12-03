import { api } from './api.js';
import { getNextBomIds } from '../utils/bomIds.js';

const mapBom = (r = {}) => ({
  id: r.id,
  name: r.name,
  topPartNo: r.top_part_no || r.topPartNo || '',
  description: r.description || '',
  version: r.version,
  status: r.status || 'Prototype',
  items: Array.isArray(r.items) ? r.items : [],
  changeLog: r.change_log || r.changeLog || [],
  savedBy: r.saved_by || r.savedBy
});

const toBomRecord = (bom) => ({
  id: bom.id,
  name: bom.name,
  top_part_no: bom.topPartNo,
  description: bom.description,
  version: bom.version,
  status: bom.status || 'Prototype',
  items: bom.items,
  change_log: bom.changeLog || [],
  saved_by: bom.savedBy
});

const tryGet = async (paths = []) => {
  let lastError;
  for (const p of paths) {
    try {
      return await api.get(p);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('BOM request failed');
};

const tryPost = async (paths = [], payload) => {
  let lastError;
  for (const p of paths) {
    try {
      return await api.post(p, payload);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('BOM request failed');
};

const tryDelete = async (paths = []) => {
  let lastError;
  for (const p of paths) {
    try {
      return await api.del(p);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('BOM request failed');
};

export const BOMService = {
  async getCount() {
    const res = await tryGet(['/api/boms/count', '/boms/count']);
    return Number(res?.count || 0);
  },

  async getAll() {
    const res = await tryGet(['/api/boms', '/boms']);
    return (res?.data || []).map(mapBom);
  },

  async getById(id) {
    const encoded = encodeURIComponent(id);
    const res = await tryGet([`/api/boms/${encoded}`, `/boms/${encoded}`]);
    return res?.data ? mapBom(res.data) : null;
  },

  async save(bom) {
    const res = await tryPost(['/api/boms', '/boms'], toBomRecord(bom));
    return mapBom(res?.data || bom);
  },

  async delete(id) {
    const encoded = encodeURIComponent(id);
    await tryDelete([`/api/boms/${encoded}`, `/boms/${encoded}`]);
  },

  async batchDelete(ids) {
    if (!ids?.length) return;
    await tryPost(['/api/boms/batch-delete', '/boms/batch-delete'], { ids });
  },

  async importMany(boms) {
    const res = await tryPost(['/api/boms/import', '/boms/import'], { boms: boms.map(toBomRecord) });
    return (res?.data || []).map(mapBom);
  },

  async nextId() {
    const all = await this.getAll();
    return getNextBomIds(all.map((b) => b.id), 1)[0];
  },

  async nextIds(count) {
    const all = await this.getAll();
    return getNextBomIds(all.map((b) => b.id), count);
  },

  async search(keyword) {
    if (!keyword) return this.getAll();
    const q = encodeURIComponent(keyword);
    const res = await tryGet([`/api/boms?keyword=${q}`, `/boms?keyword=${q}`]);
    return (res?.data || []).map(mapBom);
  },

  getSourceMode() {
    return { mode: 'api', usingApi: true };
  }
};
