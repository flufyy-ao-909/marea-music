// Public chart endpoints used while the catalog transition is in progress.
// No user session, library or account data goes through this module.
import { request } from "./api";
import type { MostSavedResponse, PopularAlbumsResponse, PopularTracksResponse } from "./contracts";

export const liner = {
  popularTracks: (window = "7d", limit = 20) =>
    request<PopularTracksResponse>(`/v1/explore/popular?window=${window}&limit=${limit}`),
  popularAlbums: (window = "7d", limit = 20) =>
    request<PopularAlbumsResponse>(`/v1/explore/popular/albums?window=${window}&limit=${limit}`),
  mostSaved: (limit = 20) =>
    request<MostSavedResponse>(`/v1/explore/most-saved?type=all&limit=${limit}`),
};
