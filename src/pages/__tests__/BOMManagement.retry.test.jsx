import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import BOMManagement from '../BOMManagement';
import { LanguageProvider } from '../../context/LanguageContext';

const { getAllMock } = vi.hoisted(() => ({
  getAllMock: vi.fn(),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      name: 'Admin',
      role: 'admin',
      permissions: {
        canManageBOM: true,
        canViewPrices: true,
      },
    },
  }),
}));

vi.mock('../../services/BOMService', () => ({
  BOMService: {
    getAll: (...args) => getAllMock(...args),
    getById: vi.fn().mockResolvedValue(null),
    save: vi.fn().mockResolvedValue({}),
    delete: vi.fn().mockResolvedValue(),
    batchDelete: vi.fn().mockResolvedValue(),
    importMany: vi.fn().mockResolvedValue([]),
    nextId: vi.fn().mockResolvedValue('BOM-20260601-001'),
    nextIds: vi.fn().mockResolvedValue(['BOM-20260601-001']),
  },
}));

vi.mock('../../services/MaterialService', () => ({
  MaterialService: { getAll: vi.fn().mockResolvedValue([]) },
}));

vi.mock('../../services/CurrencyService', () => ({
  CurrencyService: {
    getCurrentRate: vi.fn().mockReturnValue({ rate: 150 }),
    convert: vi.fn().mockImplementation((value) => Number(value) || 0),
    formatPrice: vi.fn().mockImplementation((v) => String(v)),
    getSymbol: vi.fn().mockReturnValue('$'),
  },
}));

vi.mock('../../services/AuditService', () => ({
  AuditService: { logAction: vi.fn() },
}));

vi.mock('../../services/RoleService', () => ({
  RoleService: {},
}));

describe('BOMManagement retry flow', () => {
  beforeEach(() => {
    getAllMock.mockReset();
  });

  it('recovers from initial load failure after pressing retry', async () => {
    getAllMock
      .mockRejectedValueOnce(new Error('API 404 @ http://127.0.0.1:3000'))
      .mockResolvedValueOnce([
        { id: 'BOM-1', name: 'Main Board', topPartNo: 'P-001', description: 'Demo', items: [] },
      ]);

    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <BOMManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Oops! Something went wrong')).toBeInTheDocument();
    expect(screen.getByText(/Failed to load BOMs:/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));

    await waitFor(() => {
      expect(screen.getByText('BOM Library')).toBeInTheDocument();
    });

    expect(getAllMock).toHaveBeenCalledTimes(2);
  });
});
