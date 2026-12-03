import { describe, it, expect, vi } from 'vitest';
import { InteractionInsightsService } from '../InteractionInsightsService';

vi.mock('../api', () => ({
  api: {
    customerInteractions: {
      counterOffer: vi.fn().mockResolvedValue({ data: { id: 'co_1', type: 'counter_offer' } }),
      trackOpenClick: vi.fn().mockResolvedValue({ data: { id: 'trk_1', opened: true, clicked: true } }),
      summary: vi.fn().mockResolvedValue({ data: { counterOffers: 3, clickThroughRate: 40 } }),
    },
  },
}));

describe('InteractionInsightsService', () => {
  it('handles interaction insights endpoints', async () => {
    const co = await InteractionInsightsService.createCounterOffer({ amount: 100 });
    const track = await InteractionInsightsService.trackOpenClick({ opened: true, clicked: true });
    const summary = await InteractionInsightsService.getSummary();
    expect(co.type).toBe('counter_offer');
    expect(track.clicked).toBe(true);
    expect(summary.clickThroughRate).toBe(40);
  });
});
