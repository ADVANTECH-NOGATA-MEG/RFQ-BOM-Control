import React from 'react';
import { render, screen } from '@testing-library/react';
import { test, vi, expect } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import OverviewDashboard from '../OverviewDashboard';
import { LanguageProvider } from '../../context/LanguageContext';

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      name: 'Test User',
      role: 'admin',
      permissions: { canViewRFQ: true, canViewBOM: true, canAccessAuditLog: true, canViewPrices: true },
    },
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
    getCurrentRate: vi.fn().mockReturnValue({ key: 'mock', rate: 150 }),
  },
}));

vi.mock('../../utils/forecastLink', () => ({
  openForecastSystem: vi.fn(),
}));

vi.mock('../../services/DashboardMetricsService', () => ({
  DashboardMetricsService: {
    getOverview: vi.fn().mockResolvedValue({
      kpis: { rfqTotal: 10, overdue: 1, weeklyCloseRate: 60 },
      funnel: { draft: 2, submitted: 3, approved: 4, rejected: 1, closed: 0 },
      expanded: {
        marginHealth: { avgMarginPct: 21.5, lowMarginCount: 1 },
        approvalThroughput: { pending: 3, approved: 4 },
        quoteAging: { lt7d: 2, d7to14: 2, d14to30: 1, gt30d: 0 },
        dataQualityScore: 95,
      },
      alerts: [{ type: 'overdue', message: '1 RFQs are overdue' }],
    }),
  },
}));

vi.mock('../../services/DashboardAnalyticsService', () => ({
  DashboardAnalyticsService: {
    getOverview: vi.fn().mockResolvedValue({
      quality: { avgMarginPct: 19.5, missingKeyFields: 2 },
      risk: { overdue: 1, lowMarginCount: 1, pendingApprovals: 3 },
    }),
  },
}));

vi.mock('../../services/ComplianceReportingService', () => ({
  ComplianceReportingService: {
    getSummary: vi.fn().mockResolvedValue({
      highRiskAlerts: 2,
      lockedRecords: 5,
      missingReasonCount: 1,
      internalControlScore: 89,
    }),
    getInternalControlReport: vi.fn().mockResolvedValue({
      reportId: 'ctrl_analytics_1',
      generatedAt: '2026-05-31T00:00:00.000Z',
    }),
  },
}));

vi.mock('../../services/OperationalContinuityService', () => ({
  OperationalContinuityService: {
    getBackupStatus: vi.fn().mockResolvedValue({
      enabled: true,
      lastBackupAt: '2026-05-31T01:00:00.000Z',
    }),
  },
}));

vi.mock('../../services/InteractionInsightsService', () => ({
  InteractionInsightsService: {
    getSummary: vi.fn().mockResolvedValue({
      counterOffers: 3,
      followupEvents: 8,
      opened: 12,
      clicked: 5,
      clickThroughRate: 41.7,
    }),
  },
}));

vi.mock('../../services/api', () => ({
  api: {
    ops: {
      summary: vi.fn().mockResolvedValue({
        data: { healthy: true, p95: 123, uatEnabled: true, timelineCoverage: 100, retryCompensationReady: true },
      }),
    },
    pricing: {
      summary: vi.fn().mockResolvedValue({
        data: { nreCoverage: 100, moqRuleCoverage: 100, riskModelCoverage: 100, pricingGovernanceScore: 96 },
      }),
    },
  },
}));

test('renders expanded analytics cards', async () => {
  render(
    <MemoryRouter>
      <LanguageProvider initialLanguage="en">
        <OverviewDashboard />
      </LanguageProvider>
    </MemoryRouter>
  );

  expect(await screen.findByText('Expanded Analytics')).toBeInTheDocument();
  expect(screen.getByText('Margin Health')).toBeInTheDocument();
  expect(screen.getByText('Approval Throughput')).toBeInTheDocument();
  expect(screen.getByText('Data Quality Score')).toBeInTheDocument();
  expect(screen.getByText('Management Indicators')).toBeInTheDocument();
  expect(screen.getByText('Escalation Candidates')).toBeInTheDocument();
  expect(screen.getByText('AI Readiness')).toBeInTheDocument();
  expect(screen.getByText('Integration Reliability')).toBeInTheDocument();
  expect(screen.getByText('Quote Readiness')).toBeInTheDocument();
  expect(screen.getByText('Analytics Data Quality')).toBeInTheDocument();
  expect(screen.getByText('Analytics Risk Score')).toBeInTheDocument();
  expect(screen.getByText('Workflow Execution')).toBeInTheDocument();
  expect(screen.getByText('Workflow Matrix Readiness')).toBeInTheDocument();
  expect(screen.getByText('Delegation Coverage')).toBeInTheDocument();
  expect(screen.getByText('Workflow Audit Trace')).toBeInTheDocument();
  expect(screen.getByText('Interaction Readiness')).toBeInTheDocument();
  expect(screen.getByText('Export Governance')).toBeInTheDocument();
  expect(screen.getByText('Retention Compliance')).toBeInTheDocument();
  expect(screen.getByText('Intake Automation')).toBeInTheDocument();
  expect(screen.getByText('Compliance Risk Alerts')).toBeInTheDocument();
  expect(screen.getByText('Internal Control Score')).toBeInTheDocument();
  expect(screen.getByText('Backup Continuity')).toBeInTheDocument();
  expect(screen.getByText('Control Report Freshness')).toBeInTheDocument();
  expect(screen.getByText('Counter Offers')).toBeInTheDocument();
  expect(screen.getByText('Interaction CTR')).toBeInTheDocument();
  expect(screen.getByText('Ops Reliability')).toBeInTheDocument();
  expect(screen.getByText('Ops Timeline/UAT')).toBeInTheDocument();
  expect(screen.getByText('Pricing Governance')).toBeInTheDocument();
  expect(screen.getByText('Subfeature Latency SLA')).toBeInTheDocument();
  expect(screen.getByText('Subfeature Worst P95')).toBeInTheDocument();
  expect(screen.getByText('Subfeature Latency Coverage')).toBeInTheDocument();
  expect(screen.getByText('Subfeature Catalog Size')).toBeInTheDocument();
});
