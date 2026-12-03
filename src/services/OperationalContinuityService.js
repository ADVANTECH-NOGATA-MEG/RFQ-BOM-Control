import { api } from './api';

export const OperationalContinuityService = {
  async getBackupStatus() {
    const res = await api.backup.status();
    return res?.data || res;
  },

  async triggerBackup() {
    const res = await api.backup.trigger();
    return res?.data || res;
  },
};

export default OperationalContinuityService;
