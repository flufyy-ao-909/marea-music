// The weekly mix is built on the client from the last seven days of local
// playback history plus liked songs. No provider account is involved.
import { useMemo } from "react";
import { useDailyMixes, useHistory, useLikedTracks, type DailyMix } from "@/lib/library/queries";
import type { Track } from "./model";

export function useWeeklyMix(): DailyMix | null {
  const history = useHistory();
  const liked = useLikedTracks();
  return useMemo(() => {
    const since = Date.now() - 7 * 864e5;
    const counts = new Map<string, { track: Track; n: number }>();
    for (const item of history.data ?? []) {
      if (Date.parse(item.listenedAt) < since) continue;
      const track = item.track;
      if (!track.id) continue;
      const hit = counts.get(track.id);
      if (hit) hit.n++;
      else counts.set(track.id, { track, n: 1 });
    }
    const top = [...counts.values()].sort((a, b) => b.n - a.n).map((entry) => entry.track);
    const seen = new Set(top.map((track) => track.id));
    const extra = (liked.data ?? []).filter((track) => !seen.has(track.id));
    const tracks = [...top, ...extra].slice(0, 30);
    if (!tracks.length) return null;
    const artists = [
      ...new Set(
        tracks.flatMap(
          (track) => track.artistList?.map((artist) => artist.name) ?? [track.artists],
        ),
      ),
    ].slice(0, 4);
    return {
      id: "weekly",
      title: "Weekly Mix",
      description: "Lo más escuchado esta semana y tus favoritas.",
      artists,
      coverUrl: tracks[0]?.coverUrl ?? "",
      tracks,
    };
  }, [history.data, liked.data]);
}

export function useMixes() {
  const daily = useDailyMixes();
  const weekly = useWeeklyMix();
  return {
    mixes: [...(daily.data ?? []), ...(weekly ? [weekly] : [])],
    isLoading: daily.isLoading,
  };
}
