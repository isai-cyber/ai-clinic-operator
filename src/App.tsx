import { useState, useEffect, useRef } from 'react';
import {
  Home,
  Users,
  Calendar,
  FileText,
  Settings as SettingsIcon,
  Search,
  Bell,
  Menu,
  X,
  Activity,
  LogOut,
  User,
  Clock,
  CreditCard,
  BarChart3,
  Bot,
  AlertCircle,
} from 'lucide-react';
import { api } from './lib/api';
import { Dashboard } from './components/Dashboard';
import { Patients } from './components/Patients';
import { Appointments } from './components/Appointments';
import { MedicalRecords } from './components/MedicalRecords';
import { Analytics } from './components/Analytics';
import { AgentChat } from './components/AgentChat';
import { Settings } from './components/Settings';
import { AuthPage } from './components/AuthPage';
import { PricingPage } from './components/PricingPage';
import { useAuth, AuthProvider } from './contexts/AuthContext';

function AppContent() {
  const { user, profile, subscription, loading, needsSubscription, signOut } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('Inicio');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [showPricing, setShowPricing] = useState(false);

  const menuItems = [
    { name: 'Inicio', icon: Home, component: Dashboard },
    { name: 'Pacientes', icon: Users, component: Patients },
    { name: 'Citas', icon: Calendar, component: Appointments },
    { name: 'Historias Clínicas', icon: FileText, component: MedicalRecords },
    { name: 'Analíticas', icon: BarChart3, component: Analytics },
    { name: 'Asistente IA', icon: Bot, component: AgentChat },
    { name: 'Configuración', icon: SettingsIcon, component: Settings },
  ];

  const ActiveComponent = menuItems.find(item => item.name === activeSection)?.component || Dashboard;

  const [notifications, setNotifications] = useState<
    { id: string; type: 'appointment' | 'alert' | 'agent'; title: string; message: string; read_at: string | null; created_at: string }[]
  >([]);
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const unreadCount = notifications.filter((n) => !n.read_at).length;

  useEffect(() => {
    if (!user) return;

    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }

    async function refreshNotifications() {
      try {
        const data = await api.get('/api/notifications');
        setNotifications(data);

        if ('Notification' in window && Notification.permission === 'granted') {
          for (const n of data) {
            if (!n.read_at && !notifiedIdsRef.current.has(n.id)) {
              notifiedIdsRef.current.add(n.id);
              new Notification(n.title, { body: n.message });
            }
          }
        } else {
          for (const n of data) notifiedIdsRef.current.add(n.id);
        }
      } catch (err) {
        console.error('Failed to load notifications:', err);
      }
    }

    refreshNotifications();
    const interval = setInterval(refreshNotifications, 45000);
    return () => clearInterval(interval);
  }, [user]);

  async function markNotificationRead(id: string) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
    try {
      await api.patch(`/api/notifications/${id}/read`);
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  }

  async function markAllNotificationsRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
    try {
      await api.patch('/api/notifications/read-all');
    } catch (err) {
      console.error('Failed to mark all notifications as read:', err);
    }
  }

  const NOTIFICATION_SECTION: Record<'appointment' | 'alert' | 'agent', string> = {
    appointment: 'Citas',
    alert: 'Inicio',
    agent: 'Asistente IA',
  };

  function handleNotificationClick(notification: { id: string; type: 'appointment' | 'alert' | 'agent'; read_at: string | null }) {
    if (!notification.read_at) markNotificationRead(notification.id);
    setActiveSection(NOTIFICATION_SECTION[notification.type]);
    setShowNotifications(false);
  }

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    if (query.trim().length > 0) {
      const mockResults = [
        { type: 'patient', name: 'Buscar en pacientes...', subtitle: 'Ir a Pacientes' },
        { type: 'appointment', name: 'Buscar en citas...', subtitle: 'Ir a Citas' },
        { type: 'record', name: 'Buscar en historias...', subtitle: 'Ir a Historias Clínicas' },
      ].filter(item => item.name.toLowerCase().includes(query.toLowerCase()));
      setSearchResults(mockResults);
      setShowSearchResults(true);
    } else {
      setSearchResults([]);
      setShowSearchResults(false);
    }
  };

  const handleLogout = async () => {
    if (confirm('¿Estás seguro de que deseas cerrar sesión?')) {
      await signOut();
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.notification-panel') && !target.closest('.notification-button')) {
        setShowNotifications(false);
      }
      if (!target.closest('.user-menu-panel') && !target.closest('.user-menu-button')) {
        setShowUserMenu(false);
      }
      if (!target.closest('.search-results') && !target.closest('.search-input')) {
        setShowSearchResults(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-green-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-green-500 rounded-2xl flex items-center justify-center shadow-xl mx-auto mb-4 animate-pulse">
            <Activity className="w-9 h-9 text-white" />
          </div>
          <p className="text-slate-500">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (!subscription || (subscription.plan === 'free' && needsSubscription)) {
    if (!showPricing) {
      return <PricingPage />;
    }
  }

  if (showPricing) {
    return <PricingPage />;
  }

  const displayName = profile?.full_name || user.email || 'Doctor';
  const initials = displayName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  const greetingName = displayName.replace(/^(Dr\.|Dra\.)\s*/i, '');

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-green-50">
      <div className="flex h-screen overflow-hidden">
        <aside className="hidden lg:flex lg:flex-col w-72 bg-white/80 backdrop-blur-lg border-r border-slate-200 shadow-xl">
          <div className="p-6 border-b border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-green-500 rounded-xl flex items-center justify-center shadow-lg">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-800">DrMedicalSoft</h1>
                <p className="text-xs text-slate-500">Pro Edition</p>
              </div>
            </div>
          </div>

          <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.name;
              return (
                <button
                  key={item.name}
                  onClick={() => setActiveSection(item.name)}
                  className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-500 to-green-500 text-white shadow-lg shadow-blue-500/30'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="font-medium">{item.name}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-200">
            <div className={`rounded-xl p-4 mb-3 ${
              subscription?.plan === 'monthly' || subscription?.plan === 'yearly'
                ? 'bg-gradient-to-br from-blue-50 to-green-50'
                : 'bg-gradient-to-br from-amber-50 to-orange-50'
            }`}>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 bg-gradient-to-br from-blue-400 to-green-400 rounded-full flex items-center justify-center text-white font-semibold">
                  {initials}
                </div>
                <div>
                  <p className="font-semibold text-slate-800 text-sm">{displayName}</p>
                  <p className="text-xs text-slate-500">{profile?.specialty || 'Medicina General'}</p>
                </div>
              </div>
              {(subscription?.plan === 'free' || !subscription?.plan) && (
                <button
                  onClick={() => setShowPricing(true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-500 to-green-500 text-white rounded-lg transition-all font-medium text-sm hover:shadow-lg"
                >
                  <CreditCard className="w-4 h-4" />
                  Mejorar Plan
                </button>
              )}
            </div>
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-all font-medium text-sm"
            >
              <LogOut className="w-4 h-4" />
              Cerrar Sesión
            </button>
          </div>
        </aside>

        <div className="flex-1 flex flex-col overflow-hidden">
          <header className="bg-white/80 backdrop-blur-lg border-b border-slate-200 shadow-sm">
            <div className="flex items-center justify-between px-4 lg:px-8 py-4">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                  className="lg:hidden p-2 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                </button>
                <div className="lg:hidden flex items-center gap-2">
                  <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-green-500 rounded-lg flex items-center justify-center">
                    <Activity className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h1 className="text-lg font-bold text-slate-800">DrMedicalSoft</h1>
                    <p className="text-xs text-slate-500">Pro</p>
                  </div>
                </div>
                <div className="hidden lg:block">
                  <h2 className="text-2xl font-bold text-slate-800">{activeSection}</h2>
                  <p className="text-sm text-slate-500">Bienvenido de vuelta, {greetingName}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowMobileSearch(!showMobileSearch)}
                  className="md:hidden p-2.5 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <Search className="w-5 h-5 text-slate-600" />
                </button>
                <div className="hidden md:block relative">
                  <div className="search-input flex items-center bg-slate-100 rounded-xl px-4 py-2.5 gap-2 min-w-[300px]">
                    <Search className="w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Buscar pacientes, citas..."
                      value={searchQuery}
                      onChange={(e) => handleSearch(e.target.value)}
                      onFocus={() => searchQuery && setShowSearchResults(true)}
                      className="bg-transparent border-none outline-none text-sm w-full text-slate-700 placeholder-slate-400"
                    />
                  </div>
                  {showSearchResults && searchResults.length > 0 && (
                    <div className="search-results absolute top-full mt-2 w-full bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-50">
                      {searchResults.map((result, index) => (
                        <button
                          key={index}
                          onClick={() => {
                            setShowSearchResults(false);
                            setSearchQuery('');
                            if (result.type === 'patient') setActiveSection('Pacientes');
                            if (result.type === 'appointment') setActiveSection('Citas');
                            if (result.type === 'record') setActiveSection('Historias Clínicas');
                          }}
                          className="w-full px-4 py-3 hover:bg-slate-50 transition-colors text-left flex items-center gap-3"
                        >
                          <div className="w-10 h-10 bg-gradient-to-br from-blue-100 to-green-100 rounded-lg flex items-center justify-center">
                            {result.type === 'patient' && <User className="w-5 h-5 text-blue-600" />}
                            {result.type === 'appointment' && <Calendar className="w-5 h-5 text-green-600" />}
                            {result.type === 'record' && <FileText className="w-5 h-5 text-purple-600" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-slate-800 text-sm">{result.name}</p>
                            <p className="text-xs text-slate-500">{result.subtitle}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative">
                  <button
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="notification-button relative p-2.5 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    <Bell className="w-5 h-5 text-slate-600" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>
                  {showNotifications && (
                    <div className="notification-panel absolute right-0 top-full mt-2 w-80 bg-white rounded-xl shadow-lg border border-slate-200 z-50">
                      <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                        <h3 className="font-bold text-slate-800">Notificaciones</h3>
                        {unreadCount > 0 && (
                          <button
                            onClick={markAllNotificationsRead}
                            className="text-xs font-medium text-blue-600 hover:text-blue-700"
                          >
                            Marcar todas como leídas
                          </button>
                        )}
                      </div>
                      <div className="max-h-96 overflow-y-auto">
                        {notifications.length === 0 && (
                          <p className="text-sm text-slate-400 text-center py-8">Sin notificaciones</p>
                        )}
                        {notifications.map((notification) => {
                          const Icon =
                            notification.type === 'appointment' ? Calendar : notification.type === 'agent' ? Bot : AlertCircle;
                          const color =
                            notification.type === 'appointment'
                              ? 'bg-blue-100 text-blue-600'
                              : notification.type === 'agent'
                              ? 'bg-purple-100 text-purple-600'
                              : 'bg-amber-100 text-amber-600';
                          return (
                            <div
                              key={notification.id}
                              onClick={() => handleNotificationClick(notification)}
                              className={`p-4 border-b border-slate-100 hover:bg-slate-50 transition-colors cursor-pointer ${
                                !notification.read_at ? 'bg-blue-50/50' : ''
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <div className={`${color} w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0`}>
                                  <Icon className="w-5 h-5" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between mb-1">
                                    <p className="font-semibold text-slate-800 text-sm">{notification.title}</p>
                                    {!notification.read_at && <span className="w-2 h-2 bg-blue-500 rounded-full flex-shrink-0" />}
                                  </div>
                                  <p className="text-sm text-slate-600 mb-1">{notification.message}</p>
                                  <div className="flex items-center gap-1 text-xs text-slate-500">
                                    <Clock className="w-3 h-3" />
                                    {new Date(notification.created_at).toLocaleString('es-ES', {
                                      day: 'numeric',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
                <div className="relative hidden lg:block">
                  <button
                    onClick={() => setShowUserMenu(!showUserMenu)}
                    className="user-menu-button flex items-center gap-2 p-2 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    <div className="w-9 h-9 bg-gradient-to-br from-blue-400 to-green-400 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                      {initials}
                    </div>
                  </button>
                  {showUserMenu && (
                    <div className="user-menu-panel absolute right-0 top-full mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-200 z-50">
                      <div className="p-3 border-b border-slate-200">
                        <p className="font-semibold text-slate-800">{displayName}</p>
                        <p className="text-xs text-slate-500">{profile?.specialty || 'Medicina General'}</p>
                      </div>
                      <div className="py-2">
                        <button
                          onClick={() => {
                            setActiveSection('Configuración');
                            setShowUserMenu(false);
                          }}
                          className="w-full px-4 py-2.5 hover:bg-slate-50 transition-colors text-left flex items-center gap-3 text-slate-700"
                        >
                          <User className="w-4 h-4" />
                          <span className="text-sm">Mi Perfil</span>
                        </button>
                        <button
                          onClick={() => {
                            setShowPricing(true);
                            setShowUserMenu(false);
                          }}
                          className="w-full px-4 py-2.5 hover:bg-slate-50 transition-colors text-left flex items-center gap-3 text-slate-700"
                        >
                          <CreditCard className="w-4 h-4" />
                          <span className="text-sm">Suscripción</span>
                        </button>
                      </div>
                      <div className="p-2 border-t border-slate-200">
                        <button
                          onClick={() => {
                            setShowUserMenu(false);
                            handleLogout();
                          }}
                          className="w-full px-4 py-2.5 hover:bg-red-50 text-red-600 rounded-lg transition-colors text-left flex items-center gap-3 font-medium"
                        >
                          <LogOut className="w-4 h-4" />
                          <span className="text-sm">Cerrar Sesión</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </header>

          {showMobileSearch && (
            <div className="md:hidden bg-white border-b border-slate-200 p-4">
              <div className="relative">
                <div className="flex items-center bg-slate-100 rounded-xl px-4 py-2.5 gap-2">
                  <Search className="w-5 h-5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar pacientes, citas..."
                    value={searchQuery}
                    onChange={(e) => handleSearch(e.target.value)}
                    autoFocus
                    className="bg-transparent border-none outline-none text-sm w-full text-slate-700 placeholder-slate-400"
                  />
                  <button
                    onClick={() => { setShowMobileSearch(false); setSearchQuery(''); setShowSearchResults(false); }}
                    className="p-1 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4 text-slate-600" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {isMobileMenuOpen && (
            <div className="lg:hidden bg-white border-b border-slate-200 p-4 space-y-2">
              {menuItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.name;
                return (
                  <button
                    key={item.name}
                    onClick={() => { setActiveSection(item.name); setIsMobileMenuOpen(false); }}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-blue-500 to-green-500 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="font-medium">{item.name}</span>
                  </button>
                );
              })}
              <button
                onClick={() => { setIsMobileMenuOpen(false); setShowPricing(true); }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-gradient-to-r from-blue-500 to-green-500 text-white hover:shadow-lg transition-all"
              >
                <CreditCard className="w-5 h-5" />
                <span className="font-medium">Suscripción</span>
              </button>
              <button
                onClick={() => { setIsMobileMenuOpen(false); handleLogout(); }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 transition-all"
              >
                <LogOut className="w-5 h-5" />
                <span className="font-medium">Cerrar Sesión</span>
              </button>
            </div>
          )}

          <main className="flex-1 overflow-y-auto p-4 lg:p-8">
            <ActiveComponent />
          </main>

          <nav className="lg:hidden bg-white border-t border-slate-200 px-2 py-3 shadow-lg">
            <div className="flex items-center justify-around">
              {[
                { name: 'Inicio', icon: Home },
                { name: 'Pacientes', icon: Users },
                { name: 'Citas', icon: Calendar },
                { name: 'Configuración', icon: SettingsIcon },
              ].map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.name;
                return (
                  <button
                    key={item.name}
                    onClick={() => setActiveSection(item.name)}
                    className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all ${
                      isActive ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  >
                    <Icon className={`w-6 h-6 ${isActive ? 'scale-110' : ''} transition-transform`} />
                    <span className="text-xs font-medium">{item.name}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </div>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
