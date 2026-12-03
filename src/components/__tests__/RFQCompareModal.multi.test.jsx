import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import RFQCompareModal from '../RFQCompareModal';
import { LanguageProvider } from '../../context/LanguageContext';

describe('RFQCompareModal multi compare', () => {
  const rfqs = [
    { id: 'RFQ-1', version: 'V1', items: [{ partNo: 'A', qty: 1, unitPrice: 1, currency: 'USD' }] },
    { id: 'RFQ-2', version: 'V2', items: [{ partNo: 'A', qty: 2, unitPrice: 1, currency: 'USD' }] },
    { id: 'RFQ-3', version: 'V5', items: [{ partNo: 'B', qty: 1, unitPrice: 1, currency: 'USD' }] },
  ];

  it('shows baseline and allows target switching', async () => {
    render(
      <LanguageProvider initialLanguage="en">
        <RFQCompareModal rfqs={rfqs} baselineKey="RFQ-1::V1" displayCurrency="USD" currentRate={150} onClose={() => {}} />
      </LanguageProvider>
    );

    expect(screen.getByRole('dialog', { name: 'rfq-compare-modal' })).toBeInTheDocument();
    expect(screen.getAllByText(/RFQ-1 V1/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /RFQ-3 V5/i }));
    expect(screen.getAllByText(/RFQ-3 V5/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/removed|added|modified|unchanged/i).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('rfq-cost-trend')).toBeInTheDocument();
    expect(screen.getByLabelText('rfq-cost-delta')).toBeInTheDocument();
  });
});
