export interface Cover {
  url: string;
  width: number;
  height: number;
  fallbackUrl?: string | undefined;
}

export type ApiCover = Cover;
