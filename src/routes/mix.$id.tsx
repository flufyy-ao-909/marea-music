import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { EntityHero } from "@/components/app/EntityHero";
import { BanListButton } from "@/components/app/BanListButton";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { EmptyState, Loading } from "@/components/app/Status";
import { useMixes } from "@/lib/music/weekly";
import { formatTotal, largeCover } from "@/lib/music/model";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/mix/$id")({ head: pageHead("Mix"), component: Mix });

function Mix() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { mixes, isLoading } = useMixes();
  const mix = mixes.find((m) => m.id === id);
  useBackdrop(mix?.coverUrl ? largeCover(mix.coverUrl) : undefined);
  if (isLoading) return <Loading />;
  if (!mix)
    return (
      <EmptyState
        icon={<Sparkles className="size-5" />}
        title="Este mix no está disponible"
        text="Escucha algo de música y vuelve más tarde; Marea lo preparará para ti."
        action={
          <Link
            to="/"
            className="inline-flex h-9 items-center rounded-[10px] bg-foreground px-4 text-[13px] font-semibold text-background"
          >
            Volver al inicio
          </Link>
        }
      />
    );
  return (
    <>
      <EntityHero
        cover={mix.coverUrl}
        kicker="Mi Wave"
        title={mix.title}
        subtitle={mix.artists?.join(", ") || mix.description || ""}
        meta={formatTotal(mix.tracks)}
        tracks={mix.tracks}
        context={`mix:${mix.id}`}
        actions={
          <BanListButton
            tracks={mix.tracks}
            onBanned={() => {
              void navigate({ to: "/" });
            }}
          />
        }
      />
      <div className="px-3 pb-6 md:px-6">
        <TrackList tracks={mix.tracks} context={`mix:${mix.id}`} />
      </div>
    </>
  );
}
