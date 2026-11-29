import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

type Role = 'admin' | 'editor';
interface AuthState { session: Session | null; roles: Role[]; loading: boolean; isAdmin: boolean; isStaff: boolean; refresh: () => Promise<void> }

const AuthCtx = createContext<AuthState>({ session: null, roles: [], loading: true, isAdmin: false, isStaff: false, refresh: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadRoles(s: Session | null) {
    if (!s) { setRoles([]); return; }
    const { data } = await supabase.from('user_roles').select('role').eq('user_id', s.user.id);
    setRoles(((data ?? []) as { role: Role }[]).map((r) => r.role));
  }

  async function refresh() {
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    await loadRoles(data.session);
  }

  useEffect(() => {
    refresh().finally(() => setLoading(false));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); void loadRoles(s); });
    return () => sub.subscription.unsubscribe();
  }, []);

  const isAdmin = roles.includes('admin');
  return <AuthCtx.Provider value={{ session, roles, loading, isAdmin, isStaff: isAdmin || roles.includes('editor'), refresh }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
