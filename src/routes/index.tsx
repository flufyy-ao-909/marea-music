import { createFileRoute } from "@tanstack/react-router";
import { Play, RefreshCw, Shuffle } from "lucide-react";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { MixCard } from "@/components/app/MixCard";
import { ListeningNow } from "@/components/app/ListeningNow";
import { HalftoneCover } from "@/components/app/HalftoneCover";
import { TrackList } from "@/components/app/TrackList";
import { useBackdrop } from "@/components/app/Backdrop";
import {
  useDiscoveryAlbums,
  useDiscoveryTracks,
  useRecentTracks,
  useSaved,
} from "@/lib/library/queries";
import { useMixes } from "@/lib/music/weekly";
import { player } from "@/lib/player/engine";
import { getPlayerState, setPlayerState } from "@/lib/player/store";
import { coverOf } from "@/lib/music/model";
import { useT, type MessageKey } from "@/lib/i18n";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Marea — música en el navegador" }] }),
  component: Home,
});

function greetingKey(): MessageKey {
  const hour = new Date().getHours();
  return hour < 6
    ? "home.greetingNight"
    : hour < 13
      ? "home.greetingMorning"
      : hour < 20
        ? "home.greetingAfternoon"
        : "home.greetingNight";
}

function Home() {
  const t = useT();
  const { mixes, rotate } = useMixes();
  const recent = useRecentTracks();
  const popular = useDiscoveryTracks();
  const albums = useDiscoveryAlbums();
  const artists = useSaved("artists");
  const quickTracks = popular.data?.length ? popular.data : (mixes[0]?.tracks ?? []);
  const heroCover = mixes[0]?.coverUrl ?? quickTracks[0]?.coverUrl;
  const listening = (recent.tracks.length ? recent.tracks : (popular.data ?? [])).slice(0, 3);
  useBackdrop(heroCover);

  const play = (shuffle: boolean) => {
    if (!quickTracks.length) return;
    if (shuffle) {
      if (!getPlayerState().shuffle) setPlayerState({ shuffle: true });
      player().playTracks(
        quickTracks,
        Math.floor(Math.random() * quickTracks.length),
        "home:quick",
      );
      return;
    }
    player().playTracks(quickTracks, 0, "home:quick");
  };

  return (
    <div className="pb-8">
      <section className="relative overflow-hidden px-5 pb-2 pt-7 md:px-8 md:pb-1 md:pt-10">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-52 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full opacity-60 blur-[130px]"
          style={{
            background:
              "radial-gradient(closest-side, color-mix(in oklab, var(--ambient-a, #dcefa6) 24%, transparent), transparent)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 top-0 hidden h-[330px] w-[380px] md:block"
        >
          <HalftoneCover
            src={heroCover}
            background={false}
            className="absolute right-2 top-0 size-[320px] opacity-95 [mask-image:radial-gradient(circle_at_50%_50%,black_28%,rgba(0,0,0,0.6)_57%,transparent_73%)]"
          />
        </div>

        <div className="relative z-10">
          <p className="flex items-center gap-2 text-[9.5px] font-semibold uppercase tracking-[0.22em] text-white/40">
            <span className="size-1.5 rounded-full bg-headline" />
            Marea
          </p>
          <h1 className="mt-4 font-display font-extrabold leading-[0.74] tracking-[-0.07em] text-headline">
            <span className="block text-[clamp(48px,6.4vw,78px)]">Mi</span>
            <span className="block text-[clamp(72px,10vw,124px)]">Wave</span>
          </h1>
          <p className="mt-5 max-w-[330px] text-[13px] leading-relaxed text-white/45">
            {t("home.tagline", { greeting: t(greetingKey()) })}
          </p>
          <div className="mt-5 flex items-center gap-2">
            <button
              type="button"
              disabled={!quickTracks.length}
              onClick={() => play(false)}
              className="inline-flex h-9 items-center gap-2 rounded-[9px] bg-headline px-3.5 text-[12.5px] font-semibold text-[#111308] transition-transform active:scale-[0.97] disabled:opacity-40"
            >
              <Play className="size-3.5 fill-current" />
              {t("home.play")}
            </button>
            <button
              type="button"
              aria-label={t("home.shuffle")}
              disabled={!quickTracks.length}
              onClick={() => play(true)}
              className="flex size-9 items-center justify-center rounded-[9px] bg-white/[0.09] text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white disabled:opacity-40"
            >
              <Shuffle className="size-4" />
            </button>
          </div>
        </div>
      </section>

      {mixes.length > 0 && (
        <Section
          title={t("home.mixTitle")}
          subtitle={t("home.mixSubtitle")}
          className="mt-8"
          action={
            <button
              type="button"
              onClick={rotate}
              title={t("home.changeHint")}
              className="inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium text-white/50 transition-colors hover:bg-white/[0.07] hover:text-white"
            >
              <RefreshCw className="size-3.5" />
              {t("home.change")}
            </button>
          }
        >
          <Shelf>
            {mixes.map((mix, index) => (
              <MixCard key={mix.id} mix={mix} index={index} />
            ))}
          </Shelf>
        </Section>
      )}

      {listening.length > 0 && (
        <Section title={t("home.listening")} className="mt-9">
          <ListeningNow tracks={listening} context="home:listening" />
        </Section>
      )}

      {!!artists.data?.length && (
        <Section title={t("home.yourArtists")} className="mt-10">
          <Shelf>
            {artists.data.map((artist) => (
              <MediaCard
                key={artist.id}
                round
                link={{ to: "/artist/$id", params: { id: artist.id } }}
                cover={artist.coverUrl}
                title={artist.title}
                subtitle={t("common.artist")}
              />
            ))}
          </Shelf>
        </Section>
      )}

      {recent.tracks.length > 0 && (
        <Section title={t("home.recent")} className="mt-10">
          <div className="px-3 md:px-6">
            <TrackList tracks={recent.tracks.slice(0, 7)} context="recent" showAlbum={false} />
          </div>
        </Section>
      )}

      {!!popular.data?.length && (
        <Section title={t("home.discovery")} className="mt-10">
          <div className="px-3 md:px-6">
            <TrackList
              tracks={popular.data.slice(0, 8)}
              context="discovery"
              numbered
              showAlbum={false}
            />
          </div>
        </Section>
      )}

      {!!albums.data?.length && (
        <Section title={t("home.albums")} className="mt-10">
          <Shelf>
            {albums.data.map((album) => (
              <MediaCard
                key={album.id}
                link={{ to: "/album/$id", params: { id: album.id } }}
                cover={coverOf(album.cover)}
                title={album.title}
                subtitle={album.artists.map((artist) => artist.name).join(", ")}
              />
            ))}
          </Shelf>
        </Section>
      )}
    </div>
  );
}
