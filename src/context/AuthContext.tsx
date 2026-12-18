import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, logOutFirebase, signInWithGoogle } from '../lib/firebase.ts';
import { apiFetch, getMemorySessionToken, setMemorySessionToken } from '../lib/api.ts';
import type { AdminUserProfile } from '../types.ts';

interface AuthContextValue {
  admin: AdminUserProfile | null;
  loading: boolean;
  loginWithEmailPassword: (email: string, password: string) => Promise<AdminUserProfile>;
  claimFirstAdmin: (email: string, fullName: string, password: string) => Promise<AdminUserProfile>;
  loginWithGoogleSSO: () => Promise<AdminUserProfile>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminUserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await apiFetch<{ admin: AdminUserProfile }>('/api/auth/me');
      setAdmin(res.admin);
    } catch {
      setAdmin(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (getMemorySessionToken()) {
        setLoading(false);
        return;
      }
      if (fbUser) {
        try {
          const res = await apiFetch<{ admin: AdminUserProfile }>('/api/auth/me');
          if (active) setAdmin(res.admin);
        } catch {
          if (active) setAdmin(null);
        }
      } else {
        try {
          const res = await apiFetch<{ admin: AdminUserProfile }>('/api/auth/me');
          if (active) setAdmin(res.admin);
        } catch {
          if (active) setAdmin(null);
        }
      }
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const loginWithEmailPassword = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ token: string; admin: AdminUserProfile }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false,
    );
    setMemorySessionToken(res.token);
    setAdmin(res.admin);
    return res.admin;
  }, []);

  const claimFirstAdmin = useCallback(
    async (email: string, fullName: string, password: string) => {
      const res = await apiFetch<{ token: string; admin: AdminUserProfile }>(
        '/api/auth/claim-admin',
        {
          method: 'POST',
          body: JSON.stringify({ email, fullName, password }),
        },
        false,
      );
      setMemorySessionToken(res.token);
      setAdmin(res.admin);
      return res.admin;
    },
    [],
  );

  const loginWithGoogleSSO = useCallback(async () => {
    setMemorySessionToken(null);
    await signInWithGoogle();
    const res = await apiFetch<{ admin: AdminUserProfile }>('/api/auth/me');
    setAdmin(res.admin);
    return res.admin;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore if already expired
    }
    setMemorySessionToken(null);
    if (auth.currentUser) {
      await logOutFirebase();
    }
    setAdmin(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        admin,
        loading,
        loginWithEmailPassword,
        claimFirstAdmin,
        loginWithGoogleSSO,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
