import { getSupabase } from "./client";
import { isAuthConfigured } from "./config";

export type SocialProvider = "google" | "discord";

const OAUTH_PROVIDER_KEY = "marea:last-oauth-provider";

function origin(): string {
  return typeof window === "undefined" ? "" : `${window.location.origin}/`;
}

function rememberOAuthProvider(provider: SocialProvider): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(OAUTH_PROVIDER_KEY, provider);
  } catch {
    // Storage can be unavailable in private mode; the sign-in still works.
  }
}

export function lastOAuthProvider(): SocialProvider | null {
  if (typeof window === "undefined") return null;
  try {
    const provider = window.sessionStorage.getItem(OAUTH_PROVIDER_KEY);
    return provider === "google" || provider === "discord" ? provider : null;
  } catch {
    return null;
  }
}

export async function signOut(): Promise<void> {
  if (!isAuthConfigured()) return;
  await getSupabase().auth.signOut();
}

export async function signInWithSocial(provider: SocialProvider): Promise<void> {
  if (!isAuthConfigured()) throw new Error("Supabase no está configurado.");
  const options: {
    redirectTo: string;
    scopes?: string;
  } = { redirectTo: origin() };
  if (provider === "discord") {
    // `guilds.join` is required by the bot's add-member endpoint. Signing in
    // with Discord is what gives the app an OAuth token the bot can verify.
    options.scopes = "identify email guilds guilds.join";
  }
  rememberOAuthProvider(provider);
  const { error } = await getSupabase().auth.signInWithOAuth({
    provider,
    options,
  });
  if (error) throw error;
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (!isAuthConfigured()) throw new Error("Supabase no está configurado.");
  const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: `${origin()}settings`,
  });
  if (error) throw error;
}

export async function linkDiscord(): Promise<void> {
  if (!isAuthConfigured()) throw new Error("Supabase no está configurado.");
  const { error } = await getSupabase().auth.linkIdentity({
    provider: "discord",
    options: {
      redirectTo: origin(),
      scopes: "identify email guilds guilds.join",
    },
  });
  if (error) throw error;
}
