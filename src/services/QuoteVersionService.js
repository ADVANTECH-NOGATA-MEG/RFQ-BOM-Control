const toNum = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const keyByPartNo = (items = []) => {
  const map = new Map();
  items.forEach((item) => {
    const key = String(item.partNo || '').trim();
    if (key) map.set(key, item);
  });
  return map;
};

export const QuoteVersionService = {
  normalizeVersion(version) {
    const raw = String(version || 'V1').toUpperCase();
    return raw.startsWith('V') ? raw : `V${raw}`;
  },

  compareVersions(base = {}, next = {}) {
    const baseItems = keyByPartNo(base.items || []);
    const nextItems = keyByPartNo(next.items || []);
    const keys = new Set([...baseItems.keys(), ...nextItems.keys()]);

    const changes = [];
    keys.forEach((partNo) => {
      const a = baseItems.get(partNo);
      const b = nextItems.get(partNo);
      if (!a && b) {
        changes.push({ partNo, type: 'added', before: null, after: b });
        return;
      }
      if (a && !b) {
        changes.push({ partNo, type: 'removed', before: a, after: null });
        return;
      }
      const beforePrice = toNum(a.unitPrice, 0);
      const afterPrice = toNum(b.unitPrice, 0);
      const beforeQty = toNum(a.qty, 0);
      const afterQty = toNum(b.qty, 0);
      if (beforePrice !== afterPrice || beforeQty !== afterQty) {
        changes.push({
          partNo,
          type: 'changed',
          before: a,
          after: b,
          deltaPrice: Number((afterPrice - beforePrice).toFixed(4)),
          deltaQty: afterQty - beforeQty,
        });
      }
    });

    return {
      baseVersion: this.normalizeVersion(base.version),
      nextVersion: this.normalizeVersion(next.version),
      changes,
      changedCount: changes.length,
    };
  },

  cloneAsNextVersion(rfq = {}) {
    const current = this.normalizeVersion(rfq.version);
    const n = parseInt(current.replace(/^V/, ''), 10);
    const nextVersion = Number.isFinite(n) ? `V${n + 1}` : 'V2';
    return {
      ...rfq,
      version: nextVersion,
      timestamp: new Date().toISOString(),
      approvalTrail: {},
      status: 'draft',
    };
  },
};

export default QuoteVersionService;
