// Liner account endpoints, same paths and payloads as tryliner/desktop src/shared/api/api.ts.
import { request } from "./api";
import type {
  DailyMixesResponse, LikedTracksPage, MostSavedResponse, PlaybackHistoryResponse, PopularAlbumsResponse,
  PopularTracksResponse, RecordPlaybackEventRequest, UserPlaylist, UserPlaylistItem,
} from "./contracts";
import { toSnapshot, type Track } from "./model";

const enc = encodeURIComponent;
export type CollectionType = "albums" | "artists" | "playlists";

export interface LinerAudioStream {
  url: string;
  expiresAt: string;
  mimeType: string;
  codec?: string;
  size: number;
}

export interface LyricsSearchResult {
  provider?: string;
  cached: boolean;
  candidate?: {
    provider: string;
    contentKind: "plain" | "line_synced" | "word_synced" | "syllable_synced";
    lyrics: { format: "plain" | "lrc" | "ttml" | "qrc" | "richsync"; content: string };
  } | null;
}

export const liner = {
  dailyMixes: () => request<DailyMixesResponse>("/v1/me/recommendations/daily-mixes"),
  popularTracks: (window = "7d", limit = 20) =>
    request<PopularTracksResponse>(`/v1/explore/popular?window=${window}&limit=${limit}`, { auth: false }),
  popularAlbums: (window = "7d", limit = 20) =>
    request<PopularAlbumsResponse>(`/v1/explore/popular/albums?window=${window}&limit=${limit}`, { auth: false }),
  mostSaved: (limit = 20) => request<MostSavedResponse>(`/v1/explore/most-saved?type=all&limit=${limit}`, { auth: false }),
  history: (limit = 30, cursor?: string) =>
    request<PlaybackHistoryResponse>(`/v1/me/history?limit=${limit}${cursor ? `&cursor=${enc(cursor)}` : ""}`),

  playlists: () => request<{ items: UserPlaylist[] }>("/v1/me/playlists"),
  playlist: (id: string) => request<{ playlist: UserPlaylist; items: UserPlaylistItem[] }>(`/v1/me/playlists/${enc(id)}`),
  createPlaylist: (input: { title: string; description?: string; isPublic?: boolean }) =>
    request<UserPlaylist>("/v1/me/playlists", { method: "POST", body: JSON.stringify(input) }),
  updatePlaylist: (id: string, input: { title?: string; description?: string | null; isPublic?: boolean }) =>
    request<UserPlaylist>(`/v1/me/playlists/${enc(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
  deletePlaylist: (id: string) => request<void>(`/v1/me/playlists/${enc(id)}`, { method: "DELETE" }),
  addToPlaylist: (playlistId: string, track: Track) => {
    const snap = toSnapshot(track);
    return request<UserPlaylistItem>(`/v1/me/playlists/${enc(playlistId)}/tracks/${enc(track.id)}`, {
      method: "POST",
      body: JSON.stringify({ track: snap, trackSnapshot: snap }),
    });
  },
  removeFromPlaylist: (playlistId: string, itemId: string) =>
    request<void>(`/v1/me/playlists/${enc(playlistId)}/items/${enc(itemId)}`, { method: "DELETE" }),

  likedTracks: (limit = 100, cursor?: string) =>
    request<LikedTracksPage>(`/v1/me/library/tracks?limit=${limit}${cursor ? `&cursor=${enc(cursor)}` : ""}`),
  like: (track: Track) => {
    const snap = toSnapshot(track);
    return request<void>(`/v1/me/library/tracks/${enc(track.id)}`, {
      method: "PUT",
      body: JSON.stringify({ track: snap, trackSnapshot: snap }),
    });
  },
  unlike: (id: string) => request<void>(`/v1/me/library/tracks/${enc(id)}`, { method: "DELETE" }),

  savedCollections: (type: CollectionType) => request<{ items: unknown[] }>(`/v1/me/library/${type}`),
  saveCollection: (type: CollectionType, id: string, snapshot: Record<string, unknown>) =>
    request<void>(`/v1/me/library/${type}/${enc(id)}`, { method: "PUT", body: JSON.stringify({ snapshot }) }),
  removeCollection: (type: CollectionType, id: string) =>
    request<void>(`/v1/me/library/${type}/${enc(id)}`, { method: "DELETE" }),

  playback: (trackId: string) => request<LinerAudioStream>(`/v1/tracks/${enc(trackId)}/playback`, { method: "POST", body: "{}" }),
  recordPlayback: (payload: RecordPlaybackEventRequest) =>
    request<void>("/v1/me/playback/events", { method: "POST", body: JSON.stringify(payload) }),
  lyrics: (title: string, artist: string, durationMs?: number) => {
    const p = new URLSearchParams({ title: title.trim(), artist: artist.trim() });
    if (durationMs && durationMs > 0) p.set("durationMs", String(Math.round(durationMs)));
    return request<LyricsSearchResult>(`/v1/me/lyrics/search?${p.toString().replace(/\+/g, "%20")}`);
  },
};
