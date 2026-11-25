// Liner only serves Daily Mixes, so the Weekly Mix is built on the client from the last
// seven days of playback history plus liked songs.
import { useMemo } from "react";
import { toClientTrack, type Track } from "./model";
import { useDailyMixes, useHistory, useLikedTracks, type DailyMix } from "./queries";

export function useWeeklyMix(): DailyMix | null {
  const history = useHistory();
  const liked = useLikedTracks();
  return useMemo(() => {
    const since = Date.now() - 7 * 864e5;
    const counts = new Map<string, { track: Track; n: number }>();
    for (const item of history.data ?? []) {
      if (Date.parse(item.listenedAt) < since) continue;
      const track = toClientTrack(item.track);
      if (!track.id) continue;
      const hit = counts.get(track.id);
      if (hit) hit.n++;
      else counts.set(track.id, { track, n: 1 });
    }
    const top = [...counts.values()].sort((a, b) => b.n - a.n).map((e) => e.track);
    const seen = new Set(top.map((t) => t.id));
    const extra = (liked.data ?? []).filter((t) => !seen.has(t.id));
    const tracks = [...top, ...extra].slice(0, 30);
    if (!tracks.length) return null;
    const artists = [...new Set(tracks.flatMap((t) => t.artistList?.map((a) => a.name) ?? [t.artists]))].slice(0, 4);
    return { id: "weekly", title: "Weekly Mix", description: "Lo más escuchado esta semana y tus favoritas.", artists, coverUrl: tracks[0]?.coverUrl ?? "", tracks };
  }, [history.data, liked.data]);
}

export function useMixes() {
  const daily = useDailyMixes();
  const weekly = useWeeklyMix();
  return { mixes: [...(daily.data ?? []), ...(weekly ? [weekly] : [])], isLoading: daily.isLoading };
}
