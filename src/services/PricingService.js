const toNum = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const PricingService = {
  calculateItemTotal(item = {}) {
    return toNum(item.qty, 0) * toNum(item.unitPrice, 0);
  },

  calculateQuoteSubtotal(items = []) {
    return items.reduce((sum, item) => sum + this.calculateItemTotal(item), 0);
  },

  applyRushOrderSurcharge(subtotal, isRushOrder, rate = 0.05) {
    if (!isRushOrder) return toNum(subtotal, 0);
    return toNum(subtotal, 0) * (1 + toNum(rate, 0.05));
  },

  applyTierDiscount(subtotal, quantity = 0) {
    const base = toNum(subtotal, 0);
    const qty = toNum(quantity, 0);
    if (qty >= 10000) return base * 0.92;
    if (qty >= 1000) return base * 0.96;
    return base;
  },

  computeMargin(salePrice, cost) {
    const sale = toNum(salePrice, 0);
    const c = toNum(cost, 0);
    if (sale <= 0) return 0;
    return Number((((sale - c) / sale) * 100).toFixed(2));
  },

  enforceMarginFloor(salePrice, cost, marginFloorPct = 10) {
    const margin = this.computeMargin(salePrice, cost);
    return {
      pass: margin >= toNum(marginFloorPct, 10),
      margin,
      floor: toNum(marginFloorPct, 10),
    };
  },

  suggestTargetPrice(cost, targetMarginPct = 25) {
    const c = toNum(cost, 0);
    const m = toNum(targetMarginPct, 25) / 100;
    if (m >= 1) return c;
    if (c <= 0) return 0;
    return Number((c / (1 - m)).toFixed(4));
  },

  buildPricingSnapshot({ items = [], quantity = 0, isRushOrder = false, fxRate = 1, marginFloorPct = 10 } = {}) {
    const subtotal = this.calculateQuoteSubtotal(items);
    const tierApplied = this.applyTierDiscount(subtotal, quantity);
    const withRush = this.applyRushOrderSurcharge(tierApplied, isRushOrder);
    const total = Number((withRush * toNum(fxRate, 1)).toFixed(4));
    const cost = Number((subtotal * 0.82).toFixed(4));
    return {
      subtotal: Number(subtotal.toFixed(4)),
      total,
      fxRate: toNum(fxRate, 1),
      rushOrder: !!isRushOrder,
      quantity: toNum(quantity, 0),
      marginCheck: this.enforceMarginFloor(total, cost, marginFloorPct),
      suggestedPrice: this.suggestTargetPrice(cost, 25),
    };
  },
};

export default PricingService;
