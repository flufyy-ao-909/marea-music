// Server-side port of tryliner/desktop src/shared/youtube/innertube/innertubeClient.ts.
// Runs inside the catalog server function (browsers cannot call YouTube Music directly).
// No YouTube account is used: anonymous WEB_REMIX requests only.

export type InnertubeEndpoint = "search" | "browse" | "next";

export interface InnertubeProfile {
  clientName: string;
  clientVersion: string;
  clientIdHeader: string;
  origin: string;
}

export const WEB_REMIX_PROFILE: InnertubeProfile = {
  clientName: "WEB_REMIX",
  clientVersion: "1.20260911.08.00",
  clientIdHeader: "67",
  origin: "https://music.youtube.com",
};

export const WEB_PROFILE: InnertubeProfile = {
  clientName: "WEB",
  clientVersion: "2.20260910.00.00",
  clientIdHeader: "1",
  origin: "https://www.youtube.com",
};

const INNERTUBE_TIMEOUT_MS = 12_000;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

export class InnertubeError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "InnertubeError";
  }
}

export interface InnertubeRequestOptions {
  profile?: InnertubeProfile;
  signal?: AbortSignal | undefined;
}

export async function postInnertube(
  endpoint: InnertubeEndpoint,
  body: Record<string, unknown>,
  options: InnertubeRequestOptions = {},
): Promise<unknown> {
  const profile = options.profile ?? WEB_REMIX_PROFILE;
  const url = `${profile.origin}/youtubei/v1/${endpoint}?prettyPrint=false`;
  const payload = {
    ...body,
    context: {
      client: {
        clientName: profile.clientName,
        clientVersion: profile.clientVersion,
        hl: "en",
        gl: "US",
      },
      user: { lockedSafetyMode: false },
    },
  };
  const timeout = AbortSignal.timeout(INNERTUBE_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": USER_AGENT,
        origin: profile.origin,
        "x-youtube-client-name": profile.clientIdHeader,
        "x-youtube-client-version": profile.clientVersion,
        "x-origin": profile.origin,
      },
      body: JSON.stringify(payload),
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    });
  } catch {
    throw new InnertubeError("YouTube Music is unreachable.", 0);
  }
  if (!response.ok) {
    throw new InnertubeError(
      `YouTube Music ${endpoint} failed with HTTP ${response.status}.`,
      response.status,
    );
  }
  try {
    return (await response.json()) as unknown;
  } catch {
    throw new InnertubeError(`YouTube Music ${endpoint} returned invalid JSON.`, 502);
  }
}
