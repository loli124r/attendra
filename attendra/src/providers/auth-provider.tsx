'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onIdTokenChanged, signOut as fbSignOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { fb } from '@/lib/firebase';
import type { Role, UserProfile } from '@/lib/types';

interface AuthCtx {
  user: User | null;
  role: Role | null;
  profile: UserProfile | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { auth } = fb();
    return onIdTokenChanged(auth, async (u) => {
      if (!u) {
        setUser(null);
        setRole(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      // Role comes from a server-signed custom claim, never from Firestore or the client.
      const token = await u.getIdTokenResult();
      const r = token.claims.role as Role | undefined;
      setUser(u);
      setRole(r && ['admin', 'doctor', 'student'].includes(r) ? r : null);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    const { db } = fb();
    return onSnapshot(
      doc(db, 'users', user.uid),
      (s) => setProfile(s.exists() ? (s.data() as UserProfile) : null),
      () => setProfile(null),
    );
  }, [user]);

  const value = useMemo<AuthCtx>(
    () => ({ user, role, profile, loading, signOut: () => fbSignOut(fb().auth) }),
    [user, role, profile, loading],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside provider');
  return c;
}

export const homeFor = (role: Role | null) => (role === 'admin' ? '/admin' : role === 'doctor' ? '/doctor' : role === 'student' ? '/student' : '/login');
