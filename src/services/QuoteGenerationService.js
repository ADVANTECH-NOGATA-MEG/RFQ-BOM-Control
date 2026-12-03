import { api } from './api';

export const QuoteGenerationService = {
  async previewQuote(payload = {}) {
    const res = await api.quote.preview(payload);
    return res?.data || res;
  },

  async checkValidity(payload = {}) {
    const res = await api.quote.validityCheck(payload);
    return res?.data || res;
  },

  async checkApprovalLock(payload = {}) {
    const res = await api.quote.approvalLockCheck(payload);
    return res?.data || res;
  },
};

export default QuoteGenerationService;
