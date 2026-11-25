import { createFileRoute } from "@tanstack/react-router";
import { EntityHero } from "@/components/app/EntityHero";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { Loading } from "@/components/app/Status";
import { useMixes } from "@/lib/liner/weekly";
import { formatTotal, largeCover } from "@/lib/liner/model";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/mix/$id")({ head: pageHead("Mix"), component: Mix });

function Mix() {
  const { id } = Route.useParams();
  const { mixes, isLoading } = useMixes();
  const mix = mixes.find((m) => m.id === id);
  useBackdrop(mix?.coverUrl ? largeCover(mix.coverUrl) : undefined);
  if (isLoading) return <Loading />;
  if (!mix) return <p className="px-5 py-10 text-muted-foreground md:px-8">Este mix todavía no está disponible. Escucha algo de música y vuelve más tarde.</p>;
  return (
    <>
      <EntityHero cover={mix.coverUrl} kicker="Mix" title={mix.title} subtitle={mix.artists?.join(", ") || mix.description || ""} meta={formatTotal(mix.tracks)} tracks={mix.tracks} context={`mix:${mix.id}`} />
      <div className="px-3 pb-6 md:px-6"><TrackList tracks={mix.tracks} context={`mix:${mix.id}`} /></div>
    </>
  );
}
