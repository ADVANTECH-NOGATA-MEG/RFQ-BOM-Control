import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Lock, User, Layout } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';

export default function Login() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const { user, login } = useAuth();
    const { language } = useLanguage();
    const navigate = useNavigate();

    // Redirect if already logged in
    useEffect(() => {
        if (user) {
            navigate('/overview');
        }
    }, [user, navigate]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (loading) return;

        console.log('[Login] Attempting sign-in for:', username);
        setLoading(true);
        setError('');
        try {
            const success = await login(username.trim(), password.trim());
            if (success) {
                console.log('[Login] Sign-in successful, navigating to /overview');
                navigate('/overview');
            } else {
                console.warn('[Login] Sign-in failed: Invalid credentials');
                setError(t('auth.invalidCredentials', {}, language));
            }
        } catch (err) {
            console.error('[Login] Unexpected error during submit:', err);
            setError(t('auth.loginError', { message: err.message || t('auth.unknownError', {}, language) }, language));
        } finally {
            setLoading(false);
        }
    };


    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100vh',
            padding: '1rem'
        }}>
            <div className="glass-card animate-fade-in login-card" style={{
                width: '100%',
                maxWidth: '420px',
                textAlign: 'center',
                background: 'rgba(255,255,255,0.88)',
                boxShadow: '0 10px 50px -12px rgba(79, 70, 229, 0.12), 0 4px 24px rgba(0,0,0,0.04)',
            }}>
                <div style={{
                    background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-light) 100%)',
                    width: '64px',
                    height: '64px',
                    borderRadius: '18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 1.5rem',
                    boxShadow: '0 8px 20px var(--accent-glow)'
                }}>
                    <Layout color="white" size={30} />
                </div>

                <h1 style={{ marginBottom: '0.35rem', fontSize: '1.75rem', fontWeight: '700' }}>{t('auth.title', {}, language)}</h1>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem', fontSize: '0.9rem' }}>{t('auth.subtitle', {}, language)}</p>

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div style={{ position: 'relative' }}>
                        <User style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={18} />
                        <input
                            type="text"
                            placeholder={t('auth.email', {}, language)}
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            style={{ width: '100%', paddingLeft: '2.75rem', background: 'var(--secondary)' }}
                            required
                        />
                    </div>

                    <div style={{ position: 'relative' }}>
                        <Lock style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={18} />
                        <input
                            type="password"
                            placeholder={t('auth.password', {}, language)}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            style={{ width: '100%', paddingLeft: '2.75rem', background: 'var(--secondary)' }}
                            required
                        />
                    </div>

                    {error && <p style={{ color: 'var(--danger)', fontSize: '0.875rem' }}>{error}</p>}

                    <button
                        type="submit"
                        className="btn-primary"
                        style={{ marginTop: '0.5rem', padding: '0.85rem' }}
                        disabled={loading}
                    >
                        {loading ? t('auth.signingIn', {}, language) : t('auth.signIn', {}, language)}
                    </button>
                </form>
            </div>
        </div>
    );
}
