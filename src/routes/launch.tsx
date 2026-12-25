import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Check, Gift, Headphones, Radio, Share2, Sparkles, Users } from "lucide-react";
import { useState } from "react";
import { UserAvatar } from "@/components/app/UserAvatar";
import { AvatarFrame } from "@/components/social/AvatarFrame";
import { FRAMES, INVITE_REWARDS } from "@/lib/social/badges";
import { launchCountdown, useLaunchStats } from "@/lib/social/launch";
import { useTopInviters } from "@/lib/social/invites-queries";
import { useAuth } from "@/lib/auth/use-auth";

const OG_IMAGE = "https://marea.flufyy.workers.dev/og/launch.jpg";

export const Route = createFileRoute("/launch")({
  head: () => ({
    meta: [
      { title: "Marea — la música vuelve a ser tuya" },
      {
        name: "description",
        content:
          "Marea es música sin ruido: radios propias, listas que se comparten y una comunidad pequeña que escucha de verdad. Entra antes del lanzamiento.",
      },
      { property: "og:title", content: "Marea — la música vuelve a ser tuya" },
      {
        property: "og:description",
        content:
          "Radios propias, listas compartidas y marcos de perfil que no se compran. Entra antes del lanzamiento.",
      },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: OG_IMAGE },
    ],
  }),
  component: LaunchPage,
});

function LaunchPage() {
  const stats = useLaunchStats();
  const { session } = useAuth();
  // The ranking RPC is authenticated-only, so a visitor does not trigger it.
  const top = useTopInviters(Boolean(session));
  const [copied, setCopied] = useState(false);
  const left = launchCountdown();

  const members = stats.data?.members ?? 0;
  const verified = stats.data?.verified ?? 0;
  const used = Math.max(0, 100 - (stats.data?.founder_slots ?? 100));

  const frames = FRAMES.filter((frame) => frame.id !== "none");

  const share = async () => {
    const url = `${window.location.origin}/launch`;
    const text = "Marea: música sin ruido. Entra antes del lanzamiento.";
    if (navigator.share) {
      try {
        await navigator.share({ title: "Marea", text, url });
        return;
      } catch {
        // Cerró la hoja de compartir: se copia el enlace.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="pb-12">
      <section className="relative overflow-hidden">
        <img
          src="/og/launch.jpg"
          alt=""
          className="absolute inset-0 size-full object-cover opacity-45"
          loading="eager"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,9,8,0.45)_0%,rgba(8,9,8,0.82)_58%,#080908_100%)]" />
        <div className="relative mx-auto max-w-4xl px-5 pb-10 pt-16 md:px-8 md:pt-24">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-headline">
            <Radio className="size-3.5" /> Campaña de lanzamiento
          </p>
          <h1 className="mt-3 max-w-2xl font-display text-[42px] font-bold leading-[0.95] tracking-[-0.05em] md:text-[68px]">
            La música vuelve a ser tuya.
          </h1>
          <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-foreground/70 md:text-[16px]">
            Sin ruido, sin anuncios y sin diez mil recomendaciones iguales. Radios que cambian cada
            semana, listas que se comparten y un perfil que se gana escuchando.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <a
              href="/"
              className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-headline px-5 text-[13.5px] font-semibold text-background transition-transform active:scale-[0.98]"
            >
              <Headphones className="size-4" /> Abrir Marea
            </a>
            <a
              href="/invite"
              className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-foreground/15 bg-foreground/[0.06] px-4 text-[13px] font-semibold text-foreground/85 transition-colors hover:bg-foreground/[0.1]"
            >
              <Gift className="size-4" /> Ver recompensas
            </a>
            <button
              type="button"
              onClick={() => void share()}
              className="inline-flex h-11 items-center gap-2 rounded-[10px] px-3 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              {copied ? <Check className="size-4 text-accent" /> : <Share2 className="size-4" />}
              {copied ? "Copiado" : "Compartir"}
            </button>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px] text-foreground/60">
            <span>
              <span className="font-display text-[22px] font-bold tabular-nums text-white">
                {members}
              </span>{" "}
              ya dentro
            </span>
            <span>
              <span className="font-display text-[22px] font-bold tabular-nums text-white">
                {verified}
              </span>{" "}
              con Discord verificado
            </span>
            <span>
              <span className="font-display text-[22px] font-bold tabular-nums text-white">
                {used}/100
              </span>{" "}
              plazas de Fundador
            </span>
          </div>

          {!left.launched && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/[0.08] px-3 py-1 text-[11.5px] text-accent">
              <Sparkles className="size-3.5" /> Faltan {left.days} días para el lanzamiento; quien
              llegue antes conserva la etiqueta OG.
            </p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-5 md:px-8">
        <div className="grid gap-2.5 sm:grid-cols-3">
          {[
            {
              icon: Radio,
              title: "Radios, no algoritmos",
              text: "Seis emisoras con carácter que rotan cada semana. Eliges una y suena algo que no habías buscado.",
            },
            {
              icon: Users,
              title: "Una comunidad pequeña",
              text: "Perfiles con gusto real, listas que se pueden abrir y un feed sin métricas de vanidad.",
            },
            {
              icon: Sparkles,
              title: "Un perfil que se gana",
              text: "Marcos animados, etiquetas y colores que salen de lo que haces, no de lo que pagas.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-[16px] border border-foreground/[0.07] bg-foreground/[0.025] p-4"
            >
              <item.icon className="size-4 text-accent" />
              <h2 className="mt-2 text-[14.5px] font-semibold">{item.title}</h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                {item.text}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-10">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
            Personalización
          </p>
          <h2 className="mt-1 font-display text-[28px] font-bold tracking-[-0.04em] md:text-[34px]">
            Marcos que se mueven, como deben.
          </h2>
          <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted-foreground">
            Aros con brillo, rotación y ornamento; se desbloquean invitando gente y se quedan en tu
            avatar en toda la app.
          </p>
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {frames.map((frame) => (
              <li
                key={frame.id}
                className="flex items-center gap-2.5 rounded-[12px] border border-foreground/[0.07] bg-foreground/[0.02] p-2.5"
              >
                <AvatarFrame frameId={frame.id} pad={3}>
                  <UserAvatar name="M" className="size-10 text-[13px]" />
                </AvatarFrame>
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-semibold">{frame.label}</p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {frame.minInvites === 0 ? "de inicio" : `${frame.minInvites} invitaciones`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-10">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
            Recompensas
          </p>
          <h2 className="mt-1 font-display text-[28px] font-bold tracking-[-0.04em] md:text-[34px]">
            Once premios, de una persona a cincuenta.
          </h2>
          <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted-foreground">
            Un marco en cada escalón no hay hueco vacío: a las 2 llega Hielo, a las 7 Bruma, a las
            15 Prisma, a las 25 Medusa y a las 50 Faro. Todo se acumula.
          </p>
          <ol className="mt-4 grid gap-2 sm:grid-cols-2">
            {INVITE_REWARDS.map((reward) => (
              <li
                key={reward.at}
                className="flex items-start gap-3 rounded-[12px] border border-foreground/[0.07] bg-foreground/[0.02] p-3"
              >
                <AvatarFrame frameId={reward.frame} pad={2}>
                  <UserAvatar
                    name={reward.title.slice(0, 1)}
                    accent={reward.accent ?? "#c9dd93"}
                    className="size-9 text-[12px]"
                  />
                </AvatarFrame>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold">
                    {reward.at} {reward.at === 1 ? "persona" : "personas"} · {reward.title}
                  </p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
                    {reward.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {!!top.data?.length && (
          <div className="mt-10">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">
              Quien está moviendo Marea
            </p>
            <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {top.data.slice(0, 6).map((person, index) => (
                <li
                  key={person.username}
                  className="flex items-center gap-2.5 rounded-[10px] border border-foreground/[0.06] px-2.5 py-1.5"
                >
                  <span className="w-4 text-center text-[11px] font-bold tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                  <UserAvatar
                    src={person.avatar_url}
                    name={person.display_name || person.username}
                    className="size-7 text-[10px]"
                  />
                  <span className="min-w-0 flex-1 truncate text-[12.5px]">
                    {person.display_name || person.username}
                  </span>
                  <span className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-muted-foreground">
                    {person.invite_count}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <section className="mt-10 overflow-hidden rounded-[18px] border border-accent/20 bg-[linear-gradient(120deg,rgba(201,221,147,0.12),rgba(143,183,255,0.06)_60%,transparent)] p-5">
          <h2 className="font-display text-[26px] font-bold tracking-[-0.04em] md:text-[30px]">
            Entra antes de que se llene.
          </h2>
          <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-foreground/65">
            Cien plazas de Fundador, etiqueta OG para siempre y los marcos de la primera temporada.
            Después de esto, Marea sigue, pero ya no es lo mismo llegar.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href="/"
              className="inline-flex h-10 items-center gap-2 rounded-[9px] bg-headline px-4 text-[13px] font-semibold text-background"
            >
              Abrir Marea <ArrowRight className="size-4" />
            </a>
            <a
              href="/invite"
              className="inline-flex h-10 items-center gap-2 rounded-[9px] border border-foreground/15 px-4 text-[13px] font-semibold text-foreground/80"
            >
              Tengo un código
            </a>
          </div>
        </section>
      </section>

      <footer className="mx-auto mt-10 flex max-w-4xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-5 text-[11.5px] text-foreground/45 md:px-8">
        <a
          href="/terms"
          className="underline-offset-4 transition-colors hover:text-foreground/80 hover:underline"
        >
          Términos
        </a>
        <a
          href="/privacy"
          className="underline-offset-4 transition-colors hover:text-foreground/80 hover:underline"
        >
          Privacidad
        </a>
        <a
          href="/age"
          className="underline-offset-4 transition-colors hover:text-foreground/80 hover:underline"
        >
          Edad y funciones sociales
        </a>
      </footer>
    </div>
  );
}
