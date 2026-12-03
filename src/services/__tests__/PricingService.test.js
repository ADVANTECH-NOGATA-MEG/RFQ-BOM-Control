import { describe, it, expect } from 'vitest';
import { PricingService } from '../PricingService';

describe('PricingService', () => {
  it('calculates quote subtotal and tier/rush adjustments', () => {
    const items = [{ qty: 10, unitPrice: 5 }, { qty: 2, unitPrice: 20 }];
    const subtotal = PricingService.calculateQuoteSubtotal(items);
    expect(subtotal).toBe(90);
    expect(PricingService.applyTierDiscount(subtotal, 1200)).toBeCloseTo(86.4);
    expect(PricingService.applyRushOrderSurcharge(100, true, 0.1)).toBeCloseTo(110, 6);
  });

  it('checks margin floor and suggests target price', () => {
    const margin = PricingService.computeMargin(120, 80);
    expect(margin).toBeCloseTo(33.33, 1);
    const check = PricingService.enforceMarginFloor(120, 80, 20);
    expect(check.pass).toBe(true);
    expect(PricingService.suggestTargetPrice(80, 25)).toBeCloseTo(106.6667, 3);
  });

  it('builds pricing snapshot', () => {
    const snap = PricingService.buildPricingSnapshot({
      items: [{ qty: 100, unitPrice: 1.5 }],
      quantity: 2000,
      isRushOrder: true,
      fxRate: 1.2,
      marginFloorPct: 10,
    });
    expect(snap.total).toBeGreaterThan(0);
    expect(snap.marginCheck.floor).toBe(10);
  });
});
