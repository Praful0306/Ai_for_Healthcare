import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { AuthResponse, LoginRequest, Me, Role } from "@contracts";
import { apiFetch, clearAccessToken, getAccessToken, setAccessToken } from "@/lib/http";
import { setAppLanguage } from "@/lib/i18n-core";
import { queryClient } from "@/lib/query";

export type AuthStatus = "loading" | "authenticated" | "anonymous";

export interface AuthContextValue {
  me: Me | null;
  status: AuthStatus;
  login: (req: LoginRequest) => Promise<Me>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setSession: (auth: AuthResponse) => void;
}

const AUTH_CTX_KEY = "__SAHAYAK_AUTH_CONTEXT__";
const g = globalThis as Record<string, unknown>;
const AuthContext = (g[AUTH_CTX_KEY] ??= createContext<AuthContextValue | null>(
  null,
)) as React.Context<AuthContextValue | null>;

export function roleHome(role: Role): string {
  switch (role) {
    case "citizen":
      return "/c";
    case "asha":
      return "/a";
    case "doctor":
      return "/d";
    case "admin":
      return "/admin";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const applyMe = useCallback((user: Me) => {
    setMe(user);
    setStatus("authenticated");
    if (user.preferences?.preferred_language) {
      void setAppLanguage(user.preferences.preferred_language);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    if (import.meta.env.VITE_USE_MOCKS === "true" && !getAccessToken()) {
      setMe(null);
      setStatus("anonymous");
      return;
    }

    try {
      const user = await apiFetch<Me>("GET", "/auth/me");
      applyMe(user);
    } catch {
      clearAccessToken();
      setMe(null);
      setStatus("anonymous");
    }
  }, [applyMe]);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const setSession = useCallback(
    (auth: AuthResponse) => {
      setAccessToken(auth.access_token);
      applyMe(auth.me);
    },
    [applyMe],
  );

  const login = useCallback(
    async (req: LoginRequest): Promise<Me> => {
      const auth = await apiFetch<AuthResponse>("POST", "/auth/login", req);
      setSession(auth);
      return auth.me;
    },
    [setSession],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch("POST", "/auth/logout");
    } catch {
      // Clear local session regardless of network failure
    }
    clearAccessToken();
    setMe(null);
    setStatus("anonymous");
    queryClient.clear();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ me, status, login, logout, refreshMe, setSession }),
    [me, status, login, logout, refreshMe, setSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
