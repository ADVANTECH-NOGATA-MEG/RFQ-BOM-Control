import { api } from './api';

export const InteractionInsightsService = {
  async createCounterOffer(payload = {}) {
    const res = await api.customerInteractions.counterOffer(payload);
    return res?.data || res;
  },

  async trackOpenClick(payload = {}) {
    const res = await api.customerInteractions.trackOpenClick(payload);
    return res?.data || res;
  },

  async getSummary() {
    const res = await api.customerInteractions.summary();
    return res?.data || res;
  },
};

export default InteractionInsightsService;
