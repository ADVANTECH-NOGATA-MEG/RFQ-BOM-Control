import { Component, Suspense, lazy, useCallback } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useLanguage } from './context/LanguageContext';
import { t } from './i18n/translator';
import { useSseSync } from './hooks/useSseSync';
import './index.css';

// Lazy load components to isolate potential module-level evaluation errors
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const OverviewDashboard = lazy(() => import('./pages/OverviewDashboard'));
const QuotationManagement = lazy(() => import('./pages/QuotationManagement'));
const Materials = lazy(() => import('./pages/Materials'));
const BOMManagement = lazy(() => import('./pages/BOMManagement'));
const AuditLog = lazy(() => import('./pages/AuditLog'));
const UserManagement = lazy(() => import('./pages/UserManagement'));
const RoleManagement = lazy(() => import('./pages/RoleManagement'));
const DatabaseControl = lazy(() => import('./pages/DatabaseControl'));

function translateWithFallback(key, fallbackText, language, params) {
  const translated = t(key, params, language);
  return translated === key ? fallbackText : translated;
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, info) {
    console.error("[RFQ] ErrorBoundary caught error:", error, info);
  }
  render() {
    if (this.state.hasError) {
      const clearSessionOnly = () => {
        try {
          localStorage.removeItem('rfq_session');
        } catch {
          // no-op
        }
        window.location.reload();
      };
      return (
        <div style={{ padding: '2rem', textAlign: 'center', background: '#fff' }}>
          <h1 style={{ color: '#dc2626' }}>{this.props.errorTitle}</h1>
          <p style={{ color: '#4b5563' }}>{this.state.error?.toString()}</p>
          <button onClick={clearSessionOnly}
            style={{ padding: '0.5rem 1rem', background: '#4f46e5', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
            {this.props.errorAction}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const LoadingFallback = ({ text }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--primary)' }}>
    <div style={{ textAlign: 'center' }}>
      <div className="animate-spin" style={{ width: '40px', height: '40px', border: '4px solid var(--accent)', borderTopColor: 'transparent', borderRadius: '50%', margin: '0 auto 1rem' }}></div>
      <p style={{ fontWeight: '600', color: 'var(--text-secondary)' }}>{text}</p>
    </div>
  </div>
);

const ProtectedRoute = ({ children, adminOnly = false }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (adminOnly && user.role !== 'admin') return <Navigate to="/overview" />;
  return children;
};

function App() {
  console.log('[RFQ] App mounting functional body...');
  const { language } = useLanguage();
  const loadingText = t('common.loading', {}, language);
  const errorTitle = translateWithFallback('app.error.title', 'Application Error', language);
  const errorAction = translateWithFallback('app.error.clearSessionReload', 'Clear Session & Reload', language);

  const handleSseEvent = useCallback((event) => {
    // Trigger a refetch for the affected collection.
    switch (event.collection) {
      case 'rfqs':      /* TODO: call your rfqs refetch here */; break;
      case 'boms':      /* TODO: call your boms refetch here */; break;
      case 'materials': /* TODO: call your materials refetch here */; break;
      case 'audit':     /* TODO: call your audit refetch here */; break;
      case 'users':     /* TODO: call your users refetch here */; break;
      case 'roles':     /* TODO: call your roles refetch here */; break;
      default: break;
    }
  }, []);

  useSseSync(handleSseEvent);

  return (
    <ErrorBoundary errorTitle={errorTitle} errorAction={errorAction}>
      <AuthProvider>
        <HashRouter>
          <Suspense fallback={<LoadingFallback text={loadingText} />}>
            <Routes>
              <Route path="/login" element={<Login />} />

              <Route
                path="/overview"
                element={
                  <ProtectedRoute>
                    <Dashboard content={<OverviewDashboard />} />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/quotations"
                element={
                  <ProtectedRoute>
                    <Dashboard content={<QuotationManagement />} />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/materials"
                element={
                  <ProtectedRoute>
                    <Dashboard content={<Materials />} />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bom"
                element={
                  <ProtectedRoute>
                    <Dashboard content={<BOMManagement />} />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/audit"
                element={
                  <ProtectedRoute>
                    <Dashboard content={<AuditLog />} />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/users"
                element={
                  <ProtectedRoute adminOnly>
                    <Dashboard content={<UserManagement />} />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/roles"
                element={
                  <ProtectedRoute adminOnly>
                    <Dashboard content={<RoleManagement />} />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/db-control"
                element={
                  <ProtectedRoute adminOnly>
                    <Dashboard content={<DatabaseControl />} />
                  </ProtectedRoute>
                }
              />
              <Route path="/" element={<Navigate to="/overview" />} />
              <Route path="*" element={<Navigate to="/overview" replace />} />
            </Routes>
          </Suspense>
        </HashRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
