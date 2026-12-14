import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import OverviewDashboard from '../OverviewDashboard';
import Dashboard from '../Dashboard';
import { LanguageProvider } from '../../context/LanguageContext';

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      name: 'Test User',
      role: 'admin',
      permissions: {
        canViewRFQ: true,
        canViewBOM: true,
        canAccessAuditLog: true,
        canViewPrices: false,
      },
    },
    logout: vi.fn(),
  }),
}));

vi.mock('../../services/StorageService', () => ({
  StorageService: {
    getRFQs: vi.fn().mockResolvedValue([]),
    getAverageLeadTimeDays: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('../../services/MaterialService', () => ({
  MaterialService: {
    getCount: vi.fn().mockResolvedValue(0),
    getAll: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../../services/BOMService', () => ({
  BOMService: {
    getCount: vi.fn().mockResolvedValue(0),
  },
}));

vi.mock('../../services/AuditService', () => ({
  AuditService: {
    getLogs: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../../services/CurrencyService', () => ({
  CurrencyService: {
    formatPrice: vi.fn().mockReturnValue('$0'),
    getSymbol: vi.fn().mockReturnValue('$'),
    getCurrentRate: vi.fn().mockReturnValue({ key: 'mock', rate: 0 }),
  },
}));

vi.mock('../../utils/forecastLink', () => ({
  FORECAST_UNAVAILABLE_EVENT: 'forecast-unavailable',
  openForecastSystem: vi.fn(),
}));

vi.mock('../../services/DashboardMetricsService', () => ({
  DashboardMetricsService: {
    getOverview: vi.fn().mockResolvedValue({
      kpis: { rfqTotal: 12, overdue: 2, weeklyCloseRate: 78 },
      funnel: { draft: 3, submitted: 4, approved: 3, rejected: 2, closed: 0 },
      alerts: [{ type: 'overdue', message: '2 RFQs are overdue' }],
    }),
  },
}));

vi.mock('../../services/DashboardAnalyticsService', () => ({
  DashboardAnalyticsService: {
    getOverview: vi.fn().mockResolvedValue({
      quality: { avgMarginPct: 20, missingKeyFields: 0 },
      risk: { overdue: 2, lowMarginCount: 1, pendingApprovals: 4 },
    }),
  },
}));

vi.mock('../../services/ComplianceReportingService', () => ({
  ComplianceReportingService: {
    getSummary: vi.fn().mockResolvedValue({
      highRiskAlerts: 1,
      lockedRecords: 3,
      missingReasonCount: 0,
      internalControlScore: 95,
    }),
    getInternalControlReport: vi.fn().mockResolvedValue({
      reportId: 'ctrl_test_1',
      generatedAt: '2026-05-31T00:00:00.000Z',
    }),
  },
}));

vi.mock('../../services/OperationalContinuityService', () => ({
  OperationalContinuityService: {
    getBackupStatus: vi.fn().mockResolvedValue({
      enabled: true,
      lastBackupAt: '2026-05-31T02:00:00.000Z',
    }),
  },
}));

vi.mock('../../services/InteractionInsightsService', () => ({
  InteractionInsightsService: {
    getSummary: vi.fn().mockResolvedValue({
      counterOffers: 1,
      followupEvents: 4,
      opened: 6,
      clicked: 2,
      clickThroughRate: 33.3,
    }),
  },
}));

vi.mock('../../services/api', () => ({
  api: {
    ops: {
      summary: vi.fn().mockResolvedValue({
        data: { healthy: true, p95: 140, uatEnabled: true, timelineCoverage: 100, retryCompensationReady: true },
      }),
    },
    pricing: {
      summary: vi.fn().mockResolvedValue({
        data: { nreCoverage: 100, moqRuleCoverage: 100, riskModelCoverage: 100, pricingGovernanceScore: 96 },
      }),
    },
  },
}));

test('renders KPI, funnel summary, and overdue alert from metrics service', async () => {
  render(
    <MemoryRouter>
      <LanguageProvider initialLanguage="en">
        <OverviewDashboard />
      </LanguageProvider>
    </MemoryRouter>
  );

  expect(await screen.findByText('RFQ Total')).toBeInTheDocument();
  expect(await screen.findByText('12')).toBeInTheDocument();
  expect(await screen.findByText(/Submitted: 4/i)).toBeInTheDocument();
  expect(await screen.findByText(/2 RFQs are overdue/i)).toBeInTheDocument();
});

test('renders translated dashboard nav labels and persists language switch', async () => {
  window.localStorage.clear();

  render(
    <MemoryRouter>
      <LanguageProvider initialLanguage="ja">
        <Dashboard content={<div>Test Content</div>} />
      </LanguageProvider>
    </MemoryRouter>
  );

  expect(await screen.findByText('概要')).toBeInTheDocument();
  expect(screen.getByText('見積管理')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('言語'), { target: { value: 'zh-TW' } });

  expect(await screen.findByText('總覽')).toBeInTheDocument();
  expect(screen.getByText('報價管理')).toBeInTheDocument();

  await waitFor(() => {
    expect(window.localStorage.getItem('rfq_lang')).toBe('zh-TW');
  });
});
