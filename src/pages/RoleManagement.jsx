import { useState, useEffect } from 'react';
import { RoleService } from '../services/RoleService';
import { AuditService } from '../services/AuditService';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import { Shield, Save, CheckCircle2, Info } from 'lucide-react';

export default function RoleManagement() {
    const { user } = useAuth();
    const { language } = useLanguage();
    const [roles, setRoles] = useState([]);
    const [notification, setNotification] = useState('');
    const [dirty, setDirty] = useState(false);

    useEffect(() => {
        RoleService.getRoles().then(setRoles);
    }, []);

    const handleToggle = (roleId, permissionKey) => {
        setDirty(true);
        setRoles(prevRoles => prevRoles.map(role => {
            if (role.id === roleId) {
                return {
                    ...role,
                    permissions: {
                        ...role.permissions,
                        [permissionKey]: !role.permissions[permissionKey]
                    }
                };
            }
            return role;
        }));
    };

    const handleSave = async () => {
        await RoleService.saveRoles(roles);
        setDirty(false);
        AuditService.logAction(
            user?.name || 'Unknown',
            'UPDATE_ROLES',
            'System Roles',
            'Updated role permissions'
        );
        setNotification(t('roles.updated', {}, language));
        setTimeout(() => setNotification(''), 3000);
    };

    const permissionKeys = [
        'canViewRFQ', 'canEditRFQ', 'canDeleteRFQ', 'canViewBOM', 'canManageBOM',
        'canManageUsers', 'canManageRoles', 'canAccessAuditLog', 'canViewMaterials',
        'canEditMaterials', 'canViewPrices', 'canApproveLevel1', 'canApproveLevel2',
        'canApproveLevel3', 'canFinalizeApproval', 'canRejectRFQ'
    ];

    return (
        <div className="animate-fade-in">
            <header style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <Shield size={24} color="var(--accent)" /> {t('roles.title', {}, language)}
                    </h1>
                    <p style={{ color: 'var(--text-secondary)' }}>{t('roles.subtitle', {}, language)}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                {dirty && (
                    <span role="status" style={{ fontSize: '0.85rem', color: 'var(--warning, #d97706)', fontWeight: 600 }}>
                        {t('roles.unsavedChanges', {}, language)}
                    </span>
                )}
                <button
                    onClick={handleSave}
                    className="btn-primary"
                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.5rem' }}
                >
                    <Save size={18} /> {t('roles.saveSettings', {}, language)}
                </button>
                </div>
            </header>

            {notification && (
                <div style={{
                    background: 'var(--success-bg)',
                    border: '1px solid rgba(22, 163, 74, 0.15)',
                    color: 'var(--success)',
                    padding: '1rem',
                    borderRadius: 'var(--radius)',
                    marginBottom: '1.5rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                }}>
                    <CheckCircle2 size={18} />
                    <span>{notification}</span>
                </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))', gap: '2rem' }}>
                {roles.map(role => (
                    <div key={role.id} className="glass-card" style={{ padding: '2rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem', paddingBottom: '1rem', borderBottom: '1px solid var(--glass-border)' }}>
                            <div style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '10px',
                                background: role.id === 'admin' ? 'linear-gradient(135deg, var(--accent), var(--accent-light))' : 'var(--secondary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: role.id === 'admin' ? 'white' : 'var(--text-secondary)'
                            }}>
                                <Shield size={20} />
                            </div>
                            <div>
                                <h3 style={{ fontSize: '1.25rem', fontWeight: '700' }}>{role.name}</h3>
                                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('roles.roleId', {}, language)}: {role.id}</p>
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {permissionKeys.map((permissionKey) => (
                                <div
                                    key={permissionKey}
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        padding: '0.5rem 0',
                                        opacity: role.id === 'admin' ? 0.7 : 1 // Admin permissions subtle visual difference
                                    }}
                                >
                                    <span id={`perm-${role.id}-${permissionKey}`} style={{ fontSize: '0.9rem', color: 'var(--text-primary)', fontWeight: '500' }}>
                                        {t(`roles.permissions.${permissionKey}`, {}, language)}
                                    </span>
                                    <PermissionToggle
                                        active={!!role.permissions?.[permissionKey]}
                                        disabled={role.id === 'admin'} // Admin permissions are locked
                                        labelledBy={`perm-${role.id}-${permissionKey}`}
                                        lockedReason={role.id === 'admin' ? t('roles.adminNotice', {}, language) : undefined}
                                        onClick={() => handleToggle(role.id, permissionKey)}
                                    />
                                </div>
                            ))}
                        </div>

                        {role.id === 'admin' && (
                            <div style={{
                                marginTop: '1.5rem',
                                padding: '1rem',
                                background: 'var(--accent-subtle)',
                                borderRadius: 'var(--radius-sm)',
                                display: 'flex',
                                gap: '0.75rem',
                                alignItems: 'flex-start'
                            }}>
                                <Info size={16} color="var(--accent)" style={{ marginTop: '0.1rem' }} />
                                <p style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: '500', lineHeight: '1.4' }}>
                                    {t('roles.adminNotice', {}, language)}
                                </p>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

// Native <button role="switch">: focusable, Space/Enter toggle, state exposed to screen readers.
function PermissionToggle({ active, disabled, onClick, labelledBy, lockedReason }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={active}
            aria-labelledby={labelledBy}
            disabled={disabled}
            title={disabled ? lockedReason : undefined}
            onClick={disabled ? undefined : onClick}
            style={{
                border: 'none',
                padding: 0,
                flexShrink: 0,
                width: '44px',
                height: '24px',
                background: active ? 'var(--accent)' : 'var(--text-muted)',
                borderRadius: '100px',
                position: 'relative',
                cursor: disabled ? 'not-allowed' : 'pointer',
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                opacity: disabled ? 0.6 : 1,
                boxShadow: active ? '0 0 10px var(--accent-glow)' : 'none'
            }}
        >
            <div style={{
                width: '18px',
                height: '18px',
                background: 'white',
                borderRadius: '50%',
                position: 'absolute',
                top: '3px',
                left: active ? '23px' : '3px',
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }} />
        </button>
    );
}
