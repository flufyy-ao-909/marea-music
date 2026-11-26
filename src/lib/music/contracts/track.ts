import type { Cover } from "./cover";

export interface TrackArtist {
  id: string;
  name: string;
}

export interface TrackAlbum {
  id: string;
  title: string;
}

export type TrackAudioVariant = "music-video" | "premium-only";

export interface Track {
  id: string;
  title: string;
  artists: TrackArtist[];
  album?: TrackAlbum | undefined;
  durationMs: number;
  cover?: Cover | undefined;
  explicit?: boolean | undefined;
  audioVariant?: TrackAudioVariant | undefined;
}

export interface ApiTrack extends Track {
  type?: "track" | undefined;
  viewer?: {
    liked: boolean;
  };
}

export interface TrackDetails extends Track {
  description?: string | undefined;
  releaseDate?: string | undefined;
  viewer?: {
    liked: boolean;
  };
  relatedTracks?: Track[] | undefined;
}

export type ApiTrackDetails = TrackDetails;
