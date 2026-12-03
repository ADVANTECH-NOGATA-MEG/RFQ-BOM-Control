import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import QuotationManagement from '../QuotationManagement';
import { LanguageProvider } from '../../context/LanguageContext';

vi.mock('../../components/RFQCompareModal', () => ({
  default: () => <div data-testid="rfq-compare-modal">rfq compare modal</div>,
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      name: 'Admin',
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

const { rfqRows } = vi.hoisted(() => ({
  rfqRows: Array.from({ length: 6 }).map((_, idx) => ({
    id: `RFQ-${idx + 1}`,
    version: 'V1',
    bomPartNo: `ASSY-${idx + 1}`,
    status: 'draft',
    timestamp: '2026-06-01 10:00:00',
    createdBy: 'Tester',
    items: [{ partNo: `P-${idx + 1}`, qty: 1, unitPrice: 1, currency: 'USD' }],
    total: 1,
    displayCurrency: 'USD',
  })),
}));

vi.mock('../../services/StorageService', () => ({
  StorageService: {
    getRFQs: vi.fn().mockResolvedValue(rfqRows),
    batchUpdateStatus: vi.fn(),
    batchDelete: vi.fn(),
    getNextId: vi.fn().mockResolvedValue('RFQ-20260601-001'),
    saveRFQ: vi.fn(),
    updateRFQStatus: vi.fn(),
  },
}));

vi.mock('../../services/AuditService', () => ({ AuditService: { logAction: vi.fn() } }));
vi.mock('../../services/RoleService', () => ({ RoleService: {} }));
vi.mock('../../services/CurrencyService', () => ({ CurrencyService: { getCurrentRate: vi.fn().mockReturnValue({ rate: 150 }), fetchTodayUsdJpyRate: vi.fn().mockResolvedValue({ rate: 150 }), formatPrice: vi.fn().mockImplementation((v) => `$${v}`), convert: vi.fn().mockImplementation((v) => Number(v) || 0) } }));
vi.mock('../../services/BOMService', () => ({ BOMService: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../services/MaterialService', () => ({ MaterialService: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../services/QuoteVersionService', () => ({ QuoteVersionService: { compareVersions: vi.fn().mockReturnValue({ changes: [] }) } }));
vi.mock('../../services/CustomerInteractionService', () => ({ CustomerInteractionService: { createEvent: vi.fn(), buildCounterOffer: vi.fn() } }));
vi.mock('../../services/IntegrationHubService', () => ({ IntegrationHubService: { runDrySync: vi.fn() } }));
vi.mock('../../services/PricingService', () => ({ PricingService: { simulate: vi.fn() } }));
vi.mock('../../services/OpsReliabilityService', () => ({ OpsReliabilityService: { getSummary: vi.fn() } }));
vi.mock('../../services/AIProductivityService', () => ({ AIProductivityService: { autoSummary: vi.fn().mockReturnValue('') } }));
vi.mock('../../services/QuoteGenerationService', () => ({ QuoteGenerationService: { preview: vi.fn() } }));
vi.mock('../../services/QuoteGovernanceService', () => ({ QuoteGovernanceService: { secureExportWatermark: vi.fn() } }));
vi.mock('../../services/InteractionInsightsService', () => ({ InteractionInsightsService: { summarize: vi.fn() } }));
vi.mock('../../services/SubfeatureCatalogService', () => ({ SUBFEATURE_TABS: [], SUBFEATURE_ACTIONS: [] }));
vi.mock('../../services/latencyMetricsService', () => ({ recordInteraction: vi.fn() }));
vi.mock('../../services/api', () => ({ api: { rfqIntake: {}, pricing: {}, compliance: {}, ops: {}, backup: {}, customerInteractions: {}, workflow: {}, quote: {}, integration: {} } }));

describe('QuotationManagement multi compare', () => {
  it('supports 2-5 compare and blocks 6th selection', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <QuotationManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    const compareToggles = await screen.findAllByTitle('Select for compare');
    fireEvent.click(compareToggles[0]);
    fireEvent.click(compareToggles[1]);

    expect(await screen.findByRole('button', { name: 'Compare' })).toBeInTheDocument();

    fireEvent.click(compareToggles[2]);
    fireEvent.click(compareToggles[3]);
    fireEvent.click(compareToggles[4]);
    fireEvent.click(compareToggles[5]);

    expect(await screen.findByText('Up to 5 RFQs can be compared')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    expect(await screen.findByTestId('rfq-compare-modal')).toBeInTheDocument();
  });
});
