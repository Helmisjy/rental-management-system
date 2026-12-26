'use client';

import {
  hasAnyViewPermission,
  hasPermissionKey,
  isOwnLeadsRestricted,
  type AuthSessionDto,
  type LoginPayload,
  type PermissionKey,
  type RbacAction,
  type RbacModule,
  type UserDto,
} from '@apexfleet/shared-types';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { fetchCurrentSession, loginRequest } from '@/lib/api/auth.api';
import {
  getStoredAccessToken,
  setStoredAccessToken,
  subscribeUnauthorized,
} from '@/lib/api/auth-fetch';

interface AuthContextValue {
  user: UserDto | null;
  permissions: PermissionKey[];
  loading: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  applySession: (session: AuthSessionDto) => void;
  logout: () => void;
  refreshSession: () => Promise<void>;
  can: (module: RbacModule, action: RbacAction) => boolean;
  isOwnOnly: (module: RbacModule) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [permissions, setPermissions] = useState<PermissionKey[]>([]);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    setStoredAccessToken(null);
    setUser(null);
    setPermissions([]);
  }, []);

  const applySession = useCallback((session: AuthSessionDto) => {
    setStoredAccessToken(session.accessToken);
    setUser(session.user);
    setPermissions(session.permissions);
  }, []);

  const refreshSession = useCallback(async () => {
    const token = getStoredAccessToken();
    if (!token) {
      setUser(null);
      setPermissions([]);
      setLoading(false);
      return;
    }
    try {
      const me = await fetchCurrentSession();
      setUser(me.user);
      setPermissions(me.permissions);
    } catch {
      setStoredAccessToken(null);
      setUser(null);
      setPermissions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    return subscribeUnauthorized(() => {
      setUser(null);
      setPermissions([]);
    });
  }, [refreshSession]);

  const login = useCallback(
    async (payload: LoginPayload) => {
      const session = await loginRequest(payload);
      applySession(session);
    },
    [applySession],
  );

  const can = useCallback(
    (module: RbacModule, action: RbacAction): boolean =>
      action === 'VIEW'
        ? hasAnyViewPermission(permissions, module)
        : hasPermissionKey(permissions, module, action),
    [permissions],
  );

  const isOwnOnly = useCallback(
    (module: RbacModule): boolean => {
      if (user?.roleCode === 'SUPER_ADMIN') return false;
      return isOwnLeadsRestricted(permissions, module);
    },
    [permissions, user?.roleCode],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      permissions,
      loading,
      login,
      applySession,
      logout,
      refreshSession,
      can,
      isOwnOnly,
    }),
    [
      user,
      permissions,
      loading,
      login,
      applySession,
      logout,
      refreshSession,
      can,
      isOwnOnly,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
