// The weekly mix is built on the client from the last seven days of local
// playback history plus liked songs. No provider account is involved.
import { useMemo } from "react";
import {
  useDailyMixes,
  useDislikedTracks,
  useHistory,
  useLikedTracks,
  type DailyMix,
} from "@/lib/library/queries";
import type { Track } from "./model";
import { rotateMixes, useMixRotation } from "./rotation";

function playable(tracks: Track[], blocked: Set<string>): Track[] {
  return tracks.filter((track) => track.id && !blocked.has(track.id));
}

export function useWeeklyMix(blocked: Set<string>): DailyMix | null {
  const history = useHistory();
  const liked = useLikedTracks();
  return useMemo(() => {
    const since = Date.now() - 7 * 864e5;
    const counts = new Map<string, { track: Track; n: number }>();
    for (const item of history.data ?? []) {
      if (Date.parse(item.listenedAt) < since) continue;
      const track = item.track;
      if (!track.id || blocked.has(track.id)) continue;
      const hit = counts.get(track.id);
      if (hit) hit.n++;
      else counts.set(track.id, { track, n: 1 });
    }
    const top = [...counts.values()].sort((a, b) => b.n - a.n).map((entry) => entry.track);
    const seen = new Set(top.map((track) => track.id));
    const extra = playable(
      (liked.data ?? []).filter((track) => !seen.has(track.id)),
      blocked,
    );
    const tracks = [...top, ...extra].slice(0, 30);
    if (tracks.length < 2) return null;
    const artists = [
      ...new Set(
        tracks.flatMap(
          (track) => track.artistList?.map((artist) => artist.name) ?? [track.artists],
        ),
      ),
    ].slice(0, 4);
    return {
      id: "weekly",
      title: "Semanal",
      description: "Lo más escuchado estos siete días y tus favoritas.",
      artists,
      coverUrl: tracks[0]?.coverUrl ?? "",
      tracks,
    };
  }, [history.data, liked.data, blocked]);
}

export function useMixes() {
  const rotation = useMixRotation();
  const daily = useDailyMixes(rotation);
  const disliked = useDislikedTracks();
  const blocked = useMemo(
    () => new Set((disliked.data ?? []).map((track) => track.id)),
    [disliked.data],
  );
  const weekly = useWeeklyMix(blocked);

  const mixes = useMemo(
    () =>
      [...daily.data, ...(weekly ? [weekly] : [])]
        .map((mix) => ({ ...mix, tracks: playable(mix.tracks, blocked) }))
        .filter((mix) => mix.tracks.length >= 2),
    [daily.data, weekly, blocked],
  );

  return {
    mixes,
    isLoading: daily.isLoading,
    rotate: rotateMixes,
  };
}
