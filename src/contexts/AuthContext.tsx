import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getToken, setToken, clearToken } from '../lib/api';

interface User {
  id: string;
  email: string;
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

interface Subscription {
  plan: 'free' | 'monthly' | 'yearly';
  status: 'active' | 'inactive' | 'canceled' | 'past_due' | 'trialing';
  current_period_end?: string;
}

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  subscription: Subscription | null;
  loading: boolean;
  needsSubscription: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, fullName: string, specialty: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsSubscription, setNeedsSubscription] = useState(false);

  function computeNeedsSub(plan: string | null | undefined, status?: string | null, periodEnd?: string | null) {
    if (plan === 'monthly' || plan === 'yearly') {
      if (periodEnd && new Date(periodEnd) < new Date()) {
        setNeedsSubscription(true);
        return;
      }
      if (status === 'inactive' || status === 'canceled' || status === 'past_due') {
        setNeedsSubscription(true);
        return;
      }
      setNeedsSubscription(false);
    } else {
      setNeedsSubscription(true);
    }
  }

  async function loadSession() {
    try {
      const data = await api.get('/api/auth/me');
      setUser(data.user);
      setProfile(data.profile);
      setSubscription(data.subscription);
      computeNeedsSub(data.subscription?.plan, data.subscription?.status, data.subscription?.current_period_end);
    } catch {
      clearToken();
      setUser(null);
      setProfile(null);
      setSubscription(null);
    }
  }

  async function refreshProfile() {
    if (user) await loadSession();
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

  async function signUp(email: string, password: string, fullName: string, specialty: string) {
    try {
      const data = await api.post('/api/auth/register', { email, password, fullName, specialty });
      setToken(data.token);
      await loadSession();
      return { error: null };
    } catch (err) {
      return { error: (err as Error).message };
    }
  }

  async function signOut() {
    clearToken();
    setUser(null);
    setProfile(null);
    setSubscription(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, profile, subscription, loading, needsSubscription, signIn, signUp, signOut, refreshProfile }}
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
