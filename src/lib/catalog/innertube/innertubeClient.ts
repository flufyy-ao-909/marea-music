// Server-side YouTube Music client used by the catalog server function
// (browsers cannot call YouTube Music directly).
// No YouTube account is used: anonymous WEB_REMIX requests only.
//
// YouTube rejects requests from datacenter addresses when the client version is
// old or when there is no visitor identity, and it answers `search` with a bare
// 403. The version, the public web API key and the visitor id are therefore read
// from the music.youtube.com home page (cached for a few hours) instead of
// being fixed constants that age badly.

export type InnertubeEndpoint = "search" | "browse" | "next";

export interface InnertubeProfile {
  clientName: string;
  clientVersion: string;
  clientIdHeader: string;
  origin: string;
  apiKey?: string;
}

export const WEB_REMIX_PROFILE: InnertubeProfile = {
  clientName: "WEB_REMIX",
  clientVersion: "1.20261213.16.00",
  clientIdHeader: "67",
  origin: "https://music.youtube.com",
  apiKey: "AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30",
};

export const WEB_PROFILE: InnertubeProfile = {
  clientName: "WEB",
  clientVersion: "2.20261222.00.00",
  clientIdHeader: "1",
  origin: "https://www.youtube.com",
  apiKey: "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8",
};

const INNERTUBE_TIMEOUT_MS = 12_000;
const CONFIG_TIMEOUT_MS = 6_000;
const CONFIG_TTL_MS = 6 * 60 * 60 * 1000;
const CONFIG_RETRY_MS = 60 * 1000;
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

interface ClientConfig {
  version: string;
  apiKey: string;
  visitorData: string;
  cookie: string;
}

// The home page hands out an anonymous session as cookies (VISITOR_INFO1_LIVE
// and friends). YouTube answers its search endpoint with a 403 "Sorry..." page
// to datacenter addresses that only send a visitor id, and accepts the same
// request once those cookies travel with it.
function cookieHeaderFrom(response: Response): string {
  const headers = response.headers as unknown as { getSetCookie?: () => string[] };
  const list = headers.getSetCookie?.() ?? [];
  const jar = new Map<string, string>();
  for (const raw of list) {
    const pair = raw.split(";")[0] ?? "";
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

const configs = new Map<string, { value: ClientConfig; at: number }>();
const lastFailure = new Map<string, number>();
const pendingConfigs = new Map<string, Promise<ClientConfig | null>>();

function fallbackConfig(profile: InnertubeProfile): ClientConfig {
  return {
    version: profile.clientVersion,
    apiKey: profile.apiKey ?? "",
    visitorData: "",
    cookie: "",
  };
}

async function fetchConfig(profile: InnertubeProfile): Promise<ClientConfig | null> {
  const pending = pendingConfigs.get(profile.origin);
  if (pending) return pending;
  const run = (async (): Promise<ClientConfig | null> => {
    try {
      const response = await fetch(`${profile.origin}/?hl=en&gl=US`, {
        headers: {
          "user-agent": USER_AGENT,
          "accept-language": "en-US,en;q=0.9",
        },
        signal: AbortSignal.timeout(CONFIG_TIMEOUT_MS),
      });
      if (!response.ok) return null;
      const cookie = cookieHeaderFrom(response);
      const html = await response.text();
      const version = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1] ?? "";
      const apiKey = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1] ?? "";
      const visitorData = html.match(/"visitorData":"([^"]+)"/)?.[1] ?? "";
      if (!version && !apiKey && !visitorData) return null;
      const value: ClientConfig = {
        version: version || profile.clientVersion,
        apiKey: apiKey || profile.apiKey || "",
        visitorData,
        cookie,
      };
      configs.set(profile.origin, { value, at: Date.now() });
      lastFailure.delete(profile.origin);
      return value;
    } catch {
      return null;
    } finally {
      pendingConfigs.delete(profile.origin);
    }
  })();
  pendingConfigs.set(profile.origin, run);
  return run;
}

async function configFor(profile: InnertubeProfile, force = false): Promise<ClientConfig> {
  const hit = configs.get(profile.origin);
  if (!force && hit && Date.now() - hit.at < CONFIG_TTL_MS) return hit.value;
  if (!force) {
    const failed = lastFailure.get(profile.origin) ?? 0;
    if (failed && Date.now() - failed < CONFIG_RETRY_MS)
      return hit?.value ?? fallbackConfig(profile);
  }
  const loaded = await fetchConfig(profile);
  if (loaded) return loaded;
  lastFailure.set(profile.origin, Date.now());
  return hit?.value ?? fallbackConfig(profile);
}

async function postOnce(
  endpoint: InnertubeEndpoint,
  body: Record<string, unknown>,
  profile: InnertubeProfile,
  config: ClientConfig,
  signal?: AbortSignal,
): Promise<Response> {
  const key = config.apiKey || profile.apiKey || "";
  const query = `prettyPrint=false${key ? `&key=${encodeURIComponent(key)}` : ""}`;
  const payload = {
    ...body,
    context: {
      client: {
        clientName: profile.clientName,
        clientVersion: config.version || profile.clientVersion,
        hl: "en",
        gl: "US",
        ...(config.visitorData ? { visitorData: config.visitorData } : {}),
      },
      user: { lockedSafetyMode: false },
    },
  };
  const timeout = AbortSignal.timeout(INNERTUBE_TIMEOUT_MS);
  return fetch(`${profile.origin}/youtubei/v1/${endpoint}?${query}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "user-agent": USER_AGENT,
      origin: profile.origin,
      "x-origin": profile.origin,
      "x-youtube-client-name": profile.clientIdHeader,
      "x-youtube-client-version": config.version || profile.clientVersion,
      ...(config.visitorData ? { "x-goog-visitor-id": config.visitorData } : {}),
      ...(config.cookie ? { cookie: config.cookie } : {}),
    },
    body: JSON.stringify(payload),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
}

export async function postInnertube(
  endpoint: InnertubeEndpoint,
  body: Record<string, unknown>,
  options: InnertubeRequestOptions = {},
): Promise<unknown> {
  const profile = options.profile ?? WEB_REMIX_PROFILE;
  let config = await configFor(profile);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response;
    try {
      response = await postOnce(endpoint, body, profile, config, options.signal);
    } catch {
      throw new InnertubeError("YouTube Music is unreachable.", 0);
    }
    if (response.ok) {
      try {
        return (await response.json()) as unknown;
      } catch {
        throw new InnertubeError(`YouTube Music ${endpoint} returned invalid JSON.`, 502);
      }
    }
    const detail = (await response.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 180);
    // A 403 on search is how YouTube turns down a stale client version or a
    // missing/expired visitor identity from a datacenter address. Reload the
    // page config once and retry with what the site uses right now.
    if (
      attempt === 0 &&
      (response.status === 400 || response.status === 403 || response.status === 429)
    ) {
      const refreshed = await fetchConfig(profile);
      if (refreshed) {
        config = refreshed;
        continue;
      }
    }
    console.error(`[marea] innertube ${endpoint} HTTP ${response.status} ${detail}`);
    throw new InnertubeError(
      `YouTube Music ${endpoint} failed with HTTP ${response.status}.`,
      response.status,
    );
  }
  throw new InnertubeError(`YouTube Music ${endpoint} failed.`, 502);
}
