import { useState, useEffect, useRef, type ComponentType } from 'react';
import {
  Home,
  Users,
  CalendarDays,
  FileText,
  Settings as SettingsIcon,
  Search,
  Bell,
  LogOut,
  User,
  Clock,
  CreditCard,
  BarChart3,
  Sparkles,
  AlertCircle,
  UsersRound,
  Crown,
  ChevronDown,
  Check,
  Plus,
  Building2,
  ArrowUpRight,
  Mail,
} from 'lucide-react';
import { api } from './lib/api';
import { Dashboard } from './components/Dashboard';
import { Patients } from './components/Patients';
import { Appointments } from './components/Appointments';
import { MedicalRecords } from './components/MedicalRecords';
import { Analytics } from './components/Analytics';
import { AgentChat } from './components/AgentChat';
import { Settings } from './components/Settings';
import { Team } from './components/Team';
import { AdminPanel } from './components/admin/AdminPanel';
import { AuthPage } from './components/AuthPage';
import { EmailVerification } from './components/EmailVerification';
import { PricingPage } from './components/PricingPage';
import { useAuth, AuthProvider, ROLE_LABELS, type ModuleId } from './contexts/AuthContext';

export type Section =
  | 'Inicio'
  | 'Pacientes'
  | 'Citas'
  | 'Historias Clínicas'
  | 'Analíticas'
  | 'Asistente IA'
  | 'Equipo'
  | 'Configuración'
  | 'Plataforma';

export interface SectionProps {
  onNavigate: (section: Section) => void;
}

interface MenuItem {
  name: Section;
  icon: ComponentType<{ className?: string }>;
  component: ComponentType<SectionProps>;
  feature?: ModuleId;
  hideForAssistant?: boolean;
}

const MENU: MenuItem[] = [
  { name: 'Inicio', icon: Home, component: Dashboard },
  { name: 'Asistente IA', icon: Sparkles, component: AgentChat, feature: 'ai_assistant' },
  { name: 'Pacientes', icon: Users, component: Patients, feature: 'patients' },
  { name: 'Citas', icon: CalendarDays, component: Appointments, feature: 'appointments' },
  { name: 'Historias Clínicas', icon: FileText, component: MedicalRecords, feature: 'medical_records', hideForAssistant: true },
  { name: 'Analíticas', icon: BarChart3, component: Analytics, feature: 'analytics' },
  { name: 'Equipo', icon: UsersRound, component: Team, feature: 'team' },
];

const SUBTITLES: Record<Section, string> = {
  Inicio: 'Resumen de tu práctica',
  Pacientes: 'Expedientes y seguimiento',
  Citas: 'Agenda digital',
  'Historias Clínicas': 'Consultas y diagnósticos',
  Analíticas: 'Tendencias y demografía',
  'Asistente IA': 'Tu operador clínico personal',
  Equipo: 'Miembros, roles e invitaciones',
  Configuración: 'Tu perfil y preferencias',
  Plataforma: 'Súper administrador · toda tu plataforma',
};

type NotificationItem = {
  id: string;
  type: 'appointment' | 'alert' | 'agent';
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
};

function initialsOf(name: string) {
  return name
    .replace(/^(Dr\.|Dra\.)\s*/i, '')
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const dims = size === 'sm' ? 'w-9 h-9 text-xs' : size === 'lg' ? 'w-14 h-14 text-lg' : 'w-11 h-11 text-sm';
  return (
    <div
      className={`${dims} rounded-full bg-gradient-to-br from-indigo-200 via-pink-200 to-amber-100 text-slate-700 font-semibold flex items-center justify-center ring-2 ring-white shadow-sm`}
    >
      {initialsOf(name) || '?'}
    </div>
  );
}

function FullScreenMessage({ icon: Icon, title, children }: { icon: ComponentType<{ className?: string }>; title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="card max-w-md w-full p-8 text-center fade-up">
        <div className="w-14 h-14 rounded-full bg-white/80 flex items-center justify-center mx-auto mb-4 shadow-sm">
          <Icon className="w-6 h-6 text-slate-700" />
        </div>
        <h1 className="text-2xl font-normal text-slate-900 mb-2">{title}</h1>
        <div className="muted space-y-4">{children}</div>
      </div>
    </div>
  );
}

function AppContent() {
  const {
    user,
    profile,
    subscription,
    organization,
    organizations,
    role,
    isSuperAdmin,
    canManage,
    hasFeature,
    loading,
    needsSubscription,
    signOut,
    switchOrganization,
    createOrganization,
    acceptInvite,
  } = useAuth();
  const [activeSection, setActiveSection] = useState<Section>('Inicio');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showOrgMenu, setShowOrgMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ id: string; full_name: string; status?: string }[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [newClinicName, setNewClinicName] = useState('');
  const [pendingInvite, setPendingInvite] = useState<string | null>(() => new URLSearchParams(window.location.search).get('invite'));
  const [inviteError, setInviteError] = useState<string | null>(null);
  // Sin sesión, cualquier ruta muestra el acceso; al iniciar sesión se limpia "/entrar" de la URL.
  useEffect(() => {
    if (user && window.location.pathname.startsWith('/entrar')) {
      window.history.replaceState({}, '', '/');
    }
  }, [user]);

  const menuItems = MENU.filter(
    (item) => (!item.feature || hasFeature(item.feature)) && !(item.hideForAssistant && role === 'assistant')
  );

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const unreadCount = notifications.filter((n) => !n.read_at).length;

  // Si la sección activa deja de estar disponible (cambio de clínica o módulo desactivado) volvemos al inicio.
  useEffect(() => {
    const available = ['Configuración', 'Plataforma', ...menuItems.map((m) => m.name)];
    if (!available.includes(activeSection)) setActiveSection('Inicio');
    if (activeSection === 'Plataforma' && !isSuperAdmin) setActiveSection('Inicio');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organization?.id, organization?.features, isSuperAdmin]);

  useEffect(() => {
    if (!user || !organization || organization.status === 'suspended') return;

    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }

    async function refreshNotifications() {
      try {
        const data: NotificationItem[] = await api.get('/api/notifications');
        setNotifications(data);
        const canPush = 'Notification' in window && Notification.permission === 'granted';
        for (const n of data) {
          if (!n.read_at && !notifiedIdsRef.current.has(n.id) && canPush) {
            new Notification(n.title, { body: n.message });
          }
          notifiedIdsRef.current.add(n.id);
        }
      } catch (err) {
        console.error('Failed to load notifications:', err);
      }
    }

    refreshNotifications();
    const interval = setInterval(refreshNotifications, 45000);
    return () => clearInterval(interval);
  }, [user, organization]);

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

  const NOTIFICATION_SECTION: Record<NotificationItem['type'], Section> = {
    appointment: 'Citas',
    alert: 'Inicio',
    agent: 'Asistente IA',
  };

  function handleNotificationClick(notification: NotificationItem) {
    if (!notification.read_at) markNotificationRead(notification.id);
    setActiveSection(NOTIFICATION_SECTION[notification.type]);
    setShowNotifications(false);
  }

  // Búsqueda real de pacientes dentro del alcance del usuario (clínica / profesional).
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || !hasFeature('patients')) {
      setSearchResults([]);
      return;
    }
    const handle = setTimeout(() => {
      api
        .get(`/api/patients?q=${encodeURIComponent(q)}&limit=6`)
        .then(setSearchResults)
        .catch(() => setSearchResults([]));
    }, 250);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, organization?.id]);

  const handleLogout = async () => {
    if (confirm('¿Estás seguro de que deseas cerrar sesión?')) {
      await signOut();
    }
  };

  async function handleAcceptInvite() {
    if (!pendingInvite) return;
    const { error } = await acceptInvite(pendingInvite);
    if (error) {
      setInviteError(error);
      return;
    }
    dismissInvite();
  }

  function dismissInvite() {
    setPendingInvite(null);
    setInviteError(null);
    window.history.replaceState({}, '', window.location.pathname);
  }

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.notification-panel') && !target.closest('.notification-button')) setShowNotifications(false);
      if (!target.closest('.user-menu-panel') && !target.closest('.user-menu-button')) setShowUserMenu(false);
      if (!target.closest('.org-menu-panel') && !target.closest('.org-menu-button')) setShowOrgMenu(false);
      if (!target.closest('.search-results') && !target.closest('.search-input')) setShowSearchResults(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-14 h-14 rounded-full glass flex items-center justify-center mx-auto mb-4 animate-pulse">
            <Sparkles className="w-6 h-6 text-slate-700" />
          </div>
          <p className="muted">Cargando…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage key={window.location.search} />;
  }

  // Invitación pendiente para un usuario que ya tiene sesión.
  const inviteBanner = pendingInvite && (
    <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 glass-strong rounded-full pl-5 pr-2 py-2 flex items-center gap-3 shadow-float fade-up">
      <Mail className="w-4 h-4 text-slate-600" />
      <span className="text-sm text-slate-700">{inviteError || 'Tienes una invitación para unirte a una clínica'}</span>
      {!inviteError && (
        <button onClick={handleAcceptInvite} className="btn-ink py-2">
          Aceptar
        </button>
      )}
      <button onClick={dismissInvite} className="btn-soft py-2">
        Cerrar
      </button>
    </div>
  );

  if (!organization) {
    return (
      <>
        <FullScreenMessage icon={Building2} title="No perteneces a ninguna clínica">
          <p>Crea tu propia clínica o abre el enlace de invitación que te enviaron.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newClinicName.trim()) createOrganization(newClinicName.trim());
            }}
            className="flex gap-2"
          >
            <input className="field" placeholder="Nombre de la clínica" value={newClinicName} onChange={(e) => setNewClinicName(e.target.value)} />
            <button className="btn-ink">Crear</button>
          </form>
          <button onClick={signOut} className="btn-soft w-full">
            Cerrar sesión
          </button>
        </FullScreenMessage>
        {inviteBanner}
      </>
    );
  }

  const orgSwitcherList = organizations.length > 1 && (
    <div className="flex flex-col gap-2">
      {organizations
        .filter((o) => o.id !== organization.id)
        .map((o) => (
          <button key={o.id} onClick={() => switchOrganization(o.id)} className="btn-soft w-full">
            Cambiar a {o.name}
          </button>
        ))}
    </div>
  );

  if (organization.status === 'suspended' && !isSuperAdmin) {
    return (
      <FullScreenMessage icon={AlertCircle} title="Clínica suspendida">
        <p>
          <strong className="text-slate-700">{organization.name}</strong> fue suspendida por el administrador de la
          plataforma. Contáctalo para reactivarla.
        </p>
        {orgSwitcherList}
        <button onClick={signOut} className="btn-soft w-full">
          Cerrar sesión
        </button>
      </FullScreenMessage>
    );
  }

  // El súper administrador nunca queda bloqueado por el plan de su propia clínica.
  if (!isSuperAdmin && (needsSubscription || showPricing)) {
    if (!canManage && needsSubscription) {
      return (
        <FullScreenMessage icon={CreditCard} title="La clínica no tiene un plan activo">
          <p>
            Pide al dueño o a un administrador de <strong className="text-slate-700">{organization.name}</strong> que
            active la suscripción. Todos los miembros la comparten.
          </p>
          {orgSwitcherList}
          <button onClick={signOut} className="btn-soft w-full">
            Cerrar sesión
          </button>
        </FullScreenMessage>
      );
    }
    return <PricingPage onBack={needsSubscription ? undefined : () => setShowPricing(false)} />;
  }
  if (showPricing) return <PricingPage onBack={() => setShowPricing(false)} />;

  const displayName = profile?.full_name || user.email || 'Doctor';
  const greetingName = displayName.replace(/^(Dr\.|Dra\.)\s*/i, '').split(' ')[0];
  const ActiveComponent: ComponentType<SectionProps> =
    activeSection === 'Configuración'
      ? Settings
      : activeSection === 'Plataforma'
      ? AdminPanel
      : menuItems.find((item) => item.name === activeSection)?.component || Dashboard;

  const railButton = (name: Section, Icon: ComponentType<{ className?: string }>, accent = false) => {
    const isActive = activeSection === name;
    return (
      <button
        key={name}
        onClick={() => setActiveSection(name)}
        title={name}
        aria-label={name}
        className={`group relative w-11 h-11 rounded-full flex items-center justify-center transition-all ${
          isActive
            ? accent
              ? 'bg-gradient-to-br from-amber-300 to-orange-400 text-white shadow-lg shadow-orange-300/50'
              : 'bg-accent text-white shadow-lg shadow-blue-400/40'
            : 'text-slate-500 hover:bg-white/80 hover:text-slate-800'
        }`}
      >
        <Icon className="w-[18px] h-[18px]" />
        <span className="pointer-events-none absolute left-14 whitespace-nowrap rounded-full bg-ink px-3 py-1 text-xs text-white opacity-0 transition group-hover:opacity-100 z-50">
          {name}
        </span>
      </button>
    );
  };

  return (
    <div className="h-screen flex gap-4 p-0 lg:p-5 overflow-hidden">
      {/* Rail de navegación (escritorio) */}
      <aside className="hidden lg:flex flex-col items-center w-[76px] glass rounded-[36px] py-5 shrink-0">
        <button onClick={() => setActiveSection('Inicio')} className="icon-btn mb-8" title="AI Clinic Operator">
          <Sparkles className="w-[18px] h-[18px]" />
        </button>
        <nav className="flex-1 flex flex-col items-center gap-3">{menuItems.map((item) => railButton(item.name, item.icon))}</nav>
        <div className="flex flex-col items-center gap-3">
          {isSuperAdmin && railButton('Plataforma', Crown, true)}
          {railButton('Configuración', SettingsIcon)}
          <button onClick={() => setShowUserMenu((v) => !v)} className="user-menu-button mt-2" title={displayName}>
            <Avatar name={displayName} size="sm" />
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {/* Encabezado */}
        <header className="flex items-center justify-between gap-3 px-4 lg:px-2 pt-4 lg:pt-1 pb-4">
          <div className="min-w-0">
            <h1 className="text-[28px] lg:text-[34px] leading-tight font-normal text-slate-900 truncate">
              {activeSection === 'Inicio' ? `Hola, ${greetingName}` : activeSection}
            </h1>
            <p className="muted truncate">{SUBTITLES[activeSection]}</p>
          </div>

          <div className="flex items-center gap-2">
            {/* Selector de clínica (tenant) */}
            <div className="relative">
              <button
                onClick={() => setShowOrgMenu((v) => !v)}
                className="org-menu-button flex items-center gap-2 rounded-full bg-ink text-white pl-2 pr-3 py-1.5 shadow-float max-w-[220px]"
              >
                <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                  <Building2 className="w-3.5 h-3.5" />
                </span>
                <span className="hidden sm:flex flex-col items-start leading-tight min-w-0">
                  <span className="text-sm truncate max-w-[140px]">{organization.name}</span>
                  <span className="text-[10px] text-white/60">{role ? ROLE_LABELS[role] : ''}</span>
                </span>
                <ChevronDown className="w-4 h-4 opacity-70" />
              </button>
              {showOrgMenu && (
                <div className="org-menu-panel absolute right-0 top-full mt-2 w-72 glass-strong rounded-3xl p-2 z-50 fade-up">
                  <p className="px-3 pt-2 pb-1 text-xs uppercase tracking-wide text-slate-400">Tus clínicas</p>
                  {organizations.map((o) => (
                    <button
                      key={o.id}
                      onClick={() => {
                        setShowOrgMenu(false);
                        if (o.id !== organization.id) switchOrganization(o.id);
                      }}
                      className="w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-white/80 text-left"
                    >
                      <span className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-100 to-emerald-100 flex items-center justify-center text-slate-600">
                        <Building2 className="w-4 h-4" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm text-slate-800 truncate">{o.name}</span>
                        <span className="block text-xs text-slate-500">
                          {ROLE_LABELS[o.role]} · {o.member_count} miembro{o.member_count === 1 ? '' : 's'}
                          {o.status === 'suspended' ? ' · suspendida' : ''}
                        </span>
                      </span>
                      {o.id === organization.id && <Check className="w-4 h-4 text-accent" />}
                    </button>
                  ))}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newClinicName.trim()) return;
                      setShowOrgMenu(false);
                      await createOrganization(newClinicName.trim());
                      setNewClinicName('');
                    }}
                    className="flex gap-2 p-2 mt-1 border-t border-white/70"
                  >
                    <input
                      value={newClinicName}
                      onChange={(e) => setNewClinicName(e.target.value)}
                      placeholder="Nueva clínica…"
                      className="field py-2"
                    />
                    <button className="icon-btn shrink-0" title="Crear clínica">
                      <Plus className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Búsqueda */}
            {hasFeature('patients') && (
              <div className="hidden md:block relative">
                <div className="search-input flex items-center glass rounded-full px-4 py-2.5 gap-2 w-[260px]">
                  <Search className="w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar pacientes…"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setShowSearchResults(true);
                    }}
                    onFocus={() => searchQuery && setShowSearchResults(true)}
                    className="bg-transparent outline-none text-sm w-full text-slate-700 placeholder-slate-400"
                  />
                </div>
                {showSearchResults && searchQuery.trim() && (
                  <div className="search-results absolute top-full mt-2 w-full glass-strong rounded-3xl p-2 z-50 fade-up">
                    {searchResults.length === 0 && <p className="muted text-center py-4">Sin resultados</p>}
                    {searchResults.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          setShowSearchResults(false);
                          setSearchQuery('');
                          setActiveSection('Pacientes');
                        }}
                        className="w-full px-3 py-2.5 rounded-2xl hover:bg-white/80 text-left flex items-center gap-3"
                      >
                        <Avatar name={p.full_name} size="sm" />
                        <span className="min-w-0">
                          <span className="block text-sm text-slate-800 truncate">{p.full_name}</span>
                          <span className="block text-xs text-slate-500 capitalize">{p.status}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Notificaciones */}
            <div className="relative">
              <button onClick={() => setShowNotifications((v) => !v)} className="notification-button icon-btn relative">
                <Bell className="w-[18px] h-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-apricot text-white text-[10px] font-semibold rounded-full flex items-center justify-center ring-2 ring-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              {showNotifications && (
                <div className="notification-panel absolute right-0 top-full mt-2 w-[340px] glass-strong rounded-3xl z-50 overflow-hidden fade-up">
                  <div className="px-5 py-4 flex items-center justify-between">
                    <h3 className="section-title">Notificaciones</h3>
                    {unreadCount > 0 && (
                      <button onClick={markAllNotificationsRead} className="text-xs font-medium text-accent">
                        Marcar todas
                      </button>
                    )}
                  </div>
                  <div className="max-h-96 overflow-y-auto px-2 pb-2 space-y-1">
                    {notifications.length === 0 && <p className="muted text-center py-8">Sin notificaciones</p>}
                    {notifications.map((n) => {
                      const Icon = n.type === 'appointment' ? CalendarDays : n.type === 'agent' ? Sparkles : AlertCircle;
                      const color =
                        n.type === 'appointment'
                          ? 'bg-accent-soft text-accent'
                          : n.type === 'agent'
                          ? 'bg-violet-100 text-violet-600'
                          : 'bg-apricot-soft text-orange-500';
                      return (
                        <button
                          key={n.id}
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full text-left p-3 rounded-2xl hover:bg-white/90 transition flex gap-3 ${!n.read_at ? 'bg-white/70' : ''}`}
                        >
                          <span className={`${color} w-10 h-10 rounded-full flex items-center justify-center shrink-0`}>
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="flex items-center justify-between gap-2">
                              <span className="text-sm font-medium text-slate-800 truncate">{n.title}</span>
                              {!n.read_at && <span className="w-2 h-2 bg-accent rounded-full shrink-0" />}
                            </span>
                            <span className="block text-sm text-slate-600 line-clamp-2">{n.message}</span>
                            <span className="flex items-center gap-1 text-xs text-slate-400 mt-1">
                              <Clock className="w-3 h-3" />
                              {new Date(n.created_at).toLocaleString('es-MX', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Menú de usuario (móvil abre desde aquí; escritorio desde el rail) */}
            <button onClick={() => setShowUserMenu((v) => !v)} className="user-menu-button lg:hidden">
              <Avatar name={displayName} size="sm" />
            </button>
          </div>
        </header>

        {showUserMenu && (
          <div className="user-menu-panel fixed lg:left-[108px] lg:bottom-6 right-4 lg:right-auto top-20 lg:top-auto w-64 glass-strong rounded-3xl p-2 z-50 fade-up">
            <div className="flex items-center gap-3 p-3">
              <Avatar name={displayName} />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate">{displayName}</p>
                <p className="text-xs text-slate-500 truncate">{profile?.specialty || user.email}</p>
                {isSuperAdmin && (
                  <span className="badge mt-1 bg-gradient-to-r from-amber-200 to-orange-200 text-orange-800">Súper admin</span>
                )}
              </div>
            </div>
            {[
              { label: 'Mi perfil', icon: User, onClick: () => setActiveSection('Configuración') },
              ...(canManage ? [{ label: 'Plan de la clínica', icon: CreditCard, onClick: () => setShowPricing(true) }] : []),
              ...(isSuperAdmin ? [{ label: 'Panel de plataforma', icon: Crown, onClick: () => setActiveSection('Plataforma') }] : []),
            ].map((item) => (
              <button
                key={item.label}
                onClick={() => {
                  item.onClick();
                  setShowUserMenu(false);
                }}
                className="w-full px-3 py-2.5 rounded-2xl hover:bg-white/80 text-left flex items-center gap-3 text-sm text-slate-700"
              >
                <item.icon className="w-4 h-4" />
                {item.label}
                <ArrowUpRight className="w-3.5 h-3.5 ml-auto text-slate-400" />
              </button>
            ))}
            <button
              onClick={() => {
                setShowUserMenu(false);
                handleLogout();
              }}
              className="w-full mt-1 px-3 py-2.5 rounded-2xl hover:bg-red-50 text-red-600 text-left flex items-center gap-3 text-sm"
            >
              <LogOut className="w-4 h-4" />
              Cerrar sesión
            </button>
          </div>
        )}

        {subscription?.plan === 'free' && canManage && !isSuperAdmin && (
          <div className="mx-4 lg:mx-2 mb-3 glass rounded-full px-4 py-2 flex items-center justify-between text-sm">
            <span className="text-slate-600">Estás en el plan gratuito (1 usuario).</span>
            <button onClick={() => setShowPricing(true)} className="btn-ink py-1.5">
              Mejorar plan
            </button>
          </div>
        )}

        <main key={organization.id} className="flex-1 overflow-y-auto px-4 lg:px-2 pb-28 lg:pb-2 fade-up">
          <ActiveComponent onNavigate={setActiveSection} />
        </main>
      </div>

      {/* Navegación inferior flotante (móvil) */}
      <nav className="lg:hidden fixed bottom-4 left-4 right-4 glass-strong rounded-full px-2 py-2 z-40 shadow-float">
        <div className="flex items-center justify-around overflow-x-auto no-scrollbar">
          {[...menuItems.slice(0, 5), ...(isSuperAdmin ? [{ name: 'Plataforma' as Section, icon: Crown }] : []), { name: 'Configuración' as Section, icon: SettingsIcon }].map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.name;
            return (
              <button
                key={item.name}
                onClick={() => setActiveSection(item.name)}
                aria-label={item.name}
                className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center transition ${
                  isActive ? 'bg-ink text-white' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
              </button>
            );
          })}
        </div>
      </nav>
      {inviteBanner}
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
      <EmailVerification />
    </AuthProvider>
  );
}

export default App;
