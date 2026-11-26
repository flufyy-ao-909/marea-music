import { supabase } from "@/integrations/supabase/client";
import { authConfig, isAuthConfigured } from "./config";
import { discordGuildIds } from "./discord.functions";

export type SocialProvider = "google" | "discord";

function origin(): string {
  return typeof window === "undefined" ? "" : `${window.location.origin}/`;
}

export async function signOut(): Promise<void> {
  if (!isAuthConfigured()) return;
  await supabase.auth.signOut();
}

export async function signInWithSocial(provider: SocialProvider): Promise<void> {
  if (!isAuthConfigured()) throw new Error("Supabase no está configurado.");
  const options: {
    redirectTo: string;
    scopes?: string;
  } = { redirectTo: origin() };
  if (provider === "discord") {
    // `guilds` lets the app show the user's Discord communities and, when a
    // guild ID is configured, confirm that they belong to Marea's server.
    options.scopes = "identify email guilds";
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options,
  });
  if (error) throw error;
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (!isAuthConfigured()) throw new Error("Supabase no está configurado.");
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin()}settings`,
  });
  if (error) throw error;
}

export async function checkDiscordMembership(
  providerToken: string | null | undefined,
): Promise<boolean | null> {
  if (!authConfig.discordGuildId || !providerToken) return null;
  try {
    const result = await discordGuildIds({ data: { token: providerToken } });
    if (!result.ok) return null;
    return result.ids.includes(authConfig.discordGuildId);
  } catch {
    return null;
  }
}
