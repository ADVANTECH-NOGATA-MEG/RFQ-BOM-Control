import { describe, it, expect } from 'vitest';
import { CustomerInteractionService } from '../CustomerInteractionService';

describe('CustomerInteractionService', () => {
  it('creates events and appends to ledger', () => {
    const event = CustomerInteractionService.createEvent('opened', { quoteId: 'RFQ-1' });
    expect(event.type).toBe('opened');
    expect(event.payload.quoteId).toBe('RFQ-1');

    const ledger = CustomerInteractionService.addEvent([], 'downloaded', { file: 'q.pdf' });
    expect(ledger).toHaveLength(1);
    expect(ledger[0].type).toBe('downloaded');
  });

  it('builds counter offer event and follow-up schedule', () => {
    const offer = CustomerInteractionService.buildCounterOffer({ quoteId: 'RFQ-1', version: 'V2', amount: 1000 });
    expect(offer.type).toBe('counter_offer');
    expect(offer.payload.amount).toBe(1000);

    const schedule = CustomerInteractionService.scheduleFollowUps('2026-05-30T00:00:00.000Z', [3, 7]);
    expect(schedule).toHaveLength(2);
    expect(schedule[0].status).toBe('pending');
  });

  it('returns next best action', () => {
    expect(CustomerInteractionService.buildNextBestAction({ isOverdue: true }).code).toBe('ESCALATE');
    expect(CustomerInteractionService.buildNextBestAction({ hasCounterOffer: true }).code).toBe('REVIEW_COUNTER');
    expect(CustomerInteractionService.buildNextBestAction({ isOpened: false }).code).toBe('FOLLOW_UP');
  });
});
