import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabase } from "./client";
import { isAuthConfigured } from "./config";

export interface AuthState {
  ready: boolean;
  configured: boolean;
  session: Session | null;
  user: User | null;
  providerToken: string | null;
  error: string | null;
}

const INITIAL: AuthState = {
  ready: false,
  configured: false,
  session: null,
  user: null,
  providerToken: null,
  error: null,
};

export function useAuth(): AuthState {
  const configured = isAuthConfigured();
  const [state, setState] = useState<AuthState>({
    ...INITIAL,
    configured,
    ready: !configured,
  });
  // Supabase only puts provider_token on the session emitted immediately after
  // OAuth sign-in. Later session reads can omit it, so keep the token here.
  const [providerToken, setProviderToken] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) {
      setState({ ...INITIAL, configured: false, ready: true });
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | undefined;

    const apply = (session: Session | null) => {
      if (!active) return;
      if (session?.provider_token) setProviderToken(session.provider_token);
      if (!session) setProviderToken(null);
      setState({
        ready: true,
        configured: true,
        session,
        user: session?.user ?? null,
        providerToken: session?.provider_token ?? null,
        error: null,
      });
    };

    try {
      const supabase = getSupabase();
      void supabase.auth
        .getSession()
        .then(({ data, error }) => {
          if (!active) return;
          if (data.session?.provider_token) setProviderToken(data.session.provider_token);
          if (!data.session) setProviderToken(null);
          setState({
            ready: true,
            configured: true,
            session: data.session,
            user: data.session?.user ?? null,
            providerToken: data.session?.provider_token ?? null,
            error: error?.message ?? null,
          });
        })
        .catch((error: unknown) => {
          if (!active) return;
          setState({
            ready: true,
            configured: true,
            session: null,
            user: null,
            providerToken: null,
            error: error instanceof Error ? error.message : "No se pudo leer la sesión.",
          });
        });

      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        apply(session);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch (error) {
      setState({
        ready: true,
        configured: true,
        session: null,
        user: null,
        providerToken: null,
        error: error instanceof Error ? error.message : "No se pudo iniciar la autenticación.",
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [configured]);

  return { ...state, providerToken };
}
