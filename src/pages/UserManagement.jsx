import { useState, useEffect } from 'react';
import { UserService } from '../services/UserService';
import { AuditService } from '../services/AuditService';
import { RoleService } from '../services/RoleService';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import { Users, Plus, Edit3, Trash2, AlertCircle, Shield, User as UserIcon, X } from 'lucide-react';

export default function UserManagement() {
    const { user: currentUser, setUser } = useAuth();
    const { language } = useLanguage();
    const [users, setUsers] = useState([]);
    const [showModal, setShowModal] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [form, setForm] = useState({ name: '', username: '', email: '', password: '', role: 'user' });
    const [roles, setRoles] = useState([]);
    const [error, setError] = useState('');
    const [notification, setNotification] = useState('');
    const [deleteTarget, setDeleteTarget] = useState(null);

    useEffect(() => {
        UserService.getUsers().then(setUsers);
        RoleService.getRoles().then(setRoles);
    }, []);

    const openAdd = () => {
        setEditingUser(null);
        setForm({ name: '', username: '', email: '', password: '', role: 'user' });
        setError('');
        setShowModal(true);
    };

    const openEdit = (u) => {
        setEditingUser(u);
        setForm({ name: u.name, username: u.username, email: u.email || '', password: '', role: u.role });
        setError('');
        setShowModal(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.name || !form.username) { setError(t('users.errors.nameUsernameRequired', {}, language)); return; }

        if (editingUser) {
            const updates = { name: form.name, username: form.username, email: form.email, role: form.role };
            if (form.password) updates.password = form.password;
            const result = await UserService.updateUser(editingUser.id, updates);
            if (!result.success) { setError(result.message); return; }

            // Sync session if updating self
            if (editingUser.id === currentUser.id) {
                const permissions = await RoleService.getRolePermissions(form.role);
                const updatedSession = { ...currentUser, ...updates, permissions };
                localStorage.setItem('rfq_session', JSON.stringify(updatedSession));
                setUser(updatedSession);
            }

            AuditService.logAction(currentUser.name, 'UPDATE_USER', form.username, `Updated user: ${form.name} (Email: ${form.email})`);
            setNotification(t('users.notifications.updated', { name: form.name }, language));
        } else {
            if (!form.password) { setError(t('users.errors.passwordRequired', {}, language)); return; }
            const result = await UserService.addUser(form);
            if (!result.success) { setError(result.message); return; }
            AuditService.logAction(currentUser.name, 'CREATE_USER', form.username, `Created user: ${form.name} (${form.role}, Email: ${form.email})`);
            setNotification(t('users.notifications.created', { name: form.name }, language));
        }

        UserService.getUsers().then(setUsers);
        setShowModal(false);
        setTimeout(() => setNotification(''), 3000);
    };

    const confirmDelete = async () => {
        if (deleteTarget) {
            if (deleteTarget.id === currentUser.id) {
                setError(t('users.errors.cannotDeleteSelf', {}, language));
                setDeleteTarget(null);
                return;
            }
            await UserService.deleteUser(deleteTarget.id);
            AuditService.logAction(currentUser.name, 'DELETE_USER', deleteTarget.username, `Deleted user: ${deleteTarget.name}`);
            UserService.getUsers().then(setUsers);
            setDeleteTarget(null);
            setNotification(t('users.notifications.removed', { name: deleteTarget.name }, language));
            setTimeout(() => setNotification(''), 3000);
        }
    };

    return (
        <div>
            <header style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <Users size={24} color="var(--accent)" /> {t('users.title', {}, language)}
                    </h1>
                    <p style={{ color: 'var(--text-secondary)' }}>{t('users.subtitle', {}, language)}</p>
                </div>
                <button onClick={openAdd} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Plus size={18} /> {t('users.addUser', {}, language)}
                </button>
            </header>

            {/* User Indicators */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: 'var(--accent-subtle)', color: 'var(--accent)', padding: '0.6rem', borderRadius: '10px', display: 'flex' }}>
                        <Users size={20} />
                    </div>
                    <div>
                        <p style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>{users.length}</p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '0.15rem' }}>{t('users.totalUsers', {}, language)}</p>
                    </div>
                </div>
                <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: 'rgba(139, 92, 246, 0.1)', color: '#8b5cf6', padding: '0.6rem', borderRadius: '10px', display: 'flex' }}>
                        <Shield size={20} />
                    </div>
                    <div>
                        <p style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>{users.filter(u => u.role === 'admin').length}</p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '0.15rem' }}>{t('users.administrators', {}, language)}</p>
                    </div>
                </div>
                <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', padding: '0.6rem', borderRadius: '10px', display: 'flex' }}>
                        <UserIcon size={20} />
                    </div>
                    <div>
                        <p style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>{users.filter(u => u.role !== 'admin').length}</p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '0.15rem' }}>{t('users.standardUsers', {}, language)}</p>
                    </div>
                </div>
            </div>

            {notification && (
                <div style={{ background: 'rgba(34, 197, 94, 0.1)', border: '1px solid rgba(34, 197, 94, 0.2)', color: '#22c55e', padding: '1rem', borderRadius: 'var(--radius)', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span>{notification}</span>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {deleteTarget && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.3)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }} onClick={() => setDeleteTarget(null)}>
                    <div className="glass-card" style={{ padding: '2rem', maxWidth: '420px', width: '90%', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                        <AlertCircle size={48} color="#ef4444" style={{ marginBottom: '1rem' }} />
                        <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>{t('users.deleteUser', {}, language)}</h3>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                            {t('users.confirmDelete', { name: deleteTarget.name }, language)}
                        </p>
                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                            <button onClick={() => setDeleteTarget(null)} className="btn-secondary" style={{ padding: '0.6rem 1.5rem' }}>{t('common.cancel', {}, language)}</button>
                            <button onClick={confirmDelete} style={{ padding: '0.6rem 1.5rem', background: '#ef4444', color: 'white', borderRadius: 'var(--radius)', fontWeight: '600', border: 'none', cursor: 'pointer' }}>{t('common.delete', {}, language)}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add/Edit Drawer */}
            {showModal && (
                <div className="drawer-overlay" onClick={() => setShowModal(false)}>
                    <div className="drawer-content" style={{ padding: '2.5rem', maxWidth: '75%', maxHeight: '100dvh' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2.5rem' }}>
                            <h2 style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                                {editingUser ? t('users.editUserProfile', {}, language) : t('users.createNewUser', {}, language)}
                            </h2>
                            <button onClick={() => setShowModal(false)} style={{ background: 'var(--secondary)', border: '1px solid var(--glass-border)', padding: '0.5rem', borderRadius: '50%', color: 'var(--text-secondary)' }}><X size={20} /></button>
                        </div>

                        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', flex: 1 }}>
                            <div className="glass-card" style={{ padding: '2rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                                <div>
                                    <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '0.5rem', display: 'block' }}>{t('users.fullName', {}, language)}</label>
                                    <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ width: '100%', background: 'white' }} required />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '0.5rem', display: 'block' }}>{t('users.username', {}, language)}</label>
                                    <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} style={{ width: '100%', background: 'white' }} required />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '0.5rem', display: 'block' }}>{t('users.emailAddress', {}, language)}</label>
                                    <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ width: '100%', background: 'white' }} />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '0.5rem', display: 'block' }}>
                                        {t('users.accountPassword', {}, language)} {editingUser && <span style={{ fontWeight: '400', color: 'var(--text-muted)' }}>({t('users.leaveBlankToKeepCurrent', {}, language)})</span>}
                                    </label>
                                    <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} style={{ width: '100%', background: 'white' }} {...(!editingUser ? { required: true } : {})} />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '0.5rem', display: 'block' }}>{t('users.systemRole', {}, language)}</label>
                                    <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} style={{ width: '100%', background: 'white', border: '1.5px solid var(--glass-border)', borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', padding: '0.7rem 1rem' }}>
                                        {roles.map(role => (
                                            <option key={role.id} value={role.id}>{role.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {error && <p style={{ color: '#ef4444', fontSize: '0.875rem', margin: 0 }}>{error}</p>}

                            <div style={{ position: 'sticky', bottom: 0, background: 'var(--primary)', padding: '1.5rem 0', borderTop: '1px solid var(--glass-border)', marginTop: 'auto' }}>
                                <button type="submit" className="btn-primary" style={{ width: '100%', padding: '1rem' }}>
                                    {editingUser ? t('users.saveChanges', {}, language) : t('users.createUserAccount', {}, language)}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <div className="glass-card" style={{ overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                        <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)' }}>
                            <th style={{ padding: '1rem', textAlign: 'left' }}>{t('users.columns.user', {}, language)}</th>
                            <th style={{ padding: '1rem', textAlign: 'left' }}>{t('users.columns.username', {}, language)}</th>
                            <th style={{ padding: '1rem', textAlign: 'left' }}>{t('users.columns.email', {}, language)}</th>
                            <th style={{ padding: '1rem', textAlign: 'left' }}>{t('users.columns.role', {}, language)}</th>
                            <th style={{ padding: '1rem', textAlign: 'left' }}>{t('users.columns.created', {}, language)}</th>
                            <th style={{ padding: '1rem', textAlign: 'center' }}>{t('users.columns.actions', {}, language)}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {users.map(u => (
                            <tr key={u.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                                <td style={{ padding: '1rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                        <div style={{ width: 32, height: 32, borderRadius: '50%', background: u.role === 'admin' ? 'linear-gradient(135deg, var(--accent), var(--accent-light))' : 'linear-gradient(135deg, #94a3b8, #64748b)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 'bold', color: 'white' }}>
                                            {u.name.charAt(0)}
                                        </div>
                                        <span style={{ fontWeight: '500' }}>{u.name}</span>
                                    </div>
                                </td>
                                <td style={{ padding: '1rem', color: 'var(--text-secondary)' }}>{u.username}</td>
                                <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{u.email || '—'}</td>
                                <td style={{ padding: '1rem' }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.15rem 0.6rem', borderRadius: '100px', fontSize: '0.75rem', fontWeight: '600', background: u.role === 'admin' ? 'var(--accent-subtle)' : 'rgba(100, 116, 139, 0.1)', color: u.role === 'admin' ? 'var(--accent)' : 'var(--text-secondary)' }}>
                                        <Shield size={12} /> {u.role}
                                    </span>
                                </td>
                                <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{new Date(u.created_at || u.createdAt).toLocaleDateString()}</td>
                                <td style={{ padding: '1rem', textAlign: 'center' }}>
                                    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                        <button onClick={() => openEdit(u)} style={{ background: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent)', padding: '0.4rem', borderRadius: '8px' }}><Edit3 size={16} /></button>
                                        <button onClick={() => setDeleteTarget(u)} style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', padding: '0.4rem', borderRadius: '8px' }}><Trash2 size={16} /></button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
