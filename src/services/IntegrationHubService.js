import { api } from './api';

export const IntegrationHubService = {
  async runDrySync({ quoteId = 'DEMO-RFQ', version = 'V1' } = {}) {
    const res = await api.integration.drySync({ quoteId, version });
    return res?.data || res;
  },

  async runCrmSync(payload = {}) {
    const res = await api.integration.crmSync(payload);
    return res?.data || res;
  },

  async runErpSync(payload = {}) {
    const res = await api.integration.erpSync(payload);
    return res?.data || res;
  },

  async runQuoteToSo(payload = {}) {
    const res = await api.integration.quoteToSo(payload);
    return res?.data || res;
  },

  async runBiExport(payload = {}) {
    const res = await api.integration.biExport(payload);
    return res?.data || res;
  },
};

export default IntegrationHubService;
