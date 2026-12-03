import { api } from './api';

export const DashboardAnalyticsService = {
  async getOverview() {
    const res = await api.analytics.overview();
    return res?.data || res;
  },

  async getRisk() {
    const res = await api.analytics.risk();
    return res?.data || res;
  },

  async getQuality() {
    const res = await api.analytics.quality();
    return res?.data || res;
  },
};

export default DashboardAnalyticsService;
