// A browser is the one "address" YouTube does not bot-check: a plain request from
// the Worker is a script and gets "Sign in to confirm you're not a bot", while a
// real Chromium runs the challenge and its requests are served normally.
// Cloudflare lends that browser through the BROWSER binding (Browser Run), which
// is why this module only exists on the server.
//
// The audio URL a client receives is bound to the address that asked for it
// (`sparams` covers `ip`), so the Worker cannot fetch it. Instead the page asks
// YouTube's player API with a mobile client, downloads the AAC audio itself from
// that same address and POSTs the bytes to the Worker's ingest endpoint, which
// stores them for every phone to stream.
import puppeteer from "@cloudflare/puppeteer";

export type BrowserBinding = Parameters<typeof puppeteer.launch>[0];

export interface BrowserDownload {
  uploadUrl: string;
  token: string;
}

export interface BrowserDownloadResult {
  bytes: number;
}

const DESKTOP_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
const NAVIGATION_TIMEOUT_MS = 25_000;
const DOWNLOAD_TIMEOUT_MS = 45_000;

// Mobile clients return classic audio URLs (the web player is SABR-only now).
// Same identities the Worker uses for its own direct requests.
interface MobileClient {
  name: string;
  version: string;
  nameHeader: string;
  userAgent: string;
  extra: Record<string, string | number>;
  platform: string;
  platformVersion: string;
  model: string;
}

const MOBILE_CLIENTS: MobileClient[] = [
  {
    name: "ANDROID",
    version: "20.10.38",
    nameHeader: "3",
    userAgent: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
    extra: { osName: "Android", osVersion: "14", androidSdkVersion: 34 },
    platform: "Android",
    platformVersion: "14",
    model: "Pixel 8",
  },
  {
    name: "IOS",
    version: "20.10.4",
    nameHeader: "5",
    userAgent: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)",
    extra: {
      deviceMake: "Apple",
      deviceModel: "iPhone16,2",
      osName: "iPhone",
      osVersion: "18.3.2.22D82",
    },
    platform: "iOS",
    platformVersion: "18.3.2",
    model: "iPhone",
  },
  {
    name: "VISIONOS",
    version: "1.04",
    nameHeader: "101",
    userAgent:
      "com.google.visionos.youtube/1.04(RealityDevice17,1; U; CPU visionOS 26_6_0 like Mac OS X; en_US)",
    extra: {
      osName: "visionOS",
      osVersion: "26.6.0.23O770",
      deviceMake: "Apple",
      deviceModel: "RealityDevice17,1",
      platform: "MOBILE",
    },
    platform: "visionOS",
    platformVersion: "26.6.0",
    model: "Apple Vision Pro",
  },
  {
    name: "ANDROID_VR",
    version: "1.65.10",
    nameHeader: "28",
    userAgent:
      "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
    extra: {
      osName: "Android",
      osVersion: "12L",
      deviceMake: "Oculus",
      deviceModel: "Quest 3",
      androidSdkVersion: 32,
      buildId: "SQ3A.220605.009.A1",
      packageName: "com.google.android.apps.youtube.vr.oculus",
    },
    platform: "Android",
    platformVersion: "12",
    model: "Quest 3",
  },
];

// The browser would otherwise send desktop client hints next to the mobile UA,
// which does not look like the app the client headers claim to be.
function mobileMetadata(client: MobileClient) {
  const brands = [
    { brand: "Chromium", version: "134" },
    { brand: "Google Chrome", version: "134" },
    { brand: "Not:A-Brand", version: "24" },
  ];
  return {
    brands,
    fullVersionList: [
      { brand: "Chromium", version: "134.0.0.0" },
      { brand: "Google Chrome", version: "134.0.0.0" },
      { brand: "Not:A-Brand", version: "24.0.0.0" },
    ],
    platform: client.platform,
    platformVersion: client.platformVersion,
    architecture: "arm",
    model: client.model,
    mobile: true,
  };
}

// The binding only exists on Workers. In `vite dev` the import cannot resolve,
// so the caller keeps using plain HTTP resolution.
export async function browserBinding(): Promise<BrowserBinding | null> {
  const specifier = "cloudflare:workers";
  try {
    const mod = (await import(/* @vite-ignore */ specifier)) as {
      env?: Record<string, unknown>;
    };
    const binding = mod.env?.["BROWSER"];
    return binding ? (binding as BrowserBinding) : null;
  } catch {
    return null;
  }
}

// Runs inside the YouTube origin page: reads the visitor identity from the
// public home HTML so the mobile player call carries a real session.
async function visitorDataInPage(): Promise<string> {
  for (const credentials of ["include", "omit"] as const) {
    try {
      const response = await fetch("https://www.youtube.com/?hl=en&gl=US", {
        credentials,
        cache: "no-store",
      });
      const html = await response.text();
      const match = /"visitorData":"([^"]+)"/.exec(html);
      if (match?.[1]) return match[1];
    } catch {
      // Try the other credential mode.
    }
  }
  return "";
}

// Runs inside the YouTube origin page: calls the player API with a mobile
// client from the browser's own address and returns the AAC audio URL.
async function mobilePlayerInPage(
  videoId: string,
  client: MobileClient,
  visitorData: string,
  withCookies: boolean,
): Promise<{ ok: boolean; stage: string; detail: string; url?: string; contentLength?: number }> {
  try {
    const response = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "x-youtube-client-name": client.nameHeader,
        "x-youtube-client-version": client.version,
        "x-origin": "https://www.youtube.com",
        ...(visitorData ? { "x-goog-visitor-id": visitorData } : {}),
      },
      body: JSON.stringify({
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
        context: {
          client: {
            clientName: client.name,
            clientVersion: client.version,
            hl: "en",
            gl: "US",
            ...(visitorData ? { visitorData } : {}),
            ...client.extra,
          },
          user: { lockedSafetyMode: false },
        },
      }),
      credentials: withCookies ? "include" : "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) {
      return {
        ok: false,
        stage: "player",
        detail: `HTTP ${response.status} vd=${visitorData ? visitorData.length : 0}`,
      };
    }
    let payload: {
      playabilityStatus?: { status?: string; reason?: string };
      streamingData?: {
        adaptiveFormats?: Array<{
          itag?: number;
          url?: string;
          mimeType?: string;
          contentLength?: string | number;
        }>;
      };
    };
    try {
      payload = await response.json();
    } catch {
      return { ok: false, stage: "player", detail: "bad json" };
    }
    const status = payload.playabilityStatus?.status ?? "";
    const reason = String(payload.playabilityStatus?.reason ?? "").slice(0, 90);
    if (status !== "OK") {
      return {
        ok: false,
        stage: "player",
        detail: `${status} ${reason} vd=${visitorData ? visitorData.length : 0}${
          withCookies ? " ck" : ""
        }`.trim(),
      };
    }
    const adaptive = Array.isArray(payload.streamingData?.adaptiveFormats)
      ? payload.streamingData.adaptiveFormats
      : [];
    const audio = adaptive.filter(
      (format) =>
        typeof format?.url === "string" &&
        typeof format?.mimeType === "string" &&
        format.mimeType.startsWith("audio/"),
    );
    const pick =
      audio.find((format) => format.itag === 140) ??
      audio.find((format) => format.itag === 139) ??
      audio.find((format) => String(format.mimeType).startsWith("audio/mp4"));
    if (!pick?.url) {
      return {
        ok: false,
        stage: "formats",
        detail: `${adaptive.length} formats, ${audio.length} with url`,
      };
    }
    return {
      ok: true,
      stage: "player",
      detail: `itag ${pick.itag ?? "?"}`,
      url: pick.url,
      contentLength: Number(pick.contentLength) || 0,
    };
  } catch (error) {
    return { ok: false, stage: "network", detail: String(error).slice(0, 100) };
  }
}

// Runs inside the YouTube page: the media URL only works from this address, so
// the bytes are downloaded here and posted to the Worker. googlevideo refuses
// some request shapes, so the page probes the variants the player may use and
// keeps the one that answers.
async function uploadInPage(
  audioUrl: string,
  uploadUrl: string,
  token: string,
  contentLength: number,
) {
  try {
    const chunkSize = 1024 * 1024;
    const maxBytes = 20 * 1024 * 1024;
    // A player URL can already carry a query `range`; keeping it would conflict
    // with the ranges this function asks for.
    let cleanUrl = audioUrl;
    let hadRangeParam = false;
    try {
      const parsed = new URL(audioUrl);
      hadRangeParam = parsed.searchParams.has("range");
      parsed.searchParams.delete("range");
      cleanUrl = parsed.toString();
    } catch {
      cleanUrl = audioUrl;
    }
    let clen = 0;
    try {
      clen = Number(new URL(cleanUrl).searchParams.get("clen")) || 0;
    } catch {
      clen = 0;
    }

    interface Piece {
      data: Uint8Array;
      status: number;
      contentRange: string | null;
    }
    interface Attempt {
      ok: boolean;
      piece?: Piece;
      detail: string;
    }
    const request = async (
      useQuery: boolean,
      useHeader: boolean,
      range: string,
    ): Promise<Attempt> => {
      const url = useQuery
        ? `${cleanUrl}${cleanUrl.includes("?") ? "&" : "?"}range=${range}`
        : cleanUrl;
      const headers = useHeader ? { range: `bytes=${range}` } : {};
      try {
        const res = await fetch(url, { headers, credentials: "omit" });
        const contentRange = res.headers.get("content-range");
        if (res.ok || res.status === 206) {
          const data = new Uint8Array(await res.arrayBuffer());
          if (data.byteLength) {
            return {
              ok: true,
              piece: { data, status: res.status, contentRange },
              detail: `${res.status} ${data.byteLength}b`,
            };
          }
          return { ok: false, detail: `empty ${res.status}` };
        }
        const text = (await res.text().catch(() => "")).slice(0, 60);
        return {
          ok: false,
          detail: `${res.status} ${text} cr=${contentRange ?? ""}`.trim(),
        };
      } catch {
        return { ok: false, detail: "network" };
      }
    };

    type Mode = { name: string; query: boolean; header: boolean };
    const modes: Mode[] = [
      { name: "header", query: false, header: true },
      { name: "query", query: true, header: false },
      { name: "query+header", query: true, header: true },
      { name: "plain", query: false, header: false },
    ];
    const diagnostics: string[] = [];
    let mode: Mode | null = null;
    let pieces: Uint8Array[] = [];
    let offset = 0;
    let total = contentLength > 0 ? contentLength : clen;
    // One full-range request first: the browser egress address can change
    // between requests and googlevideo binds the URL to that address, so a
    // second request may be rejected even when the first one worked.
    for (let pass = 0; pass < 2 && !mode; pass += 1) {
      for (const candidate of modes) {
        const range = total > 0 ? `0-${total - 1}` : "0-";
        const attempt = await request(candidate.query, candidate.header, range);
        if (!attempt.ok || !attempt.piece) {
          diagnostics.push(`${candidate.name} full: ${attempt.detail}`);
          continue;
        }
        const piece = attempt.piece;
        const sizeMatch = piece.contentRange ? /\/(\d+)$/.exec(piece.contentRange) : null;
        if (sizeMatch?.[1]) total = Number(sizeMatch[1]) || total;
        if (piece.status === 200) total = piece.data.byteLength;
        if (total === 0) total = piece.data.byteLength;
        mode = candidate;
        pieces = [piece.data];
        offset = piece.data.byteLength;
        break;
      }
    }
    if (!mode) {
      // Some servers reject a whole-file range; fall back to a small probe.
      const probeEnd = total > 0 ? Math.min(chunkSize - 1, total - 1) : chunkSize - 1;
      for (const candidate of modes) {
        const attempt = await request(candidate.query, candidate.header, `0-${probeEnd}`);
        if (!attempt.ok || !attempt.piece) {
          diagnostics.push(`${candidate.name}: ${attempt.detail}`);
          continue;
        }
        const piece = attempt.piece;
        const sizeMatch = piece.contentRange ? /\/(\d+)$/.exec(piece.contentRange) : null;
        if (sizeMatch?.[1]) total = Number(sizeMatch[1]) || total;
        if (piece.status === 200) total = piece.data.byteLength;
        mode = candidate;
        pieces = [piece.data];
        offset = piece.data.byteLength;
        break;
      }
    }
    if (!mode) {
      return {
        ok: false,
        status: 0,
        bytes: 0,
        stage: "media",
        detail: `hadRange=${hadRangeParam ? "yes" : "no"} clen=${clen}; ${diagnostics.join(" | ")}`,
      };
    }
    if (offset > maxBytes) {
      return { ok: false, status: 0, bytes: 0, stage: "media", detail: `too large ${offset}` };
    }
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    while ((total === 0 || offset < total) && pieces.length < 24) {
      const end = total > 0 ? Math.min(offset + chunkSize - 1, total - 1) : offset + chunkSize - 1;
      // The browser egress address can change between requests and googlevideo
      // rejects a range asked from another address with 403. A retry usually
      // leaves from the right one again, so each chunk gets several tries
      // instead of failing the whole song on the first rejection.
      let attempt: Attempt = { ok: false, detail: "no attempt" };
      let failureDetail = "";
      for (let tries = 0; tries < 8; tries += 1) {
        attempt = await request(mode.query, mode.header, `${offset}-${end}`);
        if (!attempt.ok && mode.name !== "query") {
          // Fall back to the query range for this chunk if the chosen shape fails.
          const retry = await request(true, false, `${offset}-${end}`);
          if (retry.ok) {
            mode = { name: "query", query: true, header: false };
            attempt = retry;
          }
        }
        if (attempt.ok && attempt.piece) break;
        failureDetail = attempt.detail;
        await pause(350);
      }
      if (!attempt.ok || !attempt.piece) {
        return {
          ok: false,
          status: 0,
          bytes: offset,
          stage: "media",
          detail: `chunk ${offset}-${end} (${mode.name}): ${failureDetail} total=${total} got=${offset} hadRange=${hadRangeParam ? "yes" : "no"}`,
        };
      }
      const piece = attempt.piece;
      if (piece.status === 200) {
        pieces = [piece.data];
        offset = piece.data.byteLength;
        break;
      }
      pieces.push(piece.data);
      offset += piece.data.byteLength;
      if (offset > maxBytes) {
        return { ok: false, status: 0, bytes: 0, stage: "media", detail: `too large ${offset}` };
      }
      if (total === 0 && piece.data.byteLength < chunkSize) break;
    }
    const length = pieces.reduce((sum, part) => sum + part.byteLength, 0);
    if (!length) return { ok: false, status: 0, bytes: 0, stage: "media", detail: "no bytes" };
    if (total > 0 && length < total) {
      return {
        ok: false,
        status: 0,
        bytes: length,
        stage: "media",
        detail: `incomplete ${length}/${total} (${mode.name})`,
      };
    }
    const body = new Uint8Array(length);
    let at = 0;
    for (const part of pieces) {
      body.set(part, at);
      at += part.byteLength;
    }
    const upload = await fetch(uploadUrl, {
      method: "POST",
      headers: { "content-type": "application/octet-stream", "x-marea-token": token },
      body,
      credentials: "omit",
    });
    if (!upload.ok) {
      const text = (await upload.text().catch(() => "")).slice(0, 120);
      return {
        ok: false,
        status: upload.status,
        bytes: length,
        stage: "upload",
        detail: `${upload.status} ${text}`.trim(),
      };
    }
    return { ok: true, status: upload.status, bytes: length, stage: `upload(${mode.name})` };
  } catch {
    return { ok: false, status: -1, bytes: 0, stage: "network", detail: "exception" };
  }
}

interface PageLike {
  evaluate: (...args: unknown[]) => Promise<unknown>;
}

interface UploadOutcome {
  ok: boolean;
  status: number;
  bytes: number;
  stage?: string;
  detail?: string;
}

function uploadFromPage(
  page: PageLike,
  audioUrl: string,
  contentLength: number,
  upload: BrowserDownload,
): Promise<UploadOutcome> {
  const run = (
    page.evaluate(
      uploadInPage,
      audioUrl,
      upload.uploadUrl,
      upload.token,
      contentLength,
    ) as Promise<UploadOutcome>
  ).catch((): UploadOutcome => ({ ok: false, status: -1, bytes: 0 }));
  const timeout = new Promise<UploadOutcome>((resolve) => {
    setTimeout(() => resolve({ ok: false, status: 0, bytes: 0 }), DOWNLOAD_TIMEOUT_MS);
  });
  return Promise.race([run, timeout]);
}

export async function browserDownload(
  binding: BrowserBinding,
  videoId: string,
  upload: BrowserDownload,
  signal?: AbortSignal,
): Promise<BrowserDownloadResult> {
  const browser = await puppeteer.launch(binding);
  const notes: string[] = [];
  try {
    const page = await browser.newPage();
    try {
      await page.setUserAgent(DESKTOP_USER_AGENT);
      await page.setExtraHTTPHeaders({ "accept-language": "en-US,en;q=0.9" });
    } catch {
      // Older bindings ignore these; the page still loads with defaults.
    }
    try {
      const cookiePage = page as unknown as {
        setCookie?: (...cookies: Record<string, string>[]) => Promise<void>;
      };
      await cookiePage.setCookie?.(
        { name: "CONSENT", value: "YES+cb.20240101-00-p0.en+FX+000", domain: ".youtube.com" },
        { name: "SOCS", value: "CAI", domain: ".youtube.com" },
      );
    } catch {
      // Cookies are best-effort; the API still works without them.
    }
    try {
      // Only the origin matters here: the player call is a same-origin fetch
      // from this page, so no heavy YouTube app has to load first.
      await page.goto("https://www.youtube.com/robots.txt", {
        waitUntil: "domcontentloaded",
        timeout: NAVIGATION_TIMEOUT_MS,
      });
    } catch (error) {
      throw new Error(`No browser download (navigation: ${String(error).slice(0, 120)})`);
    }
    const readVisitor = async (): Promise<string> => {
      try {
        return (await page.evaluate(visitorDataInPage)) as string;
      } catch {
        return "";
      }
    };
    let visitorData = await readVisitor();
    let refreshed = false;
    const play = async (client: MobileClient, withCookies: boolean) => {
      try {
        return (await page.evaluate(
          mobilePlayerInPage as (...args: unknown[]) => Promise<unknown>,
          videoId,
          client,
          visitorData,
          withCookies,
        )) as { ok: boolean; stage: string; detail: string; url?: string; contentLength?: number };
      } catch (error) {
        return {
          ok: false,
          stage: "evaluate",
          detail: String(error).slice(0, 80),
          url: undefined,
          contentLength: 0,
        };
      }
    };
    for (const client of MOBILE_CLIENTS) {
      if (signal?.aborted) throw new Error("Resolution cancelled.");
      try {
        await page.setUserAgent(client.userAgent, mobileMetadata(client));
      } catch {
        try {
          await page.setUserAgent(client.userAgent);
        } catch {
          // The request still carries the client headers.
        }
      }
      for (const withCookies of [true, false]) {
        const played = await play(client, withCookies);
        const label = `${client.name}${withCookies ? " ck" : ""}`;
        if (!played.ok || !played.url) {
          notes.push(`${label} ${played.stage}: ${played.detail}`);
          if (
            !refreshed &&
            /sign in|login_required|bot|confirm/i.test(`${played.stage} ${played.detail}`)
          ) {
            refreshed = true;
            visitorData = await readVisitor();
          }
          continue;
        }
        const outcome = await uploadFromPage(
          page as unknown as PageLike,
          played.url,
          played.contentLength ?? 0,
          upload,
        );
        if (outcome.ok && outcome.bytes > 0) {
          return { bytes: outcome.bytes };
        }
        notes.push(
          `${label} ${outcome.stage ?? "upload"}: ${outcome.status}${
            outcome.detail ? ` (${outcome.detail})` : ""
          }`,
        );
        break;
      }
    }
    throw new Error(`No browser download (${notes.join(" | ")})`);
  } finally {
    await browser.close().catch(() => undefined);
  }
}
