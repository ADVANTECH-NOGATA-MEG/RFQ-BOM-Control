import { api } from './api';

export const ComplianceReportingService = {
  async getSummary() {
    const res = await api.compliance.summary();
    return res?.data || res;
  },

  async getInternalControlReport() {
    const res = await api.compliance.internalControlReport();
    return res?.data || res;
  },
};

export default ComplianceReportingService;
