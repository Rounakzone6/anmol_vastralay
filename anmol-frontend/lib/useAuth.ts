'use client';

import { trpc } from '@/lib/trpc';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

export type AuthUserData = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  profileImage: string | null;
  gender: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  role: 'ADMIN' | 'STAFF' | 'CUSTOMER';
};

export function useAuth() {
  const cache = useQueryClient();
  const utils = trpc.useUtils();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    try {
      localStorage.removeItem('anmol_token');
      localStorage.removeItem('anmol-auth-storage');
    } catch {
      // Ignore storage access errors in restricted browser contexts
    }
    setHydrated(true);
  }, []);
  const me = trpc.auth.me.useQuery(undefined, { enabled: hydrated, retry: false, staleTime: 60000, refetchOnMount: false });
  function login(user: AuthUserData) {
    utils.auth.me.setData(undefined, user);
    void utils.invalidate();
  }
  async function logout() {
    try {
      const response = await fetch('/api/trpc/logout', {method: 'POST'});
      if (!response.ok) throw new Error();
      cache.clear();
      window.location.replace('/');
    } catch { toast.error('Sign out failed. Please retry.'); }
  }
  return {
    isAuthenticated: hydrated && !!me.data && !me.error,
    user: hydrated ? me.data ?? null : null,
    isHydrated: hydrated && !me.isPending,
    login, logout,
    updateUser: (user: AuthUserData) => utils.auth.me.setData(undefined, user),
  };
}
