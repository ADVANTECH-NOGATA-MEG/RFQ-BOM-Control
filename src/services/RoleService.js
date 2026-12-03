import { api } from './api.js';

const DEFAULT_ROLES = [
  { id: 'admin', name: 'Admin', permissions: { canEditRFQ: true, canDeleteRFQ: true, canManageUsers: true, canManageRoles: true, canAccessAuditLog: true, canViewMaterials: true, canEditMaterials: true, canManageBOM: true, canViewRFQ: true, canViewBOM: true, canViewPrices: true, canApproveLevel1: true, canApproveLevel2: true, canApproveLevel3: true, canFinalizeApproval: true, canRejectRFQ: true } },
  { id: 'viewer', name: 'Viewer', permissions: { canEditRFQ: false, canDeleteRFQ: false, canManageUsers: false, canManageRoles: false, canAccessAuditLog: false, canViewMaterials: true, canEditMaterials: false, canManageBOM: false, canViewRFQ: true, canViewBOM: true, canViewPrices: false, canApproveLevel1: false, canApproveLevel2: false, canApproveLevel3: false, canFinalizeApproval: false, canRejectRFQ: false } }
];

export const RoleService = {
  getRoles: async () => {
    try {
      const res = await api.get('/api/roles');
      return res?.data?.length ? res.data : DEFAULT_ROLES;
    } catch {
      return DEFAULT_ROLES;
    }
  },

  saveRoles: async (roles) => {
    try {
      for (const role of roles) await api.post('/api/roles', role);
      return { success: true };
    } catch (e) {
      return { success: false, message: e.message };
    }
  },

  getRolePermissions: async (roleId) => {
    const fallback = DEFAULT_ROLES.find((r) => r.id === 'viewer')?.permissions || {};
    if (!roleId) return fallback;
    const roles = await RoleService.getRoles();
    const role = roles.find((r) => r.id === roleId);
    const def = DEFAULT_ROLES.find((r) => r.id === roleId) || DEFAULT_ROLES.find((r) => r.id === 'viewer');
    return { ...(def?.permissions || {}), ...(role?.permissions || {}) };
  }
};
