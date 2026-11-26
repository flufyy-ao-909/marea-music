function envValue(name: string): string {
  const meta = import.meta.env as Record<string, string | undefined>;
  const fromMeta = meta[name];
  if (fromMeta) return fromMeta;
  if (typeof process !== "undefined") return process.env[name] ?? "";
  return "";
}

export const authConfig = {
  supabaseUrl: envValue("VITE_SUPABASE_URL") || envValue("SUPABASE_URL"),
  supabaseKey: envValue("VITE_SUPABASE_PUBLISHABLE_KEY") || envValue("SUPABASE_PUBLISHABLE_KEY"),
  discordInviteUrl: envValue("VITE_DISCORD_INVITE_URL"),
  discordGuildId: envValue("VITE_DISCORD_GUILD_ID"),
};

export function isAuthConfigured(): boolean {
  return Boolean(authConfig.supabaseUrl && authConfig.supabaseKey);
}

export function authSetupMessage(): string {
  return "Las cuentas de Marea todavía no están conectadas. Activa Supabase en Lovable Cloud y define VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.";
}
