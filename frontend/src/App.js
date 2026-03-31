import { BrowserRouter, Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Toaster } from 'sonner';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import LeadsPage from './pages/LeadsPage';
import IndexTBPage from './pages/IndexTBPage';
import WhatsAppPage from './pages/WhatsAppPage';
import IntegrationsPage from './pages/IntegrationsPage';
import SettingsPage from './pages/SettingsPage';
import { LayoutDashboard, Target, Settings, LogOut, Warehouse, Loader2, Globe, MessageSquare, Link2 } from 'lucide-react';
import './App.css';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <Loader2 className="w-6 h-6 animate-spin text-[#A3A3A3]" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/indextb', icon: Globe, label: 'IndexTB' },
    { to: '/whatsapp', icon: MessageSquare, label: 'WhatsApp' },
    { to: '/leads', icon: Target, label: 'Leads' },
    { to: '/integrations', icon: Link2, label: 'Integrations' },
    { to: '/settings', icon: Settings, label: 'Settings' },
  ];

  return (
    <div className="min-h-screen bg-white">
      <header className="bg-white/80 backdrop-blur-xl border-b border-[#E5E5E5] sticky top-0 z-50" data-testid="app-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-black flex items-center justify-center">
              <Warehouse className="w-3.5 h-3.5 text-white" strokeWidth={1.5} />
            </div>
            <span className="text-sm font-bold tracking-tight hidden md:block" style={{ fontFamily: 'Manrope' }}>
              Real Estate Signal Intelligence
            </span>
          </div>

          <nav className="flex items-center gap-0.5" data-testid="main-nav">
            {navItems.map(({ to, icon: Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                data-testid={`nav-${label.toLowerCase()}`}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isActive ? 'text-black' : 'text-[#A3A3A3] hover:text-[#525252]'
                  }`
                }
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span className="hidden lg:inline">{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <span className="text-[10px] text-[#A3A3A3] hidden md:block">{user?.email}</span>
            <button
              data-testid="logout-btn"
              onClick={handleLogout}
              className="flex items-center gap-1 text-xs text-[#A3A3A3] hover:text-black transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/indextb" element={<IndexTBPage />} />
          <Route path="/whatsapp" element={<WhatsAppPage />} />
          <Route path="/leads" element={<LeadsPage />} />
          <Route path="/integrations" element={<IntegrationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster
          position="top-right"
          toastOptions={{
            style: { borderRadius: '0', border: '1px solid #E5E5E5', fontFamily: 'Inter' },
          }}
        />
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

function LoginRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <Loader2 className="w-6 h-6 animate-spin text-[#A3A3A3]" />
      </div>
    );
  }
  if (user) return <Navigate to="/" replace />;
  return <LoginPage />;
}

export default App;
