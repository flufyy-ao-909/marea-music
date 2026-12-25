import { useState } from "react";
import {
  Check,
  Copy,
  Gift,
  Loader2,
  MessageCircle,
  Send,
  Share2,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/app/UserAvatar";
import { AvatarFrame } from "@/components/social/AvatarFrame";
import { useMyProfile } from "@/lib/social/feed-queries";
import { INVITE_REWARDS, frameById, nextInviteReward, unlockedRewards } from "@/lib/social/badges";
import { inviteUrl } from "@/lib/social/invites";
import { useClaimInvite, useInviteStats, useTopInviters } from "@/lib/social/invites-queries";
import { cn } from "@/lib/utils";

function timeAgo(value: string): string {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return days === 1 ? "ayer" : `hace ${days} días`;
  const months = Math.round(days / 30);
  return months === 1 ? "hace un mes" : `hace ${months} meses`;
}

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
            ? "border-foreground/15 bg-foreground/[0.04]"
            : "border-foreground/[0.06] bg-transparent",
      )}
    >
      <span className="relative mt-0.5 flex shrink-0">
        {reward.frame ? (
          <AvatarFrame frameId={reward.frame} pad={3} glow={unlocked}>
            <UserAvatar
              name={reward.title.slice(0, 1)}
              accent={reward.accent ?? "#c9dd93"}
              className="size-8 text-[11px]"
            />
          </AvatarFrame>
        ) : (
          <span
            className={cn(
              "flex size-8 items-center justify-center rounded-[9px]",
              unlocked ? "bg-accent/15 text-accent" : "bg-foreground/[0.05] text-muted-foreground",
            )}
          >
            {unlocked ? <Check className="size-4" /> : <Gift className="size-4" />}
          </span>
        )}
        {unlocked && (
          <span className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full bg-accent text-background shadow">
            <Check className="size-2.5" strokeWidth={3} />
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[12.5px] font-semibold">{reward.title}</p>
          <span className="shrink-0 rounded-full bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
            {reward.at} {reward.at === 1 ? "persona" : "personas"}
          </span>
        </div>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
          {reward.description}
        </p>
        {reward.manual && (
          <p className="mt-1 inline-flex items-center gap-1 rounded-full border border-foreground/[0.08] bg-foreground/[0.04] px-2 py-0.5 text-[10px] text-muted-foreground">
            <Sparkles className="size-2.5" /> {reward.manual}
          </p>
        )}
      </div>
    </li>
  );
}

export function InvitePanel({ compact = false }: { compact?: boolean }) {
  const stats = useInviteStats();
  const top = useTopInviters();
  const claim = useClaimInvite();
  const me = useMyProfile();
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState<"link" | "code" | null>(null);

  const count = stats.data?.count ?? 0;
  const shareCode = stats.data?.code ?? "";
  const shareLink = shareCode ? inviteUrl(shareCode) : "";
  const next = nextInviteReward(count);
  const unlocked = unlockedRewards(count);
  const progress = next ? Math.min(100, Math.round((count / next.at) * 100)) : 100;
  const shareText = "Entra en Marea con mi código y descubre música sin ruido.";

  const markCopied = (kind: "link" | "code") => {
    setCopied(kind);
    setTimeout(() => setCopied(null), 1800);
  };

  const copy = async (kind: "link" | "code") => {
    const value = kind === "code" ? shareCode : shareLink;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      markCopied(kind);
      toast.success(kind === "code" ? "Código copiado" : "Enlace de invitación copiado");
    } catch {
      toast.error("No se pudo copiar. Mantén pulsado el código para copiarlo.");
    }
  };

  const share = async () => {
    if (!shareLink) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "Marea", text: shareText, url: shareLink });
        return;
      } catch {
        // The person closed the share sheet: fall back to copying.
      }
    }
    await copy("link");
  };

  const target = (network: "whatsapp" | "telegram" | "x") => {
    if (!shareLink) return undefined;
    const text = encodeURIComponent(`${shareText} ${shareCode}`.trim());
    const url = encodeURIComponent(shareLink);
    if (network === "whatsapp") return `https://wa.me/?text=${text}%20${url}`;
    if (network === "telegram") return `https://t.me/share/url?url=${url}&text=${text}`;
    return `https://twitter.com/intent/tweet?text=${text}&url=${url}`;
  };

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[18px] border border-foreground/[0.08] bg-gradient-to-br from-accent/[0.14] via-white/[0.03] to-transparent p-4">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-14 -top-16 size-44 rounded-full bg-accent/15 blur-3xl"
        />
        <div className="relative">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">
            Tu código
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copy("code")}
              disabled={!shareCode}
              className="inline-flex items-center gap-2 rounded-[8px] px-0 py-0 font-mono text-[22px] font-bold tracking-[0.04em] text-headline transition-opacity hover:opacity-80 disabled:opacity-50"
              aria-label="Copiar código"
            >
              {stats.isLoading ? "······" : shareCode || "—"}
              {copied === "code" ? (
                <Check className="size-4" />
              ) : (
                <Copy className="size-4 opacity-60" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void share()}
              disabled={!shareLink}
              className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-headline px-3 text-[12.5px] font-semibold text-background transition-transform active:scale-[0.97] disabled:opacity-40"
            >
              <Share2 className="size-3.5" /> Compartir
            </button>
          </div>
          {stats.isError && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-[9px] border border-destructive/25 bg-destructive/[0.08] px-3 py-2 text-[11.5px] text-foreground/70">
              No pudimos leer tu código de invitación.
              <button
                type="button"
                onClick={() => void stats.refetch()}
                className="font-semibold text-headline underline-offset-2 hover:underline"
              >
                Reintentar
              </button>
            </div>
          )}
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
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-foreground/[0.07]">
            <div
              className="h-full rounded-full bg-[linear-gradient(90deg,#9de6d0,#c9dd93,#f5c26b)] transition-[width] duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {(
              [
                ["whatsapp", "WhatsApp", MessageCircle],
                ["telegram", "Telegram", Send],
                ["x", "X", Share2],
              ] as const
            ).map(([network, label, Icon]) => {
              const href = target(network);
              return (
                <a
                  key={network}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  aria-disabled={!href}
                  onClick={(event) => {
                    if (!href) event.preventDefault();
                  }}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-foreground/10 bg-foreground/[0.05] px-2.5 text-[11.5px] font-medium text-foreground/75 transition-colors hover:bg-foreground/[0.1] hover:text-foreground",
                    !href && "pointer-events-none opacity-40",
                  )}
                >
                  <Icon className="size-3.5" /> {label}
                </a>
              );
            })}
            <button
              type="button"
              onClick={() => void copy("link")}
              disabled={!shareLink}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-foreground/[0.05] px-2.5 text-[11.5px] font-medium text-foreground/75 transition-colors hover:bg-foreground/[0.1] hover:text-foreground disabled:opacity-40"
            >
              {copied === "link" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied === "link" ? "Copiado" : "Copiar enlace"}
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-[18px] border border-foreground/[0.07] bg-foreground/[0.02] p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-accent" />
          <h2 className="text-[14px] font-semibold">Premios de personalización</h2>
          <span className="ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground">
            {unlocked.length}/{INVITE_REWARDS.length} desbloqueados
          </span>
        </div>
        <p className="mt-1 text-[12px] text-muted-foreground">
          Marcos animados, etiquetas y colores exclusivos. Se acumulan: el de las 30 personas se
          suma a todo lo anterior.
        </p>
        {next?.frame && (
          <div className="mt-3 flex items-center gap-3 rounded-[12px] border border-foreground/[0.08] bg-[linear-gradient(120deg,rgba(201,221,147,0.08),transparent)] p-3">
            <AvatarFrame frameId={next.frame} pad={3}>
              <UserAvatar
                name={me.data?.display_name || me.data?.username || "?"}
                accent={me.data?.accent ?? "#c9dd93"}
                className="size-11 text-[15px]"
              />
            </AvatarFrame>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
                Lo siguiente
              </p>
              <p className="truncate text-[13px] font-semibold">{next.title}</p>
              <p className="text-[11.5px] text-muted-foreground">
                A {next.at - count} {next.at - count === 1 ? "persona" : "personas"} · marco{" "}
                {frameById(next.frame).label}
              </p>
            </div>
          </div>
        )}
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

      <section className="rounded-[18px] border border-foreground/[0.07] bg-foreground/[0.02] p-4">
        <div className="flex items-center gap-2">
          <Users className="size-4 text-muted-foreground" />
          <h2 className="text-[14px] font-semibold">Ya están dentro</h2>
          <span className="ml-auto text-[11.5px] text-muted-foreground">
            {stats.data?.verified ?? 0} verificadas
          </span>
        </div>
        {stats.data?.invited.length ? (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {stats.data.invited.slice(0, compact ? 4 : 24).map((person) => (
              <li key={person.username} className="flex items-center gap-2.5">
                <UserAvatar
                  src={person.avatar_url}
                  name={person.display_name || person.username}
                  className="size-8 text-[11px]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium">
                    {person.display_name || person.username}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    @{person.username} · {timeAgo(person.created_at)}
                    {person.verified ? " · verificado" : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 rounded-[10px] border border-dashed border-foreground/[0.1] px-3 py-4 text-center text-[12px] text-muted-foreground">
            {stats.isLoading
              ? "Buscando a tus invitados…"
              : "Todavía nadie se ha unido con tu código. Manda el enlace a quien tenga buen oído."}
          </p>
        )}
      </section>

      <section className="rounded-[18px] border border-foreground/[0.07] bg-foreground/[0.02] p-4">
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
            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/\s+/g, ""))}
            maxLength={24}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="Código de invitación"
            aria-label="Código de invitación"
            className="h-10 min-w-0 flex-1 rounded-[9px] border border-foreground/10 bg-foreground/[0.04] px-3 font-mono text-[13px] uppercase outline-none transition placeholder:font-sans placeholder:normal-case placeholder:text-muted-foreground/60 focus:border-foreground/25"
          />
          <button
            type="submit"
            disabled={claim.isPending || !code.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-foreground/[0.09] px-3.5 text-[12.5px] font-semibold transition-colors hover:bg-foreground/[0.14] disabled:opacity-40"
          >
            {claim.isPending && <Loader2 className="size-3.5 animate-spin" />}
            Canjear
          </button>
        </form>
      </section>

      {!!top.data?.length && (
        <section className="rounded-[18px] border border-foreground/[0.07] bg-foreground/[0.02] p-4">
          <div className="flex items-center gap-2">
            <Trophy className="size-4 text-[#f5c26b]" />
            <h2 className="text-[14px] font-semibold">Quien más está moviendo Marea</h2>
          </div>
          <ol className="mt-3 space-y-2">
            {top.data.map((person, index) => {
              const mine = Boolean(me.data?.username) && me.data?.username === person.username;
              return (
                <li
                  key={person.username}
                  className={cn(
                    "flex items-center gap-2.5 rounded-[10px] px-1.5 py-1",
                    mine && "bg-accent/[0.08] ring-1 ring-accent/20",
                  )}
                >
                  <span className="w-4 shrink-0 text-center text-[11px] font-bold tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                  <UserAvatar
                    src={person.avatar_url}
                    name={person.display_name || person.username}
                    className="size-7 text-[10.5px]"
                  />
                  <span className="min-w-0 flex-1 truncate text-[12.5px]">
                    {person.display_name || person.username}
                    {mine && <span className="ml-1 text-[10.5px] text-accent">· tú</span>}
                  </span>
                  <span className="shrink-0 rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-muted-foreground">
                    {person.invite_count}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
