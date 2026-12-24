import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiClient,
  type ApiUser,
  getPreviewModeFlag,
  getStoredToken,
  setPreviewModeFlag,
  setStoredToken,
} from '@/services/api';

interface AuthContextValue {
  user: ApiUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isPreviewMode: boolean;
  isInitializing: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  enterPreviewMode: () => void;
  updateCurrentUser: (user: ApiUser) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<ApiUser | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(() => getPreviewModeFlag());
  const [isInitializing, setIsInitializing] = useState<boolean>(() => Boolean(getStoredToken()));

  useEffect(() => {
    let active = true;
    const existingToken = getStoredToken();
    if (!existingToken) {
      setIsInitializing(false);
      return;
    }

    apiClient
      .getMe()
      .then((me) => {
        if (!active) return;
        setUser(me);
        setIsPreviewMode(false);
        setPreviewModeFlag(false);
      })
      .catch(() => {
        if (!active) return;
        setStoredToken(null);
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setIsInitializing(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiClient.login({ email, password });
    setStoredToken(res.access_token);
    setPreviewModeFlag(false);
    setToken(res.access_token);
    setUser(res.user);
    setIsPreviewMode(false);
  }, []);

  const register = useCallback(async (fullName: string, email: string, password: string) => {
    const res = await apiClient.register({
      full_name: fullName,
      email,
      password,
    });
    setStoredToken(res.access_token);
    setPreviewModeFlag(false);
    setToken(res.access_token);
    setUser(res.user);
    setIsPreviewMode(false);
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setPreviewModeFlag(false);
    setToken(null);
    setUser(null);
    setIsPreviewMode(false);
  }, []);

  const enterPreviewMode = useCallback(() => {
    setStoredToken(null);
    setPreviewModeFlag(true);
    setToken(null);
    setUser(null);
    setIsPreviewMode(true);
  }, []);

  const updateCurrentUser = useCallback((updated: ApiUser) => {
    setUser(updated);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        isPreviewMode,
        isInitializing,
        login,
        register,
        logout,
        enterPreviewMode,
        updateCurrentUser,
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
