import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { authConfig, isAuthConfigured } from "./config";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!isAuthConfigured()) {
    throw new Error("Supabase no está configurado.");
  }
  if (!client) {
    client = createClient(authConfig.supabaseUrl, authConfig.supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    });
  }
  return client;
}
