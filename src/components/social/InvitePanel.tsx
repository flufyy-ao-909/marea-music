import { useState } from "react";
import { Check, Copy, Gift, Loader2, Share2, Sparkles, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { Cover } from "@/components/app/Cover";
import { INVITE_REWARDS, nextInviteReward, unlockedRewards } from "@/lib/social/badges";
import { inviteUrl } from "@/lib/social/invites";
import { useClaimInvite, useInviteStats, useTopInviters } from "@/lib/social/invites-queries";
import { cn } from "@/lib/utils";

function RewardRow({
  reward,
  unlocked,
  current,
}: {
  reward: (typeof INVITE_REWARDS)[number];
  unlocked: boolean;
  current: boolean;
}) {
  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-[12px] border p-3 transition-colors",
        unlocked
          ? "border-accent/25 bg-accent/[0.06]"
          : current
            ? "border-white/15 bg-white/[0.04]"
            : "border-white/[0.06] bg-transparent",
      )}
    >
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-[9px]",
          unlocked ? "bg-accent/15 text-accent" : "bg-white/[0.05] text-muted-foreground",
        )}
      >
        {unlocked ? <Check className="size-4" /> : <Gift className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[12.5px] font-semibold">{reward.title}</p>
          <span className="shrink-0 rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
            {reward.at} {reward.at === 1 ? "persona" : "personas"}
          </span>
        </div>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
          {reward.description}
        </p>
      </div>
    </li>
  );
}

export function InvitePanel({ compact = false }: { compact?: boolean }) {
  const stats = useInviteStats();
  const top = useTopInviters();
  const claim = useClaimInvite();
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);

  const count = stats.data?.count ?? 0;
  const shareLink = stats.data?.code ? inviteUrl(stats.data.code) : "";
  const next = nextInviteReward(count);
  const unlocked = unlockedRewards(count);
  const progress = next ? Math.min(100, Math.round((count / next.at) * 100)) : 100;

  const copy = async () => {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast.success("Enlace de invitación copiado");
    } catch {
      toast.error("No se pudo copiar. Mantén pulsado el código para copiarlo.");
    }
  };

  const share = async () => {
    if (!shareLink) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "Marea",
          text: "Entra en Marea con mi código y descubre música sin ruido.",
          url: shareLink,
        });
        return;
      } catch {
        // The person closed the share sheet: fall back to copying.
      }
    }
    await copy();
  };

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[18px] border border-white/[0.08] bg-gradient-to-br from-accent/[0.14] via-white/[0.03] to-transparent p-4">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-14 -top-16 size-44 rounded-full bg-accent/15 blur-3xl"
        />
        <div className="relative">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">
            Tu código
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[22px] font-bold tracking-[0.04em] text-headline">
              {stats.isLoading ? "······" : (stats.data?.code ?? "—")}
            </span>
            <button
              type="button"
              onClick={() => void copy()}
              disabled={!shareLink}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-white/[0.08] px-2.5 text-[12px] font-semibold transition-colors hover:bg-white/[0.14] disabled:opacity-40"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? "Copiado" : "Copiar"}
            </button>
            <button
              type="button"
              onClick={() => void share()}
              disabled={!shareLink}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-headline px-2.5 text-[12px] font-semibold text-[#111308] transition-transform active:scale-[0.97] disabled:opacity-40"
            >
              <Share2 className="size-3.5" /> Compartir
            </button>
          </div>
          <p className="mt-2 text-[12px] text-muted-foreground">
            Cada persona que entre con tu código cuenta para tus premios de personalización.
          </p>

          <div className="mt-3 flex items-end justify-between gap-2">
            <div>
              <span className="font-display text-[26px] font-bold tabular-nums">{count}</span>
              <span className="ml-1.5 text-[12.5px] text-muted-foreground">
                {count === 1 ? "persona invitada" : "personas invitadas"}
              </span>
            </div>
            {next ? (
              <span className="shrink-0 text-[11.5px] text-muted-foreground">
                {next.at - count} para {next.title}
              </span>
            ) : (
              <span className="shrink-0 text-[11.5px] text-accent">Todo desbloqueado</span>
            )}
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full bg-[linear-gradient(90deg,#9de6d0,#c9dd93,#f5c26b)] transition-[width] duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </section>

      <section className="rounded-[18px] border border-white/[0.07] bg-white/[0.02] p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-accent" />
          <h2 className="text-[14px] font-semibold">Premios de personalización</h2>
        </div>
        <p className="mt-1 text-[12px] text-muted-foreground">
          Marcos, etiquetas y colores exclusivos. El grande llega a las 10 personas.
        </p>
        <ul className="mt-3 space-y-2">
          {INVITE_REWARDS.map((reward) => (
            <RewardRow
              key={reward.at}
              reward={reward}
              unlocked={unlocked.includes(reward)}
              current={next?.at === reward.at}
            />
          ))}
        </ul>
      </section>

      {stats.data?.invited.length ? (
        <section className="rounded-[18px] border border-white/[0.07] bg-white/[0.02] p-4">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-muted-foreground" />
            <h2 className="text-[14px] font-semibold">Ya están dentro</h2>
            <span className="ml-auto text-[11.5px] text-muted-foreground">
              {stats.data.verified} verificadas
            </span>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {stats.data.invited.slice(0, compact ? 4 : 12).map((person) => (
              <li key={person.username} className="flex items-center gap-2.5">
                {person.avatar_url ? (
                  <Cover src={person.avatar_url} alt="" round className="size-8" />
                ) : (
                  <span className="flex size-8 items-center justify-center rounded-full bg-[linear-gradient(145deg,#c9dd93,#70864a)] text-[11px] font-bold text-[#14180e]">
                    {(person.display_name || person.username).slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium">
                    {person.display_name || person.username}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    @{person.username}
                    {person.verified ? " · verificado" : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-[18px] border border-white/[0.07] bg-white/[0.02] p-4">
        <div className="flex items-center gap-2">
          <Gift className="size-4 text-muted-foreground" />
          <h2 className="text-[14px] font-semibold">¿Te han invitado?</h2>
        </div>
        <p className="mt-1 text-[12px] text-muted-foreground">
          Canjea el código de quien te trajo. Solo se puede una vez por cuenta.
        </p>
        <form
          className="mt-2.5 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!code.trim()) return;
            claim.mutate(code.trim(), {
              onSuccess: (result) => {
                if (result.ok) setCode("");
              },
            });
          }}
        >
          <input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            maxLength={24}
            placeholder="Código de invitación"
            className="h-10 min-w-0 flex-1 rounded-[9px] border border-white/10 bg-white/[0.04] px-3 font-mono text-[13px] outline-none transition placeholder:font-sans placeholder:text-muted-foreground/60 focus:border-white/25"
          />
          <button
            type="submit"
            disabled={claim.isPending || !code.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-white/[0.09] px-3.5 text-[12.5px] font-semibold transition-colors hover:bg-white/[0.14] disabled:opacity-40"
          >
            {claim.isPending && <Loader2 className="size-3.5 animate-spin" />}
            Canjear
          </button>
        </form>
      </section>

      {!!top.data?.length && (
        <section className="rounded-[18px] border border-white/[0.07] bg-white/[0.02] p-4">
          <div className="flex items-center gap-2">
            <Trophy className="size-4 text-[#f5c26b]" />
            <h2 className="text-[14px] font-semibold">Quien más está moviendo Marea</h2>
          </div>
          <ol className="mt-3 space-y-2">
            {top.data.map((person, index) => (
              <li key={person.username} className="flex items-center gap-2.5">
                <span className="w-4 shrink-0 text-center text-[11px] font-bold tabular-nums text-muted-foreground">
                  {index + 1}
                </span>
                {person.avatar_url ? (
                  <Cover src={person.avatar_url} alt="" round className="size-7" />
                ) : (
                  <span className="flex size-7 items-center justify-center rounded-full bg-white/[0.07] text-[10.5px] font-bold text-white/70">
                    {(person.display_name || person.username).slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-[12.5px]">
                  {person.display_name || person.username}
                </span>
                <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-muted-foreground">
                  {person.invite_count}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
