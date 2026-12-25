import { createFileRoute } from "@tanstack/react-router";
import { Play, RefreshCw, SlidersHorizontal } from "lucide-react";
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
import { coverOf } from "@/lib/music/model";
import { useT } from "@/lib/i18n";
import { setUi } from "@/lib/ui-state";
import { LaunchStrip } from "@/components/social/LaunchStrip";
import { useMyProfile } from "@/lib/social/feed-queries";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Marea — música en el navegador" }] }),
  component: Home,
});

function Home() {
  const t = useT();
  const profile = useMyProfile();
  const { mixes, rotate } = useMixes();
  const recent = useRecentTracks();
  const popular = useDiscoveryTracks();
  const albums = useDiscoveryAlbums();
  const artists = useSaved("artists");
  const quickTracks = popular.data?.length ? popular.data : (mixes[0]?.tracks ?? []);
  const heroCover = mixes[0]?.coverUrl ?? quickTracks[0]?.coverUrl;
  const listening = (recent.tracks.length ? recent.tracks : (popular.data ?? [])).slice(0, 3);
  useBackdrop(heroCover);

  const play = () => {
    if (!quickTracks.length) return;
    player().playTracks(quickTracks, 0, "home:quick");
  };

  return (
    <div className="pb-8">
      <section className="relative px-5 pb-2 pt-6 md:px-7 md:pb-1 md:pt-7">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-44 left-1/2 h-[420px] w-[760px] -translate-x-1/2 rounded-full opacity-45 blur-[110px]"
          style={{
            background:
              "radial-gradient(closest-side, color-mix(in oklab, var(--ambient-a, #dcefa6) 16%, transparent), transparent)",
          }}
        />
        <div className="pointer-events-none absolute right-0 top-0 hidden w-[300px] flex-col items-center pt-1 md:flex">
          <HalftoneCover
            src={heroCover}
            background={false}
            className="size-[200px] opacity-90 [mask-image:radial-gradient(circle_at_50%_50%,black_30%,rgba(0,0,0,0.55)_58%,transparent_73%)]"
          />
          <button
            type="button"
            onClick={() => setUi({ tasteOpen: true })}
            className="pointer-events-auto -mt-1 rounded-full bg-foreground/[0.06] px-2.5 py-1 text-[10px] font-medium text-foreground/65 backdrop-blur-sm transition-colors hover:bg-foreground/[0.1] hover:text-foreground"
          >
            {t("home.configure")}
          </button>
        </div>

        <div className="relative z-10">
          <h1 className="font-display font-semibold leading-[0.94] tracking-[-0.05em]">
            <span className="block text-[clamp(32px,3.4vw,44px)] text-[#f0f1ea]">
              {t("home.waveFirst")}
            </span>
            <span className="block bg-[linear-gradient(180deg,#f2fae0_0%,#e4f5bd_55%,#cfe88e_100%)] bg-clip-text text-[clamp(50px,5.8vw,76px)] text-transparent">
              {t("home.waveSecond")}
            </span>
          </h1>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={!quickTracks.length}
              onClick={play}
              className="inline-flex h-9 min-w-[92px] items-center justify-center gap-1.5 rounded-[6px] bg-headline px-4 text-[12.5px] font-semibold text-background transition duration-200 active:scale-[0.97] disabled:opacity-40 md:h-8 md:min-w-[84px] md:px-3.5 md:text-[12px]"
            >
              <Play className="size-3 fill-current" />
              {t("home.play")}
            </button>
            <button
              type="button"
              aria-label={t("settings.taste")}
              title={t("settings.taste")}
              onClick={() => setUi({ tasteOpen: true })}
              className="flex size-9 items-center justify-center rounded-[6px] bg-foreground/[0.07] text-foreground/70 transition-colors hover:bg-foreground/[0.11] hover:text-foreground md:size-8"
            >
              <SlidersHorizontal className="size-[15px]" />
            </button>
          </div>
        </div>
      </section>

      {profile.data?.age_verified_at && <LaunchStrip />}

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
              className="inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium text-foreground/45 transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
            >
              <RefreshCw className="size-3" />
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
        <Section title={t("home.listening")} className="mt-8">
          <ListeningNow tracks={listening} context="home:listening" />
        </Section>
      )}

      {!!artists.data?.length && (
        <Section title={t("home.yourArtists")} className="mt-8">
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
        <Section title={t("home.recent")} className="mt-8">
          <div className="px-2 md:px-5">
            <TrackList tracks={recent.tracks.slice(0, 7)} context="recent" showAlbum={false} />
          </div>
        </Section>
      )}

      {!!popular.data?.length && (
        <Section title={t("home.discovery")} className="mt-8">
          <div className="px-2 md:px-5">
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
        <Section title={t("home.albums")} className="mt-8">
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
