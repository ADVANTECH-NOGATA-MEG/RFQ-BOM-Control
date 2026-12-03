import { CurrencyService } from '../services/CurrencyService';

const parseVersion = (version = '') => Number(String(version).replace(/[^\d]/g, '')) || 0;

export const bomTimelineKey = (bom = {}) => `${bom.id || 'BOM'}::${bom.version || 'V1'}`;

const toUsd = (amount, currency = 'USD', currentRate = 150) => (
  CurrencyService.convert(Number(amount) || 0, currency, 'USD', currentRate)
);

const fromUsd = (amount, displayCurrency = 'USD', currentRate = 150) => (
  CurrencyService.convert(Number(amount) || 0, 'USD', displayCurrency, currentRate)
);

export const sortBomsForTimeline = (boms = []) => [...boms].sort((a, b) => {
  const v = parseVersion(a.version) - parseVersion(b.version);
  if (v !== 0) return v;
  const ta = new Date(a.updatedAt || a.updated_at || 0).getTime();
  const tb = new Date(b.updatedAt || b.updated_at || 0).getTime();
  if (ta !== tb) return ta - tb;
  return String(a.id || '').localeCompare(String(b.id || ''));
});

export const resolveBaselineAndDefaultTarget = (sortedBoms = []) => {
  if (!sortedBoms.length) return { baselineId: null, defaultTargetId: null };
  return {
    baselineId: bomTimelineKey(sortedBoms[0]),
    defaultTargetId: bomTimelineKey(sortedBoms[sortedBoms.length - 1]),
  };
};

export const calcBomTotalCost = (bom = {}, currentRate = 150, displayCurrency = 'USD') => {
  const totalCostBaseUSD = (bom.items || []).reduce((sum, item) => {
    const qty = Number(item.qty) || 0;
    const unitPrice = Number(item.unitPrice) || 0;
    return sum + toUsd(qty * unitPrice, item.currency || 'USD', currentRate);
  }, 0);

  return {
    totalCostBaseUSD,
    totalCostDisplay: fromUsd(totalCostBaseUSD, displayCurrency, currentRate),
  };
};

export const buildCostTrendSeries = (sortedBoms = [], currentRate = 150, displayCurrency = 'USD') => (
  sortedBoms.map((bom) => ({
    key: bomTimelineKey(bom),
    label: `${bom.id || 'BOM'} ${bom.version || 'V1'}`,
    ...calcBomTotalCost(bom, currentRate, displayCurrency),
  }))
);

const itemKey = (item = {}) => item.partNo || item.mpn || item.atjPartNo || `${item.description || ''}::${item.level || 1}`;

export const buildWaterfallBuckets = (baseline = {}, target = {}, currentRate = 150, displayCurrency = 'USD') => {
  const baseMap = new Map((baseline.items || []).map((i) => [itemKey(i), i]));
  const targetMap = new Map((target.items || []).map((i) => [itemKey(i), i]));

  let addedUsd = 0;
  let removedUsd = 0;
  let qtyDeltaUsd = 0;
  let priceDeltaUsd = 0;

  for (const [key, next] of targetMap.entries()) {
    const prev = baseMap.get(key);
    if (!prev) {
      addedUsd += toUsd((Number(next.qty) || 0) * (Number(next.unitPrice) || 0), next.currency || 'USD', currentRate);
      continue;
    }

    const prevQty = Number(prev.qty) || 0;
    const nextQty = Number(next.qty) || 0;
    const prevPrice = Number(prev.unitPrice) || 0;
    const nextPrice = Number(next.unitPrice) || 0;

    if (prevQty !== nextQty) {
      qtyDeltaUsd += toUsd((nextQty - prevQty) * nextPrice, next.currency || 'USD', currentRate);
    }
    if (prevPrice !== nextPrice) {
      priceDeltaUsd += toUsd(prevQty * (nextPrice - prevPrice), next.currency || 'USD', currentRate);
    }
  }

  for (const [key, prev] of baseMap.entries()) {
    if (!targetMap.has(key)) {
      removedUsd += toUsd((Number(prev.qty) || 0) * (Number(prev.unitPrice) || 0), prev.currency || 'USD', currentRate);
    }
  }

  const buckets = [
    { key: 'added', label: 'Added', value: fromUsd(addedUsd, displayCurrency, currentRate) },
    { key: 'removed', label: 'Removed', value: -fromUsd(removedUsd, displayCurrency, currentRate) },
    { key: 'qtyChanged', label: 'Qty Changed', value: fromUsd(qtyDeltaUsd, displayCurrency, currentRate) },
    { key: 'priceChanged', label: 'Price Changed', value: fromUsd(priceDeltaUsd, displayCurrency, currentRate) },
  ];

  return {
    buckets,
    netDelta: buckets.reduce((sum, b) => sum + b.value, 0),
  };
};
