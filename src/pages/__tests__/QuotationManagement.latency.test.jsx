import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import QuotationManagement from '../QuotationManagement';
import { LanguageProvider } from '../../context/LanguageContext';
import { getInteractionSummary, resetLatencyMetrics } from '../../services/latencyMetricsService';
import { SUBFEATURE_ACTION_CATALOG } from '../../services/SubfeatureCatalogService';

const { validateMock } = vi.hoisted(() => ({
  validateMock: vi.fn().mockResolvedValue({ data: { valid: true, missing: [] } }),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      name: 'Test User',
      role: 'admin',
      permissions: {
        canViewRFQ: true,
        canEditRFQ: true,
        canDeleteRFQ: true,
        canViewPrices: true,
        canApproveLevel1: true,
        canApproveLevel2: true,
        canApproveLevel3: true,
        canFinalizeApproval: true,
        canRejectRFQ: true,
      },
    },
  }),
}));

vi.mock('../../services/StorageService', () => ({
  StorageService: {
    getRFQs: vi.fn().mockResolvedValue([]),
    batchUpdateStatus: vi.fn(),
    batchDelete: vi.fn(),
    getNextId: vi.fn().mockResolvedValue('RFQ-20260530-001'),
    saveRFQ: vi.fn(),
    updateRFQStatus: vi.fn(),
  },
}));

vi.mock('../../services/AuditService', () => ({ AuditService: { logAction: vi.fn() } }));
vi.mock('../../services/RoleService', () => ({ RoleService: {} }));
vi.mock('../../services/CurrencyService', () => ({ CurrencyService: { getCurrentRate: vi.fn().mockReturnValue({ rate: 150 }), fetchTodayUsdJpyRate: vi.fn().mockResolvedValue({ rate: 150 }) } }));
vi.mock('../../services/BOMService', () => ({ BOMService: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../services/MaterialService', () => ({ MaterialService: { getAll: vi.fn().mockResolvedValue([]) } }));

vi.mock('../../services/api', () => ({
  api: {
    rfqIntake: {
      validate: validateMock,
      detectDuplicate: vi.fn().mockResolvedValue({ data: { isDuplicate: false, matches: [] } }),
      emailParse: vi.fn().mockResolvedValue({ data: { parsed: true } }),
      attachmentVault: vi.fn().mockResolvedValue({ data: { storedCount: 2, stored: [] } }),
      batchImportSimulate: vi.fn().mockResolvedValue({ data: { totalRows: 3, validRows: 2, invalidRows: 1 } }),
    },
    pricing: { simulate: vi.fn().mockResolvedValue({ data: { total: 220, marginPct: 18 } }), nreCalculate: vi.fn().mockResolvedValue({ data: { nreTotal: 12600 } }), moqTier: vi.fn().mockResolvedValue({ data: { discountPct: 4, finalUnitPrice: 1.2 } }), riskCoefficient: vi.fn().mockResolvedValue({ data: { coefficient: 1.15 } }), summary: vi.fn().mockResolvedValue({ data: {} }) },
    compliance: { anomalyCheck: vi.fn().mockResolvedValue({ data: { alert: false, reasons: [] } }), mutationGuard: vi.fn().mockResolvedValue({ data: { allowed: true } }), internalControlReport: vi.fn().mockResolvedValue({ data: { reportId: 'ctrl_1' } }) },
    ops: { healthSnapshot: vi.fn().mockResolvedValue({ data: { status: 'healthy', latencyP95: 120 } }), e2eTimeline: vi.fn().mockResolvedValue({ data: { steps: [] } }), retryCompensationCheck: vi.fn().mockResolvedValue({ data: { shouldCompensate: false } }), uatSandboxStatus: vi.fn().mockResolvedValue({ data: { enabled: true } }), summary: vi.fn().mockResolvedValue({ data: {} }) },
    backup: { trigger: vi.fn().mockResolvedValue({ data: { ok: true } }) },
    customerInteractions: { create: vi.fn().mockResolvedValue({ data: { id: 'evt_1' } }), nextBestAction: vi.fn().mockResolvedValue({ data: { code: 'ESCALATE' } }), followupSchedule: vi.fn().mockResolvedValue({ data: [] }), counterOffer: vi.fn().mockResolvedValue({ data: { id: 'co_1' } }), trackOpenClick: vi.fn().mockResolvedValue({ data: { id: 'trk_1' } }), summary: vi.fn().mockResolvedValue({ data: {} }) },
    workflow: { allowedTransitions: vi.fn().mockResolvedValue({ data: { currentStatus: 'draft', allowed: ['submitted_l1'] } }), escalationCheck: vi.fn().mockResolvedValue({ data: { escalated: false } }), approvalMatrix: vi.fn().mockResolvedValue({ data: { requiredLevels: 2 } }), delegateApproval: vi.fn().mockResolvedValue({ data: { delegated: true } }), createAuditTrail: vi.fn().mockResolvedValue({ data: { id: 'wf_audit_1' } }), getAuditTrail: vi.fn().mockResolvedValue({ data: [] }) },
    quote: { preview: vi.fn().mockResolvedValue({ data: { subtotal: 10 } }), validityCheck: vi.fn().mockResolvedValue({ data: { valid: true } }), approvalLockCheck: vi.fn().mockResolvedValue({ data: { locked: false } }), secureExportWatermark: vi.fn().mockResolvedValue({ data: { enabled: true } }), retentionPolicyCheck: vi.fn().mockResolvedValue({ data: { retain: true } }), customerViewRules: vi.fn().mockResolvedValue({ data: { policy: 'standard' } }) },
    integration: { drySync: vi.fn().mockResolvedValue({ data: {} }), crmSync: vi.fn().mockResolvedValue({ data: { ok: true } }), erpSync: vi.fn().mockResolvedValue({ data: { ok: true } }), quoteToSo: vi.fn().mockResolvedValue({ data: { ok: true } }), biExport: vi.fn().mockResolvedValue({ data: { ok: true } }) },
  },
}));

describe('QuotationManagement latency SLA', () => {
  beforeEach(() => {
    resetLatencyMetrics();
    validateMock.mockClear();
  });

  it('keeps subfeature click-to-response p95 within 500ms across 200 multi-action runs', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <QuotationManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    const runAction = async ({ tab, buttonName, key, runs }) => {
      if (tab) fireEvent.click(screen.getByRole('button', { name: tab }));
      const actionBtn = await screen.findByRole('button', { name: buttonName });
      const before = getInteractionSummary()[`subfeature.${key}`]?.count || 0;
      for (let i = 1; i <= runs; i += 1) {
        fireEvent.click(actionBtn);
        await waitFor(() => {
          expect(getInteractionSummary()[`subfeature.${key}`]?.count || 0).toBe(before + i);
        });
      }
    };

    await runAction({ tab: null, buttonName: 'Run Intake Validation', key: 'intake.validation', runs: 20 });
    await runAction({ tab: null, buttonName: 'Detect Duplicate', key: 'intake.duplicate', runs: 20 });
    await runAction({ tab: 'Pricing', buttonName: 'Simulate Pricing', key: 'pricing.simulate', runs: 20 });
    await runAction({ tab: 'Pricing', buttonName: 'NRE Calculator', key: 'pricing.nreCalculate', runs: 20 });
    await runAction({ tab: 'Approval', buttonName: 'Check Approval Transition', key: 'approval.transition', runs: 20 });
    await runAction({ tab: 'Approval', buttonName: 'Preview Approval Matrix', key: 'approval.matrix', runs: 20 });
    await runAction({ tab: 'Follow-up', buttonName: 'Interaction Event', key: 'interaction.event', runs: 20 });
    await runAction({ tab: 'Follow-up', buttonName: 'Next Best Action', key: 'followup.nextBestAction', runs: 20 });
    await runAction({ tab: 'Integration', buttonName: 'CRM Sync', key: 'integration.crmSync', runs: 20 });
    await runAction({ tab: 'Risk & Compliance', buttonName: 'Mutation Guard Check', key: 'risk.mutationGuard', runs: 20 });

    const summary = getInteractionSummary();
    expect(summary['subfeature.intake.validation'].count).toBe(20);
    expect(summary['subfeature.intake.validation'].p95).toBeLessThanOrEqual(500);
    expect(summary['subfeature.intake.duplicate'].count).toBe(20);
    expect(summary['subfeature.intake.duplicate'].p95).toBeLessThanOrEqual(500);
    expect(summary['subfeature.pricing.simulate'].count).toBe(20);
    expect(summary['subfeature.pricing.simulate'].p95).toBeLessThanOrEqual(500);
    expect(summary['subfeature.pricing.nreCalculate'].count).toBe(20);
    expect(summary['subfeature.pricing.nreCalculate'].p95).toBeLessThanOrEqual(500);
    expect(summary['subfeature.approval.transition'].count).toBe(20);
    expect(summary['subfeature.approval.transition'].p95).toBeLessThanOrEqual(500);
    expect(summary['subfeature.approval.matrix'].count).toBe(20);
    expect(summary['subfeature.approval.matrix'].p95).toBeLessThanOrEqual(500);
    expect(summary['subfeature.interaction.event'].count).toBe(20);
    expect(summary['subfeature.interaction.event'].p95).toBeLessThanOrEqual(500);
    expect(summary['subfeature.followup.nextBestAction'].count).toBe(20);
    expect(summary['subfeature.followup.nextBestAction'].p95).toBeLessThanOrEqual(500);
    expect(summary['subfeature.integration.crmSync'].count).toBe(20);
    expect(summary['subfeature.integration.crmSync'].p95).toBeLessThanOrEqual(500);
    expect(summary['subfeature.risk.mutationGuard'].count).toBe(20);
    expect(summary['subfeature.risk.mutationGuard'].p95).toBeLessThanOrEqual(500);
    const totalRuns = [
      'subfeature.intake.validation',
      'subfeature.intake.duplicate',
      'subfeature.pricing.simulate',
      'subfeature.pricing.nreCalculate',
      'subfeature.approval.transition',
      'subfeature.approval.matrix',
      'subfeature.interaction.event',
      'subfeature.followup.nextBestAction',
      'subfeature.integration.crmSync',
      'subfeature.risk.mutationGuard',
    ]
      .reduce((sum, k) => sum + (summary[k]?.count || 0), 0);
    expect(totalRuns).toBeGreaterThanOrEqual(200);
    expect(await screen.findByText(/Response latency:/)).toBeInTheDocument();
  }, 60000);

  it('keeps broad subfeature action set within 500ms for click-to-response', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <QuotationManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    const cases = SUBFEATURE_ACTION_CATALOG.map((row) => ({
      tab: row.tabLabel,
      buttonName: row.label,
      key: row.key,
    }));

    for (const tc of cases) {
      fireEvent.click(screen.getByRole('button', { name: tc.tab }));
      fireEvent.click(await screen.findByRole('button', { name: tc.buttonName }));
      await waitFor(() => {
        const row = getInteractionSummary()[`subfeature.${tc.key}`];
        expect((row?.count || 0) >= 1).toBe(true);
      });
    }

    const summary = getInteractionSummary();
    for (const tc of cases) {
      const row = summary[`subfeature.${tc.key}`];
      expect(row.count).toBeGreaterThanOrEqual(1);
      expect(row.p95).toBeLessThanOrEqual(500);
    }
  }, 90000);
});
