import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { LanguageProvider } from '../../context/LanguageContext';

const useAuthMock = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('../../services/DatabaseOpsService', () => ({
  DatabaseOpsService: {
    getHealth: vi.fn().mockResolvedValue({ healthy: true, latencyMs: 12, lastError: null }),
    getTableStats: vi.fn().mockResolvedValue([{ table: 'rfqs', count: 10, status: 'ok' }]),
    getLastBackupSnapshot: vi.fn().mockReturnValue({ id: 'backup-1', createdAt: new Date().toISOString() }),
    createBackupSnapshot: vi.fn().mockResolvedValue({ id: 'backup-2', createdAt: new Date().toISOString() }),
    getBackupStatus: vi.fn().mockResolvedValue({
      enabled: true,
      lastBackup: { at: '2026-05-31T00:00:00.000Z' },
    }),
    listBackups: vi.fn().mockResolvedValue([
      { name: '2026-05-31-startup', date: '2026-05-31', label: 'startup', files: ['boms.json', 'rfqs.json'] },
    ]),
    restoreFromBackup: vi.fn().mockResolvedValue({
      restored: ['boms.json', 'rfqs.json'],
      skipped: [],
      preRestoreAt: '2026-05-31T00:00:00.000Z',
    }),
  },
}));

vi.mock('../../services/AuditService', () => ({
  AuditService: {
    getLogs: vi.fn().mockResolvedValue([]),
    logBackupSnapshotCreated: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../../services/MaterialService', () => ({
  MaterialService: { getCount: vi.fn().mockResolvedValue(0) },
}));

vi.mock('../../services/StorageService', () => ({
  StorageService: {
    getRFQs: vi.fn().mockResolvedValue([]),
    getAverageLeadTimeDays: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('../../services/BOMService', () => ({
  BOMService: { getCount: vi.fn().mockResolvedValue(0) },
}));

vi.mock('../../services/CurrencyService', () => ({
  CurrencyService: {
    getCurrentRate: vi.fn().mockReturnValue({ key: 'TEST', rate: 150 }),
  },
}));

vi.mock('../../utils/forecastLink', () => ({
  FORECAST_UNAVAILABLE_EVENT: 'forecast-unavailable',
  openForecastSystem: vi.fn(),
}));

beforeEach(() => {
  useAuthMock.mockReset();
});

test('database control page renders core sections', async () => {
  const { default: DatabaseControl } = await import('../DatabaseControl');
  useAuthMock.mockReturnValue({ user: { role: 'admin', name: 'Admin User' } });

  render(
    <LanguageProvider initialLanguage="en">
      <DatabaseControl />
    </LanguageProvider>
  );

  expect(await screen.findByText('Database Control')).toBeInTheDocument();
  expect(await screen.findByText(/Database Health/i)).toBeInTheDocument();
  expect(await screen.findByText(/Backup Snapshot Status/i)).toBeInTheDocument();
}, 15000);

test('dashboard shows database control link only for admin', async () => {
  const { default: Dashboard } = await import('../Dashboard');

  useAuthMock.mockReturnValue({
    user: {
      role: 'user',
      name: 'Normal User',
      permissions: { canViewRFQ: true, canViewBOM: true, canAccessAuditLog: true, canViewPrices: false },
    },
    logout: vi.fn(),
  });

  const { rerender } = render(
    <MemoryRouter initialEntries={['/overview']}>
      <LanguageProvider initialLanguage="en">
        <Dashboard content={<div>Content</div>} />
      </LanguageProvider>
    </MemoryRouter>
  );

  await waitFor(() => {
    expect(screen.queryByText('DB Control')).not.toBeInTheDocument();
  });

  useAuthMock.mockReturnValue({
    user: {
      role: 'admin',
      name: 'Admin User',
      permissions: { canViewRFQ: true, canViewBOM: true, canAccessAuditLog: true, canViewPrices: false },
    },
    logout: vi.fn(),
  });

  rerender(
    <MemoryRouter initialEntries={['/overview']}>
      <LanguageProvider initialLanguage="en">
        <Dashboard content={<div>Content</div>} />
      </LanguageProvider>
    </MemoryRouter>
  );

  expect(await screen.findByText('DB Control')).toBeInTheDocument();
}, 15000);
