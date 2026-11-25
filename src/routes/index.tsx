import { createFileRoute, Link } from "@tanstack/react-router";
import { Play, Search } from "lucide-react";
import { Cover } from "@/components/app/Cover";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import { usePopularAlbums, usePopularTracks, useRecentTracks, useSaved } from "@/lib/liner/queries";
import { useMixes } from "@/lib/liner/weekly";
import { player } from "@/lib/player/engine";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({ head: pageHead("Inicio"), component: Home });

function greeting() {
  const h = new Date().getHours();
  return h < 6 ? "Buenas noches" : h < 13 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches";
}

function Home() {
  const { mixes } = useMixes();
  const recent = useRecentTracks();
  const popular = usePopularTracks();
  const albums = usePopularAlbums();
  const artists = useSaved("artists");
  const quickTracks = popular.data?.length ? popular.data : (mixes[0]?.tracks ?? []);
  const featured = quickTracks[0];
  useBackdrop(mixes[0]?.coverUrl ?? featured?.coverUrl);
  return (
    <div className="pb-6">
      <section className="relative mx-4 mt-4 overflow-hidden rounded-[24px] border border-white/[0.08] bg-gradient-to-br from-accent/20 via-white/[0.045] to-[#0b0c10] p-5 shadow-[0_30px_80px_-45px_rgba(0,0,0,0.95)] md:mx-8 md:min-h-[214px] md:p-8">
        {featured?.coverUrl && (
          <img
            aria-hidden
            src={featured.coverUrl}
            alt=""
            draggable={false}
            className="pointer-events-none absolute inset-y-0 right-0 h-full w-3/4 scale-110 object-cover opacity-30 saturate-125 blur-2xl [mask-image:linear-gradient(to_left,black,transparent)]"
          />
        )}
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-accent/20 blur-[70px]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 size-64 rounded-full bg-[oklch(0.5_0.16_300)]/15 blur-[80px]" />
        <img src="/liner-icon.png" alt="" className="pointer-events-none absolute -right-5 -top-7 size-36 rotate-12 opacity-[0.06] md:size-52" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Tu música en Liner Web</p>
            <h1 className="mt-2 max-w-xl text-[34px] font-bold leading-[1.02] tracking-[-0.04em] md:text-[52px]">{greeting()}</h1>
            <p className="mt-2 max-w-md text-[14px] leading-relaxed text-white/55">
              Tu biblioteca, tus mixes y letras que siguen cada palabra. Sin ruido.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!quickTracks.length}
                onClick={() => player().playTracks(quickTracks, 0, "home:quick")}
                className="inline-flex h-11 items-center gap-2 rounded-[12px] bg-foreground px-4 text-[14px] font-semibold text-background transition-transform active:scale-[0.98] disabled:opacity-40"
              >
                <Play className="size-4 fill-current" /> Reproducir
              </button>
              <Link
                to="/search"
                className="inline-flex h-11 items-center gap-2 rounded-[12px] border border-white/10 bg-white/[0.06] px-4 text-[14px] font-semibold text-foreground backdrop-blur-xl transition-colors hover:bg-white/[0.1]"
              >
                <Search className="size-4" /> Buscar música
              </Link>
            </div>
          </div>

          {featured && (
            <button
              type="button"
              onClick={() => player().playTracks(quickTracks, 0, "home:featured")}
              className="group relative hidden w-full max-w-[370px] shrink-0 items-center gap-4 overflow-hidden rounded-[20px] border border-white/[0.12] bg-white/[0.055] p-3 text-left backdrop-blur-xl transition-all hover:border-white/20 hover:bg-white/[0.09] md:flex"
              aria-label={`Reproducir ${featured.title}`}
            >
              <div className="relative size-[112px] shrink-0">
                <Cover src={featured.coverUrl} alt={featured.title} className="size-full rounded-[14px] shadow-[0_16px_35px_-15px_rgba(0,0,0,0.9)]" />
                <span className="absolute inset-0 flex items-center justify-center rounded-[14px] bg-gradient-to-t from-black/45 via-black/5 to-transparent">
                  <span className="absolute bottom-2 left-2 flex size-8 items-center justify-center rounded-full bg-white text-black shadow-xl transition-transform group-hover:scale-105">
                    <Play className="size-4 fill-current" />
                  </span>
                </span>
              </div>
              <span className="min-w-0 flex-1 pb-1">
                <span className="block text-[9px] font-bold uppercase tracking-[0.18em] text-white/45">Destacado</span>
                <span className="mt-1.5 block line-clamp-2 text-[17px] font-semibold leading-tight tracking-[-0.015em]">{featured.title}</span>
                <span className="mt-1 block truncate text-[12.5px] text-white/55">{featured.artists}</span>
                <span className="mt-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
                  <span className="size-1 rounded-full bg-white/55" /> Escuchar ahora
                </span>
              </span>
            </button>
          )}
        </div>
      </section>
      {mixes.length > 0 && (
        <Section title="Hechos para ti">
          <Shelf>
            {mixes.map((m) => (
              <MediaCard key={m.id} size="lg" link={{ to: "/mix/$id", params: { id: m.id } }} cover={m.coverUrl} title={m.title}
                subtitle={m.artists?.join(", ") || m.description || ""} onPlay={() => player().playTracks(m.tracks, 0, `mix:${m.id}`)} />
            ))}
          </Shelf>
        </Section>
      )}
      {!!artists.data?.length && (
        <Section title="Tus artistas favoritos">
          <Shelf>
            {artists.data.map((a) => (
              <MediaCard key={a.id} round link={{ to: "/artist/$id", params: { id: a.id } }} cover={a.coverUrl} title={a.title} subtitle="Artista" />
            ))}
          </Shelf>
        </Section>
      )}
      {recent.tracks.length > 0 && (
        <Section title="Escuchado hace poco">
          <div className="px-3 md:px-6"><TrackList tracks={recent.tracks.slice(0, 8)} context="recent" showAlbum={false} /></div>
        </Section>
      )}
      {!!popular.data?.length && (
        <Section title="Popular esta semana">
          <div className="px-3 md:px-6"><TrackList tracks={popular.data.slice(0, 10)} context="popular" numbered showAlbum={false} /></div>
        </Section>
      )}
      {!!albums.data?.length && (
        <Section title="Álbumes populares">
          <Shelf>
            {albums.data.map((a) => (
              <MediaCard key={a.id} link={{ to: "/album/$id", params: { id: a.id } }} cover={a.coverUrl ?? undefined} title={a.title} subtitle={a.artist} />
            ))}
          </Shelf>
        </Section>
      )}
    </div>
  );
}
