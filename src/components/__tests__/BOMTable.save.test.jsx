import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import BOMTable from '../BOMTable';

const saveRFQMock = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      name: 'Tester',
      permissions: {
        canEditRFQ: true,
        canViewPrices: true,
      },
    },
  }),
}));

vi.mock('../../context/LanguageContext', () => ({
  useLanguage: () => ({ language: 'en' }),
}));

vi.mock('../../services/StorageService', () => ({
  StorageService: {
    getNextId: vi.fn().mockResolvedValue('RFQ-20260601-001'),
    saveRFQ: (...args) => saveRFQMock(...args),
  },
}));

vi.mock('../../services/AuditService', () => ({ AuditService: { logAction: vi.fn() } }));
vi.mock('../../services/MaterialService', () => ({ MaterialService: { saveMaterial: vi.fn().mockResolvedValue({}) } }));
vi.mock('../../services/CurrencyService', () => ({
  CurrencyService: {
    getCurrentRate: vi.fn().mockReturnValue({ rate: 150 }),
    convert: vi.fn().mockImplementation((v) => Number(v) || 0),
    formatPrice: vi.fn().mockImplementation((v) => String(v)),
    getSymbol: vi.fn().mockReturnValue('$'),
  },
}));
vi.mock('../../services/RoleService', () => ({ RoleService: {} }));
vi.mock('../../services/BOMService', () => ({ BOMService: { getAll: vi.fn().mockResolvedValue([]) } }));

describe('BOMTable save behavior', () => {
  beforeEach(() => {
    saveRFQMock.mockReset();
  });

  it('disables repeated save clicks while save is in progress', async () => {
    let resolveSave;
    saveRFQMock.mockImplementation(() => new Promise((resolve) => { resolveSave = resolve; }));

    render(<BOMTable />);

    const saveBtn = await screen.findByRole('button', { name: 'Save Quotation' });
    fireEvent.click(saveBtn);

    expect(await screen.findByRole('button', { name: 'Saving...' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Saving...' }));
    expect(saveRFQMock).toHaveBeenCalledTimes(1);

    resolveSave();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save Quotation' })).toBeInTheDocument();
    });
  });
});
