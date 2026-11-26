import type { Cover } from "./cover";
import type { Track, ApiTrack } from "./track";

export interface PlaylistSummary {
  id: string;
  title: string;
  description?: string | undefined;
  revision: number;
  trackCount: number;
  durationMs: number;
  cover?: Cover | undefined;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export type ApiPlaylistSummary = PlaylistSummary;

export interface PlaylistDetails extends PlaylistSummary {
  tracks: Track[];
}

export type ApiPlaylistDetails = PlaylistDetails;

export interface UserPlaylist {
  id: string;
  title: string;
  description?: string | undefined;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  revision: number;
  trackCount?: number | undefined;
  coverUrls?: string[] | undefined;
  ownerId?: string | undefined;
  owner?: {
    id: string;
    username?: string | null | undefined;
    displayName?: string | null | undefined;
    avatarUrl?: string | null | undefined;
  };
}

export type ApiUserPlaylist = UserPlaylist;

export interface UserPlaylistItem {
  id: string;
  track: ApiTrack;
  position: number;
  addedAt: string;
}

export type ApiUserPlaylistItem = UserPlaylistItem;

export interface LikedTracksPage {
  items: { track: ApiTrack; likedAt: string }[];
  nextCursor: string | null;
}

export type ApiLikedTracksPage = LikedTracksPage;
