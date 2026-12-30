"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api";

export interface Session {
  user: { id: number; email: string; name: string };
  workspace: { id: number; name: string; timezone: string; currency: string };
}

interface AuthCtx {
  session: Session | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, workspaceName: string) => Promise<void>;
  logout: () => void;
}

const Ctx = createContext<AuthCtx>({
  session: null,
  ready: false,
  login: async () => {},
  register: async () => {},
  logout: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setReady(true);
      return;
    }
    api
      .get<Session>("/auth/me")
      .then(setSession)
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, []);

  const finish = (data: { token: string; user: Session["user"]; workspace: Session["workspace"] }) => {
    setToken(data.token);
    setSession({ user: data.user, workspace: data.workspace });
  };

  const login = useCallback(async (email: string, password: string) => {
    finish(await api.post("/auth/login", { email, password }));
  }, []);

  const register = useCallback(
    async (email: string, password: string, name: string, workspaceName: string) => {
      finish(await api.post("/auth/register", { email, password, name, workspace_name: workspaceName }));
    },
    []
  );

  const logout = useCallback(() => {
    setToken(null);
    setSession(null);
    window.location.href = "/login";
  }, []);

  return <Ctx.Provider value={{ session, ready, login, register, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
