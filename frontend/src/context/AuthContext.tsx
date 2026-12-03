"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { UserProfile } from "@/lib/types";

interface AuthContextValue {
  profile: UserProfile | null;
  accessToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  registerOrganizer: (input: {
    fullName: string;
    email: string;
    password: string;
    walletAddress: string;
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfileWithToken = useCallback(async (token: string) => {
    const res = await fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      setProfile(null);
      return null;
    }
    const data = (await res.json()) as { profile: UserProfile };
    setProfile(data.profile);
    return data.profile;
  }, []);

  const refreshProfile = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token ?? null;
    setAccessToken(token);
    if (token) {
      await fetchProfileWithToken(token);
    } else {
      setProfile(null);
    }
    setLoading(false);
  }, [fetchProfileWithToken]);

  useEffect(() => {
    refreshProfile();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const { data: sub } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        const token = session?.access_token ?? null;
        setAccessToken(token);
        if (token) {
          await fetchProfileWithToken(token);
        } else {
          setProfile(null);
        }
        setLoading(false);
      }
    );

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [fetchProfileWithToken, refreshProfile]);

  const login = useCallback(
    async (email: string, password: string): Promise<UserProfile> => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        throw new Error(
          "Supabase belum dikonfigurasi di frontend/.env.local"
        );
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error || !data.session?.access_token) {
        throw new Error(error?.message || "Email atau password salah.");
      }
      setAccessToken(data.session.access_token);
      const prof = await fetchProfileWithToken(data.session.access_token);
      if (!prof) {
        throw new Error(
          "Akun berhasil login tetapi profil tidak aktif atau tidak ditemukan."
        );
      }
      return prof;
    },
    [fetchProfileWithToken]
  );

  const registerOrganizer = useCallback(
    async (input: {
      fullName: string;
      email: string;
      password: string;
      walletAddress: string;
    }): Promise<UserProfile> => {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mendaftar akun panitia.");
      }
      // Langsung login otomatis setelah register
      return login(input.email, input.password);
    },
    [login]
  );

  const logout = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setProfile(null);
    setAccessToken(null);
  }, []);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (accessToken) {
        headers.set("Authorization", `Bearer ${accessToken}`);
      }
      if (init.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      return fetch(url, { ...init, headers });
    },
    [accessToken]
  );

  const value = useMemo(
    () => ({
      profile,
      accessToken,
      loading,
      login,
      registerOrganizer,
      logout,
      refreshProfile,
      authFetch,
    }),
    [
      profile,
      accessToken,
      loading,
      login,
      registerOrganizer,
      logout,
      refreshProfile,
      authFetch,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
