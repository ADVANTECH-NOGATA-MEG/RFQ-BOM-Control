import { describe, it, expect } from 'vitest';
import { WorkflowService } from '../WorkflowService';
import { PricingService } from '../PricingService';
import { ComplianceService } from '../ComplianceService';
import { AnalyticsService } from '../AnalyticsService';

describe('program regression - workflow matrix', () => {
  const admin = { role: 'admin', permissions: {} };
  const l1 = { role: 'user', permissions: { canApproveLevel1: true } };
  const l2 = { role: 'user', permissions: { canApproveLevel2: true } };
  const l3 = { role: 'user', permissions: { canApproveLevel3: true } };
  const final = { role: 'user', permissions: { canFinalizeApproval: true } };
  const rejector = { role: 'user', permissions: { canRejectRFQ: true } };

  it.each([
    ['draft', 'submitted_l1', l1, true],
    ['draft', 'submitted_l2', l1, false],
    ['submitted_l1', 'submitted_l2', l2, true],
    ['submitted_l1', 'submitted_l3', l2, false],
    ['submitted_l2', 'submitted_l3', l3, true],
    ['submitted_l2', 'approved', l3, false],
    ['submitted_l3', 'approved', final, true],
    ['submitted_l3', 'rejected', rejector, true],
    ['approved', 'rejected', rejector, false],
    ['rejected', 'approved', final, false],
    ['submitted_l1', 'submitted_l2', admin, true],
    ['submitted_l2', 'approved', admin, false],
  ])('transition %s -> %s expected %s', (from, to, actor, allowed) => {
    expect(WorkflowService.canTransition(from, to, actor)).toBe(allowed);
  });
});

describe('program regression - pricing matrix', () => {
  it.each([
    [100, false, 0.05, 100],
    [100, true, 0.05, 105],
    [250, true, 0.1, 275],
    [80, true, 0.2, 96],
    [300, false, 0.2, 300],
    [500, true, 0.03, 515],
    [999, true, 0.07, 1068.93],
    [42, true, 0.01, 42.42],
    [1200, false, 0.15, 1200],
    [65, true, 0.5, 97.5],
    [130, true, 0.0, 130],
    [50, false, 0.0, 50],
  ])('rush surcharge %#', (subtotal, rush, rate, expected) => {
    expect(PricingService.applyRushOrderSurcharge(subtotal, rush, rate)).toBeCloseTo(expected, 6);
  });

  it.each([
    [100, 100, 0],
    [100, 80, 20],
    [100, 60, 40],
    [120, 80, 33.33],
    [200, 100, 50],
    [50, 25, 50],
    [250, 245, 2],
    [400, 390, 2.5],
    [999, 700, 29.93],
    [85, 30, 64.71],
    [130, 100, 23.08],
    [1000, 500, 50],
  ])('margin compute %#', (sale, cost, expected) => {
    expect(PricingService.computeMargin(sale, cost)).toBeCloseTo(expected, 1);
  });
});

describe('program regression - compliance matrix', () => {
  const viewer = { role: 'viewer', permissions: { canViewPrices: false } };
  const pricingUser = { role: 'user', permissions: { canViewPrices: true } };
  const admin = { role: 'admin', permissions: {} };

  it.each([
    ['cost', viewer, false],
    ['marginPct', viewer, false],
    ['internalNotes', viewer, false],
    ['title', viewer, true],
    ['customer', viewer, true],
    ['cost', pricingUser, true],
    ['marginPct', pricingUser, true],
    ['floorPrice', pricingUser, true],
    ['title', pricingUser, true],
    ['cost', admin, true],
    ['marginPct', admin, true],
    ['internalNotes', admin, true],
  ])('field access %#', (field, actor, allowed) => {
    expect(ComplianceService.canAccessField(field, actor)).toBe(allowed);
  });

  it.each([
    [8, 150000, 10, 100000, true],
    [12, 150000, 10, 100000, false],
    [8, 90000, 10, 100000, false],
    [5, 500000, 8, 200000, true],
    [9, 210000, 9, 200000, false],
    [7, 201000, 8, 200000, true],
    [10, 100001, 10, 100000, false],
    [1, 1000000, 5, 900000, true],
    [14, 450000, 15, 200000, true],
    [20, 450000, 15, 200000, false],
    [3, 10000, 5, 9000, true],
    [9, 10000, 5, 12000, false],
  ])('anomaly check %#', (marginPct, amount, floor, highValue, expected) => {
    expect(ComplianceService.shouldTriggerAnomalyAlert({ marginPct, amount, floor, highValue })).toBe(expected);
  });
});

describe('program regression - analytics matrix', () => {
  const now = new Date('2026-05-30T00:00:00.000Z').getTime();
  const mk = (daysAgo, status, marginPct = 15) => ({
    id: `RFQ-${daysAgo}-${status}`,
    version: 'V1',
    timestamp: new Date(now - daysAgo * 86400000).toISOString(),
    status,
    marginPct,
  });

  it.each([
    [[mk(1, 'draft')], { lt7d: 1, d7to14: 0, d14to30: 0, gt30d: 0 }],
    [[mk(8, 'draft')], { lt7d: 0, d7to14: 1, d14to30: 0, gt30d: 0 }],
    [[mk(15, 'draft')], { lt7d: 0, d7to14: 0, d14to30: 1, gt30d: 0 }],
    [[mk(31, 'draft')], { lt7d: 0, d7to14: 0, d14to30: 0, gt30d: 1 }],
    [[mk(3, 'draft'), mk(10, 'draft')], { lt7d: 1, d7to14: 1, d14to30: 0, gt30d: 0 }],
    [[mk(3, 'draft'), mk(20, 'draft')], { lt7d: 1, d7to14: 0, d14to30: 1, gt30d: 0 }],
    [[mk(3, 'draft'), mk(35, 'draft')], { lt7d: 1, d7to14: 0, d14to30: 0, gt30d: 1 }],
    [[mk(12, 'draft'), mk(22, 'draft')], { lt7d: 0, d7to14: 1, d14to30: 1, gt30d: 0 }],
    [[mk(12, 'draft'), mk(32, 'draft')], { lt7d: 0, d7to14: 1, d14to30: 0, gt30d: 1 }],
    [[mk(25, 'draft'), mk(32, 'draft')], { lt7d: 0, d7to14: 0, d14to30: 1, gt30d: 1 }],
    [[mk(2, 'approved'), mk(40, 'submitted_l1')], { lt7d: 1, d7to14: 0, d14to30: 0, gt30d: 1 }],
    [[mk(6, 'submitted_l2'), mk(9, 'approved'), mk(16, 'draft')], { lt7d: 1, d7to14: 1, d14to30: 1, gt30d: 0 }],
  ])('aging bucket %#', (rows, expected) => {
    expect(AnalyticsService.buildAgingBuckets(rows, now)).toEqual(expected);
  });
});
