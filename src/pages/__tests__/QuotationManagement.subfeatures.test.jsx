import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import QuotationManagement from '../QuotationManagement';
import { LanguageProvider } from '../../context/LanguageContext';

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

vi.mock('../../services/AuditService', () => ({
  AuditService: { logAction: vi.fn() },
}));

vi.mock('../../services/RoleService', () => ({
  RoleService: {},
}));

vi.mock('../../services/CurrencyService', () => ({
  CurrencyService: {
    getCurrentRate: vi.fn().mockReturnValue({ rate: 150 }),
    fetchTodayUsdJpyRate: vi.fn().mockResolvedValue({ rate: 150 }),
  },
}));

vi.mock('../../services/BOMService', () => ({
  BOMService: { getAll: vi.fn().mockResolvedValue([]) },
}));

vi.mock('../../services/MaterialService', () => ({
  MaterialService: { getAll: vi.fn().mockResolvedValue([]) },
}));

vi.mock('../../services/api', () => ({
  api: {
    rfqIntake: {
      validate: vi.fn().mockResolvedValue({ data: { valid: true, missing: [] } }),
      detectDuplicate: vi.fn().mockResolvedValue({ data: { isDuplicate: false, matches: [] } }),
      emailParse: vi.fn().mockResolvedValue({ data: { customer: 'Demo Customer', partNo: 'PART-001', quantity: 1200, parsed: true } }),
      attachmentVault: vi.fn().mockResolvedValue({ data: { storedCount: 2, stored: [] } }),
      batchImportSimulate: vi.fn().mockResolvedValue({ data: { totalRows: 3, validRows: 2, invalidRows: 1 } }),
    },
    pricing: {
      simulate: vi.fn().mockResolvedValue({ data: { total: 220, marginPct: 18 } }),
      nreCalculate: vi.fn().mockResolvedValue({ data: { nreTotal: 12600 } }),
      moqTier: vi.fn().mockResolvedValue({ data: { discountPct: 4, finalUnitPrice: 1.2 } }),
      riskCoefficient: vi.fn().mockResolvedValue({ data: { coefficient: 1.15 } }),
      summary: vi.fn().mockResolvedValue({ data: { pricingGovernanceScore: 96, nreCoverage: 100, moqRuleCoverage: 100, riskModelCoverage: 100 } }),
    },
    compliance: {
      anomalyCheck: vi.fn().mockResolvedValue({ data: { alert: true, reasons: ['low_margin_high_value'] } }),
      mutationGuard: vi.fn().mockResolvedValue({ data: { allowed: true, reason: null } }),
      internalControlReport: vi.fn().mockResolvedValue({ data: { reportId: 'ctrl_1', generatedAt: '2026-05-31T00:00:00.000Z' } }),
    },
    ops: {
      healthSnapshot: vi.fn().mockResolvedValue({ data: { status: 'healthy', latencyP95: 120 } }),
      e2eTimeline: vi.fn().mockResolvedValue({ data: { quoteId: 'DEMO-RFQ', steps: [], durationMin: 25 } }),
      retryCompensationCheck: vi.fn().mockResolvedValue({ data: { shouldCompensate: true, action: 'run_compensation' } }),
      uatSandboxStatus: vi.fn().mockResolvedValue({ data: { enabled: true, channel: 'uat-sandbox' } }),
      summary: vi.fn().mockResolvedValue({ data: { healthy: true, p95: 120, uatEnabled: true, timelineCoverage: 100, retryCompensationReady: true } }),
    },
    backup: {
      trigger: vi.fn().mockResolvedValue({ data: { ok: true, backupFile: 'manual-1.zip' } }),
    },
    customerInteractions: {
      create: vi.fn().mockResolvedValue({ data: { id: 'evt_1', type: 'followup_sent' } }),
      nextBestAction: vi.fn().mockResolvedValue({ data: { code: 'ESCALATE', label: 'Escalate overdue RFQ' } }),
      followupSchedule: vi.fn().mockResolvedValue({ data: [{ days: 3, dueAt: '2026-06-01T00:00:00.000Z', status: 'pending' }] }),
      counterOffer: vi.fn().mockResolvedValue({ data: { id: 'co_1', type: 'counter_offer' } }),
      trackOpenClick: vi.fn().mockResolvedValue({ data: { id: 'trk_1', opened: true, clicked: true } }),
      summary: vi.fn().mockResolvedValue({ data: { counterOffers: 1, followupEvents: 2, opened: 5, clicked: 2, clickThroughRate: 40 } }),
    },
    workflow: {
      allowedTransitions: vi.fn().mockResolvedValue({ data: { currentStatus: 'draft', allowed: ['submitted_l1'] } }),
      escalationCheck: vi.fn().mockResolvedValue({ data: { escalated: true, thresholdHours: 24, ageHours: 30 } }),
      approvalMatrix: vi.fn().mockResolvedValue({ data: { requiredLevels: 2, levels: [{ level: 'L1' }, { level: 'L2' }] } }),
      delegateApproval: vi.fn().mockResolvedValue({ data: { delegated: true, message: 'delegation_registered' } }),
      createAuditTrail: vi.fn().mockResolvedValue({ data: { id: 'wf_audit_1', quoteId: 'DEMO-RFQ' } }),
      getAuditTrail: vi.fn().mockResolvedValue({ data: [{ id: 'wf_audit_1', quoteId: 'DEMO-RFQ' }] }),
    },
    quote: {
      preview: vi.fn().mockResolvedValue({ data: { template: 'standard', subtotal: 51, lines: 2 } }),
      validityCheck: vi.fn().mockResolvedValue({ data: { valid: true, reason: null } }),
      approvalLockCheck: vi.fn().mockResolvedValue({ data: { locked: false, canSend: false, reason: 'not_approved' } }),
      secureExportWatermark: vi.fn().mockResolvedValue({ data: { enabled: true, watermark: 'CONFIDENTIAL-RFQ-1-V1' } }),
      retentionPolicyCheck: vi.fn().mockResolvedValue({ data: { retain: true, ageDays: 120, keepDays: 365 } }),
      customerViewRules: vi.fn().mockResolvedValue({ data: { policy: 'standard_view', fields: { showUnitPrice: true } } }),
    },
    integration: {
      drySync: vi.fn().mockResolvedValue({ data: {
        crmSync: { ok: true },
        erpSync: { ok: true },
        plmPdmSync: { ok: true },
        quoteToSo: { ok: true },
        contractLinkage: { ok: true },
        eSign: { ok: true },
        ssoAd: { ok: true },
        webhookBus: { ok: true },
        biExport: { ok: true },
        mailServerSync: { ok: true },
      } }),
      crmSync: vi.fn().mockResolvedValue({ data: { ok: true } }),
      erpSync: vi.fn().mockResolvedValue({ data: { ok: true } }),
      quoteToSo: vi.fn().mockResolvedValue({ data: { ok: true } }),
      biExport: vi.fn().mockResolvedValue({ data: { ok: true } }),
    },
  },
}));

describe('QuotationManagement sub-level feature container', () => {
  it('renders child-layer feature tabs and switches panel', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <QuotationManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Sub-Level Feature')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Intake' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Risk & Compliance' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Risk & Compliance' }));
    expect(screen.getByRole('heading', { name: 'Risk & Compliance' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mutation Guard Check' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Internal Control Report' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trigger Backup' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ops E2E Timeline' })).toBeInTheDocument();
  });

  it('executes sub-level action and shows response message', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <QuotationManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Run Intake Validation' }));
    expect(await screen.findByText('intake.validation OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Email Parser' }));
    expect(await screen.findByText('intake.emailParse OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Attachment Vault' }));
    expect(await screen.findByText('intake.attachmentVault OK')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pricing' }));
    fireEvent.click(screen.getByRole('button', { name: 'NRE Calculator' }));
    expect(await screen.findByText('pricing.nreCalculate OK')).toBeInTheDocument();
  });

  it('executes quote diff and interaction actions', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <QuotationManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Versioning' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Quote Version Diff' }));
    expect(await screen.findByText('quote.versionDiff OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quote Preview' }));
    expect(await screen.findByText('quote.preview OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Validity Check' }));
    expect(await screen.findByText('quote.validityCheck OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Secure Export Watermark' }));
    expect(await screen.findByText('quote.watermark OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retention Policy Check' }));
    expect(await screen.findByText('quote.retentionPolicy OK')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Follow-up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Interaction Event' }));
    expect(await screen.findByText('interaction.event OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Follow-up Schedule' }));
    expect(await screen.findByText('followup.schedule OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Counter Offer' }));
    expect(await screen.findByText('interaction.counterOffer OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Track Open/Click' }));
    expect(await screen.findByText('interaction.trackOpenClick OK')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Risk & Compliance' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ops E2E Timeline' }));
    expect(await screen.findByText('ops.e2eTimeline OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry Compensation Check' }));
    expect(await screen.findByText('ops.retryCompensation OK')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Integration' }));
    fireEvent.click(screen.getByRole('button', { name: 'Integration Dry Sync' }));
    expect(await screen.findByText('integration.drySync OK')).toBeInTheDocument();
  }, 15000);

  it('executes integration endpoint actions', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <QuotationManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Integration' }));
    fireEvent.click(screen.getByRole('button', { name: 'CRM Sync' }));
    expect(await screen.findByText('integration.crmSync OK')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Quote to SO' }));
    expect(await screen.findByText('integration.quoteToSo OK')).toBeInTheDocument();
  });

  it('switches action set by subfeature tab and executes approval action', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <QuotationManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Approval' }));
    expect(screen.getByRole('button', { name: 'Check Approval Transition' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check Approval Transition' }));
    expect(await screen.findByText('approval.transition OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Preview Approval Matrix' }));
    expect(await screen.findByText('approval.matrix OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delegate Approval' }));
    expect(await screen.findByText('approval.delegate OK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Append Audit Trail' }));
    expect(await screen.findByText('approval.auditTrail OK')).toBeInTheDocument();
  });

  it('executes AI sub-level actions', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <QuotationManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'AI & Productivity' }));
    fireEvent.click(screen.getByRole('button', { name: 'AI Quote Draft' }));
    expect(await screen.findByText('ai.quoteDraft OK')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'AI Auto Summary' }));
    expect(await screen.findByText('ai.autoSummary OK')).toBeInTheDocument();
  });
});
