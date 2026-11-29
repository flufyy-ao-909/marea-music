import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getSupabase } from "@/lib/auth/client";
import { qk } from "@/lib/library/queries";

export interface LaunchStats {
  members: number;
  verified: number;
  invites: number;
  founder_slots: number;
}

/** Accounts created before this date keep the OG tag. */
export const LAUNCH_AT = new Date("2027-01-01T00:00:00Z");

export async function getLaunchStats(): Promise<LaunchStats> {
  const { data, error } = await getSupabase().rpc("launch_stats");
  if (error) throw error;
  const raw = (data ?? {}) as Record<string, unknown>;
  const number = (key: string) => (typeof raw[key] === "number" ? (raw[key] as number) : 0);
  return {
    members: number("members"),
    verified: number("verified"),
    invites: number("invites"),
    founder_slots: number("founder_slots"),
  };
}

export function useLaunchStats() {
  return useQuery({
    queryKey: ["social", "launch-stats"],
    queryFn: getLaunchStats,
    staleTime: 60_000,
  });
}

export function launchCountdown(now = Date.now()): {
  days: number;
  hours: number;
  minutes: number;
  launched: boolean;
} {
  const diff = LAUNCH_AT.getTime() - now;
  if (diff <= 0) return { days: 0, hours: 0, minutes: 0, launched: true };
  return {
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor((diff % 86_400_000) / 3_600_000),
    minutes: Math.floor((diff % 3_600_000) / 60_000),
    launched: false,
  };
}

// ---- favorites import -------------------------------------------------------

export interface ImportStats {
  imported: number;
  last_at: string | null;
}

export async function getImportStats(): Promise<ImportStats> {
  const { data, error } = await getSupabase()
    .from("library_likes")
    .select("liked_at")
    .order("liked_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return {
    imported: 0,
    last_at: (data as { liked_at?: string } | null)?.liked_at ?? null,
  };
}

export function useImportStats() {
  return useQuery({
    queryKey: ["library", "import-stats"],
    queryFn: getImportStats,
    staleTime: 5 * 60_000,
  });
}

export function useRefreshAfterImport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => undefined,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.library });
      void qc.invalidateQueries({ queryKey: ["social"] });
      toast.success("Tus favoritos ya están en Marea");
    },
  });
}
