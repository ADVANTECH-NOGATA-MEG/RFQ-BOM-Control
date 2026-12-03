import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import BOMCompareModal from '../BOMCompareModal';
import { LanguageProvider } from '../../context/LanguageContext';

const boms = [
  { id: 'BOM-A', version: 'V1', description: 'v1', items: [{ partNo: 'P1', qty: 1, unitPrice: 10, currency: 'USD' }] },
  { id: 'BOM-A', version: 'V2', description: 'v2', items: [{ partNo: 'P1', qty: 2, unitPrice: 10, currency: 'USD' }] },
  { id: 'BOM-A', version: 'V3', description: 'v3', items: [{ partNo: 'P1', qty: 2, unitPrice: 12, currency: 'USD' }] },
];

describe('BOMCompareModal multi compare', () => {
  it('renders trend/waterfall and allows target switching', () => {
    render(
      <LanguageProvider initialLanguage="en">
        <BOMCompareModal
          boms={boms}
          baselineId="BOM-A::V1"
          initialTargetId="BOM-A::V3"
          currentRate={150}
          displayCurrency="USD"
          onClose={() => {}}
        />
      </LanguageProvider>
    );

    expect(screen.getByText('BOM Cost Trend')).toBeInTheDocument();
    expect(screen.getByText('Cost Waterfall')).toBeInTheDocument();

    const select = screen.getByLabelText('Target Version');
    fireEvent.change(select, { target: { value: 'BOM-A::V2' } });
    expect(screen.getByDisplayValue('BOM-A V2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /BOM-A V3/i }));
    expect(screen.getByDisplayValue('BOM-A V3')).toBeInTheDocument();
  });
});
