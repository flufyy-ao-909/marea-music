import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth/use-auth";
import { feedKeys } from "./feed-queries";
import { claimInvite, getInviteStats, listTopInviters, type ClaimInviteResult } from "./invites";

export const inviteKeys = {
  all: ["social", "invites"] as const,
  stats: ["social", "invites", "stats"] as const,
  top: ["social", "invites", "top"] as const,
};

export function useInviteStats() {
  const signedIn = Boolean(useAuth().user?.id);
  return useQuery({
    queryKey: inviteKeys.stats,
    enabled: signedIn,
    queryFn: getInviteStats,
    staleTime: 60_000,
  });
}

export function useTopInviters(enabled = true) {
  return useQuery({
    queryKey: inviteKeys.top,
    queryFn: () => listTopInviters(10),
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function useClaimInvite() {
  const qc = useQueryClient();
  return useMutation<ClaimInviteResult, unknown, string>({
    mutationFn: claimInvite,
    onSuccess: (result) => {
      if (result.ok) {
        toast.success("¡Invitación canjeada! Tu invitador acaba de sumar una persona.");
      } else if (result.reason === "already") {
        toast.info("Esta cuenta ya fue invitada por alguien.");
      } else if (result.reason === "own_code") {
        toast.error("Ese es tu propio código.");
      } else {
        toast.error("Ese código no existe.");
      }
      void qc.invalidateQueries({ queryKey: inviteKeys.stats });
      void qc.invalidateQueries({ queryKey: inviteKeys.top });
      void qc.invalidateQueries({ queryKey: feedKeys.me });
      void qc.invalidateQueries({ queryKey: feedKeys.badgeProgress });
    },
    onError: () => toast.error("No se pudo canjear la invitación."),
  });
}
