import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { isAuthConfigured } from "./config";

export interface AuthState {
  ready: boolean;
  configured: boolean;
  session: Session | null;
  user: User | null;
  error: string | null;
}

const INITIAL: AuthState = {
  ready: false,
  configured: false,
  session: null,
  user: null,
  error: null,
};

export function useAuth(): AuthState {
  const configured = isAuthConfigured();
  const [state, setState] = useState<AuthState>({
    ...INITIAL,
    configured,
    ready: !configured,
  });

  useEffect(() => {
    if (!configured) {
      setState({ ...INITIAL, configured: false, ready: true });
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | undefined;

    const apply = (session: Session | null) => {
      if (!active) return;
      setState({
        ready: true,
        configured: true,
        session,
        user: session?.user ?? null,
        error: null,
      });
    };

    try {
      void supabase.auth
        .getSession()
        .then(({ data, error }) => {
          if (!active) return;
          setState({
            ready: true,
            configured: true,
            session: data.session,
            user: data.session?.user ?? null,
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
        error: error instanceof Error ? error.message : "No se pudo iniciar la autenticación.",
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [configured]);

  return state;
}
