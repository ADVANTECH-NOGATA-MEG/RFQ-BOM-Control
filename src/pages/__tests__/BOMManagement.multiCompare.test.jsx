import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import BOMManagement from '../BOMManagement';
import { LanguageProvider } from '../../context/LanguageContext';

const getAllMock = vi.fn();
const getByIdMock = vi.fn();
const modalPropsSpy = vi.fn();

vi.mock('../../components/BOMCompareModal', () => ({
  default: (props) => {
    modalPropsSpy(props);
    return <div data-testid="compare-modal">compare modal</div>;
  },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      name: 'Admin',
      role: 'admin',
      permissions: { canManageBOM: true, canViewPrices: true },
    },
  }),
}));

vi.mock('../../services/BOMService', () => ({
  BOMService: {
    getAll: (...args) => getAllMock(...args),
    getById: (...args) => getByIdMock(...args),
    save: vi.fn().mockResolvedValue({}),
    delete: vi.fn().mockResolvedValue(),
    batchDelete: vi.fn().mockResolvedValue(),
    importMany: vi.fn().mockResolvedValue([]),
    nextId: vi.fn().mockResolvedValue('BOM-20260601-001'),
    nextIds: vi.fn().mockResolvedValue(['BOM-20260601-001']),
  },
}));

vi.mock('../../services/MaterialService', () => ({ MaterialService: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../services/CurrencyService', () => ({
  CurrencyService: {
    getCurrentRate: vi.fn().mockReturnValue({ rate: 150 }),
    convert: vi.fn().mockImplementation((v) => Number(v) || 0),
    formatPrice: vi.fn().mockImplementation((v) => String(v)),
    getSymbol: vi.fn().mockReturnValue('$'),
  },
}));
vi.mock('../../services/AuditService', () => ({ AuditService: { logAction: vi.fn() } }));
vi.mock('../../services/RoleService', () => ({ RoleService: {} }));

describe('BOMManagement multi-compare trigger', () => {
  beforeEach(() => {
    getAllMock.mockReset();
    getByIdMock.mockReset();
    modalPropsSpy.mockReset();
    getAllMock.mockResolvedValue([
      { id: 'BOM-A-V1', version: 'V1', topPartNo: 'A', description: '', items: [] },
      { id: 'BOM-A-V2', version: 'V2', topPartNo: 'A', description: '', items: [] },
      { id: 'BOM-B-V1', version: 'V1', topPartNo: 'B', description: '', items: [] },
    ]);
    getByIdMock.mockImplementation(async (id) => {
      const map = {
        'BOM-A-V1': { id: 'BOM-A-V1', version: 'V1', items: [] },
        'BOM-A-V2': { id: 'BOM-A-V2', version: 'V2', items: [] },
        'BOM-B-V1': { id: 'BOM-B-V1', version: 'V1', items: [] },
      };
      return map[id];
    });
  });

  it('shows compare button for 2+ selected BOMs and opens modal with list payload', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <BOMManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    const checkboxes = await screen.findAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(checkboxes[2]);

    const compareBtn = await screen.findByRole('button', { name: 'Compare' });
    fireEvent.click(compareBtn);

    expect(await screen.findByTestId('compare-modal')).toBeInTheDocument();
    await waitFor(() => {
      const latest = modalPropsSpy.mock.calls.at(-1)?.[0];
      expect(latest.boms.length).toBeGreaterThanOrEqual(2);
      expect(latest.baselineId).toBeTruthy();
      expect(latest.initialTargetId).toBeTruthy();
    });
  });

  it('shows clear selection when selected and keeps clear all hidden', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider initialLanguage="en">
          <BOMManagement />
        </LanguageProvider>
      </MemoryRouter>
    );

    const checkboxes = await screen.findAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);

    expect(await screen.findByRole('button', { name: 'Clear Selection' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear All' })).not.toBeInTheDocument();
  });
});
