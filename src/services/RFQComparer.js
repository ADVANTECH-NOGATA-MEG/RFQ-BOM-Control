import { CurrencyService } from './CurrencyService';

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const asItems = (rfq) => (Array.isArray(rfq?.items) ? rfq.items : []);

const keyOf = (rfq) => `${rfq?.id || 'UNKNOWN'}::${rfq?.version || 'V1'}`;

const totalInCurrency = (rfq, displayCurrency = 'USD', rate = 150) => {
  const items = asItems(rfq);
  if (items.length === 0) return num(rfq?.total);
  return items.reduce((sum, item) => {
    const sourceCurrency = item?.currency || rfq?.displayCurrency || 'USD';
    const lineTotal = num(item?.qty) * num(item?.unitPrice);
    const converted = CurrencyService.convert(lineTotal, sourceCurrency, displayCurrency, rate);
    return sum + num(converted);
  }, 0);
};

export const RFQComparer = {
  buildCostSeries(rfqs = [], displayCurrency = 'USD', rate = 150) {
    return rfqs.map((rfq, index) => ({
      key: keyOf(rfq),
      id: rfq?.id,
      version: rfq?.version,
      index,
      total: Number(totalInCurrency(rfq, displayCurrency, rate).toFixed(4)),
    }));
  },

  buildDeltaSeries(baseline, targets = [], displayCurrency = 'USD', rate = 150) {
    const baselineTotal = Number(totalInCurrency(baseline, displayCurrency, rate).toFixed(4));
    return targets.map((target) => {
      const targetTotal = Number(totalInCurrency(target, displayCurrency, rate).toFixed(4));
      return {
        key: keyOf(target),
        baselineTotal,
        targetTotal,
        delta: Number((targetTotal - baselineTotal).toFixed(4)),
      };
    });
  },

  compareItems(baseline, target, displayCurrency = 'USD', rate = 150) {
    const baselineMap = new Map(asItems(baseline).map((item) => [String(item?.partNo || '').trim(), item]));
    const targetMap = new Map(asItems(target).map((item) => [String(item?.partNo || '').trim(), item]));
    const keys = [...new Set([...baselineMap.keys(), ...targetMap.keys()])].filter(Boolean);

    return keys.map((partNo) => {
      const b = baselineMap.get(partNo);
      const t = targetMap.get(partNo);

      if (!b) {
        return { partNo, status: 'added', baseline: null, target: t, deltaUnitPrice: num(t?.unitPrice), deltaQty: num(t?.qty) };
      }
      if (!t) {
        return { partNo, status: 'removed', baseline: b, target: null, deltaUnitPrice: -num(b?.unitPrice), deltaQty: -num(b?.qty) };
      }

      const bQty = num(b?.qty);
      const tQty = num(t?.qty);
      const bPrice = num(CurrencyService.convert(num(b?.unitPrice), b?.currency || 'USD', displayCurrency, rate));
      const tPrice = num(CurrencyService.convert(num(t?.unitPrice), t?.currency || 'USD', displayCurrency, rate));
      const deltaUnitPrice = Number((tPrice - bPrice).toFixed(4));
      const deltaQty = tQty - bQty;
      const status = deltaUnitPrice !== 0 || deltaQty !== 0 ? 'modified' : 'unchanged';

      return { partNo, status, baseline: b, target: t, deltaUnitPrice, deltaQty };
    });
  },

  aggregateDiffStats(rows = []) {
    return rows.reduce((acc, row) => {
      if (acc[row.status] !== undefined) acc[row.status] += 1;
      return acc;
    }, { added: 0, removed: 0, modified: 0, unchanged: 0 });
  },
};

export default RFQComparer;
