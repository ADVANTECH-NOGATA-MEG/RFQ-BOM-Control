import { api } from './api';

export const QuoteGovernanceService = {
  async secureExportWatermark(payload = {}) {
    const res = await api.quote.secureExportWatermark(payload);
    return res?.data || res;
  },

  async retentionPolicyCheck(payload = {}) {
    const res = await api.quote.retentionPolicyCheck(payload);
    return res?.data || res;
  },

  async customerViewRules(payload = {}) {
    const res = await api.quote.customerViewRules(payload);
    return res?.data || res;
  },
};

export default QuoteGovernanceService;
