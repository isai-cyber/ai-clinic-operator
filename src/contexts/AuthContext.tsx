import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getToken, setToken, clearToken, getOrgId, setOrgId } from '../lib/api';

export type Role = 'owner' | 'admin' | 'doctor' | 'assistant';
export type ModuleId = 'patients' | 'appointments' | 'medical_records' | 'analytics' | 'ai_assistant' | 'team';

interface User {
  id: string;
  email: string;
  is_superadmin?: boolean;
  email_verified_at?: string | null;
}

interface Profile {
  id: string;
  full_name: string;
  specialty: string;
  license_number?: string;
  phone?: string;
  avatar_url?: string;
  created_at?: string;
}

export interface Organization {
  id: string;
  name: string;
  role: Role;
  status: 'active' | 'suspended';
  member_count: number;
  features: Record<ModuleId, boolean>;
}

interface Subscription {
  plan: 'free' | 'monthly' | 'yearly';
  status: 'active' | 'inactive' | 'canceled' | 'past_due' | 'trialing';
  current_period_end?: string;
  seats?: number;
  /** Cancelada: sigue activa hasta current_period_end y no se renueva. */
  cancel_at_period_end?: boolean;
  can_cancel?: boolean;
}

interface SignUpInput {
  email: string;
  password: string;
  fullName: string;
  specialty: string;
  clinicName?: string;
  inviteToken?: string;
}

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  subscription: Subscription | null;
  organizations: Organization[];
  organization: Organization | null;
  role: Role | null;
  isSuperAdmin: boolean;
  /** owner/admin: pueden administrar equipo, plan y ver toda la clínica. */
  canManage: boolean;
  hasFeature: (feature: ModuleId) => boolean;
  loading: boolean;
  needsSubscription: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (input: SignUpInput) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  switchOrganization: (id: string) => Promise<void>;
  createOrganization: (name: string) => Promise<void>;
  acceptInvite: (token: string) => Promise<{ error: string | null }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function computeNeedsSub(sub: Subscription | null) {
  if (!sub) return true;
  if (sub.plan === 'monthly' || sub.plan === 'yearly') {
    if (sub.current_period_end && new Date(sub.current_period_end) < new Date()) return true;
    return sub.status === 'inactive' || sub.status === 'canceled' || sub.status === 'past_due';
  }
  return true;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadSession() {
    try {
      const data = await api.get('/api/auth/me');
      setUser(data.user);
      setProfile(data.profile);
      setSubscription(data.subscription);
      setOrganizations(data.organizations || []);
      setOrganization(data.organization);
      setRole(data.role);
      // Si la clínica guardada ya no es válida, el servidor devuelve otra: la recordamos.
      if (data.organization?.id !== getOrgId()) setOrgId(data.organization?.id ?? null);
    } catch {
      clearToken();
      setUser(null);
      setProfile(null);
      setSubscription(null);
      setOrganizations([]);
      setOrganization(null);
    }
  }

  async function refreshProfile() {
    if (getToken()) await loadSession();
  }

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    loadSession().finally(() => setLoading(false));
  }, []);

  async function signIn(email: string, password: string) {
    try {
      const data = await api.post('/api/auth/login', { email, password });
      setToken(data.token);
      await loadSession();
      return { error: null };
    } catch (err) {
      return { error: (err as Error).message };
    }
  }

  async function signUp(input: SignUpInput) {
    try {
      const data = await api.post('/api/auth/register', input);
      setToken(data.token);
      setOrgId(data.organizationId ?? null);
      await loadSession();
      return { error: null };
    } catch (err) {
      return { error: (err as Error).message };
    }
  }

  async function signOut() {
    clearToken();
    setOrgId(null);
    setUser(null);
    setProfile(null);
    setSubscription(null);
    setOrganizations([]);
    setOrganization(null);
    setRole(null);
  }

  async function switchOrganization(id: string) {
    setOrgId(id);
    setLoading(true);
    await loadSession();
    setLoading(false);
  }

  async function createOrganization(name: string) {
    const org = await api.post('/api/organizations', { name });
    await switchOrganization(org.id);
  }

  async function acceptInvite(token: string) {
    try {
      const data = await api.post('/api/auth/accept-invite', { token });
      await switchOrganization(data.organizationId);
      return { error: null };
    } catch (err) {
      return { error: (err as Error).message };
    }
  }

  const isSuperAdmin = !!user?.is_superadmin;
  const canManage = role === 'owner' || role === 'admin';
  const hasFeature = (feature: ModuleId) => organization?.features?.[feature] !== false;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        subscription,
        organizations,
        organization,
        role,
        isSuperAdmin,
        canManage,
        hasFeature,
        loading,
        needsSubscription: computeNeedsSub(subscription),
        signIn,
        signUp,
        signOut,
        refreshProfile,
        switchOrganization,
        createOrganization,
        acceptInvite,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Dueño',
  admin: 'Administrador',
  doctor: 'Doctor',
  assistant: 'Asistente',
};
