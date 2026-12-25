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
const DOWNLOAD_TIMEOUT_MS = 60_000;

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

interface BrowserCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly?: boolean;
  expires?: number;
}

// YouTube asks datacenter addresses to sign in ("Sign in to confirm you're not
// a bot"). Cookies from a signed-in session are the only thing that lifts that
// check from Cloudflare's browser without another machine. The secret accepts
// a Netscape cookies.txt (plain or base64) or a Cookie header value.
export function parseCookieSecret(raw: string): BrowserCookie[] {
  let text = raw.trim();
  if (!text) return [];
  if (!/[\t;]/.test(text) && /^[A-Za-z0-9+/=_-]+$/.test(text)) {
    try {
      text = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    } catch {
      // Not base64: keep the plain value.
    }
  }
  const cookies: BrowserCookie[] = [];
  for (const original of text.split(/\r?\n/)) {
    let line = original.trim();
    if (!line) continue;
    let httpOnly = false;
    if (line.startsWith("#HttpOnly_")) {
      httpOnly = true;
      line = line.slice("#HttpOnly_".length);
    } else if (line.startsWith("#")) {
      continue;
    }
    const parts = line.split("\t");
    if (parts.length >= 7) {
      const [domain = "", , path = "/", secure = "", expires = "", name = "", ...rest] = parts;
      const host = domain.trim();
      if (!host || !/(^|\.)(youtube\.com|google\.com)$/i.test(host)) continue;
      const expiry = Number(expires);
      cookies.push({
        name: name.trim(),
        value: rest.join("\t"),
        domain: host,
        path: path.trim() || "/",
        secure: secure.trim().toUpperCase() === "TRUE",
        ...(httpOnly ? { httpOnly: true } : {}),
        ...(Number.isFinite(expiry) && expiry > 0 ? { expires: expiry } : {}),
      });
      continue;
    }
    if (!line.includes("=")) continue;
    for (const pair of line.split(";")) {
      const eq = pair.indexOf("=");
      if (eq <= 0) continue;
      cookies.push({
        name: pair.slice(0, eq).trim(),
        value: pair.slice(eq + 1).trim(),
        domain: ".youtube.com",
        path: "/",
        secure: true,
        httpOnly: true,
      });
    }
  }
  return cookies.filter((cookie) => cookie.name);
}

async function youtubeCookies(): Promise<BrowserCookie[]> {
  const specifier = "cloudflare:workers";
  try {
    const mod = (await import(/* @vite-ignore */ specifier)) as {
      env?: Record<string, unknown>;
    };
    const raw = mod.env?.["MAREA_YT_COOKIES"];
    return typeof raw === "string" ? parseCookieSecret(raw) : [];
  } catch {
    return [];
  }
}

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
        detail:
          `${status} ${reason} vd=${visitorData ? visitorData.length : 0}${withCookies ? " ck" : ""}`.trim(),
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

async function uploadInPage(
  audioUrl: string,
  uploadUrl: string,
  token: string,
  contentLength: number,
) {
  try {
    const partSize = 512 * 1024;
    const maxBytes = 20 * 1024 * 1024;
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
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

    const postPart = async (
      index: number,
      data: Uint8Array,
      total: number,
    ): Promise<string | null> => {
      const url = `${uploadUrl}${uploadUrl.includes("?") ? "&" : "?"}part=${index}&total=${total}`;
      let detail = "";
      for (let tries = 0; tries < 4; tries += 1) {
        try {
          const upload = await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/octet-stream", "x-marea-token": token },
            body: data as BodyInit,
            credentials: "omit",
          });
          if (upload.ok) return null;
          detail = `${upload.status} ${(await upload.text().catch(() => "")).slice(0, 100)}`.trim();
        } catch {
          detail = "network";
        }
        await pause(300);
      }
      return detail || "upload failed";
    };

    const postSplit = async (data: Uint8Array, total: number): Promise<string | null> => {
      let index = 0;
      for (let at = 0; at < data.byteLength; at += partSize) {
        const piece = data.subarray(at, Math.min(at + partSize, data.byteLength));
        const error = await postPart(index, piece, total);
        if (error) return `part ${index}: ${error}`;
        index += 1;
      }
      return null;
    };

    let mode: Mode | null = null;
    let total = contentLength > 0 ? contentLength : clen;
    let offset = 0;
    let part = 0;
    for (let pass = 0; pass < 2 && !mode; pass += 1) {
      for (const candidate of modes) {
        const probeEnd = total > 0 ? Math.min(partSize - 1, total - 1) : partSize - 1;
        const attempt = await request(candidate.query, candidate.header, `0-${probeEnd}`);
        if (!attempt.ok || !attempt.piece) {
          diagnostics.push(`${candidate.name} probe: ${attempt.detail}`);
          continue;
        }
        const piece = attempt.piece;
        if (piece.status === 200) {
          total = piece.data.byteLength;
          const error = await postSplit(piece.data, total);
          if (error) return { ok: false, status: 0, bytes: 0, stage: "upload", detail: error };
          return { ok: true, status: 200, bytes: total, stage: "upload(split)" };
        }
        const sizeMatch = piece.contentRange ? /\/(\d+)$/.exec(piece.contentRange) : null;
        if (sizeMatch?.[1]) total = Number(sizeMatch[1]) || total;
        if (total <= 0) total = clen || piece.data.byteLength;
        mode = candidate;
        const uploadError = await postPart(0, piece.data, total);
        if (uploadError) {
          return {
            ok: false,
            status: 0,
            bytes: 0,
            stage: "upload",
            detail: `part 0: ${uploadError}`,
          };
        }
        offset = piece.data.byteLength;
        part = 1;
        break;
      }
    }
    if (!mode) {
      const probeEnd = total > 0 ? Math.min(partSize - 1, total - 1) : partSize - 1;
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
        if (total <= 0) total = piece.data.byteLength;
        mode = candidate;
        const uploadError = await postPart(0, piece.data, total);
        if (uploadError) {
          return {
            ok: false,
            status: 0,
            bytes: 0,
            stage: "upload",
            detail: `part 0: ${uploadError}`,
          };
        }
        offset = piece.data.byteLength;
        part = 1;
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
    while ((total === 0 || offset < total) && part < 64) {
      const end = total > 0 ? Math.min(offset + partSize - 1, total - 1) : offset + partSize - 1;
      let attempt: Attempt = { ok: false, detail: "no attempt" };
      let failureDetail = "";
      for (let tries = 0; tries < 8; tries += 1) {
        attempt = await request(mode.query, mode.header, `${offset}-${end}`);
        if (!attempt.ok && mode.name !== "query") {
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
        total = piece.data.byteLength;
        const error = await postSplit(piece.data, total);
        if (error) return { ok: false, status: 0, bytes: 0, stage: "upload", detail: error };
        return { ok: true, status: 200, bytes: total, stage: "upload(split)" };
      }
      const uploadError = await postPart(part, piece.data, total);
      if (uploadError) {
        return {
          ok: false,
          status: 0,
          bytes: offset,
          stage: "upload",
          detail: `part ${part}: ${uploadError}`,
        };
      }
      offset += piece.data.byteLength;
      part += 1;
      if (offset > maxBytes) {
        return { ok: false, status: 0, bytes: 0, stage: "media", detail: `too large ${offset}` };
      }
      if (total === 0 && piece.data.byteLength < partSize) break;
    }
    if (!offset) return { ok: false, status: 0, bytes: 0, stage: "media", detail: "no bytes" };
    if (total > 0 && offset < total) {
      return {
        ok: false,
        status: 0,
        bytes: offset,
        stage: "media",
        detail: `incomplete ${offset}/${total} (${mode.name})`,
      };
    }
    return { ok: true, status: 200, bytes: offset, stage: `upload(${mode.name})` };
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
        setCookie?: (...cookies: unknown[]) => Promise<void>;
      };
      const sessionCookies = await youtubeCookies();
      if (sessionCookies.length === 0) notes.push("no session cookies");
      await cookiePage.setCookie?.(
        { name: "CONSENT", value: "YES+cb.20240101-00-p0.en+FX+000", domain: ".youtube.com" },
        { name: "SOCS", value: "CAI", domain: ".youtube.com" },
        ...sessionCookies,
      );
    } catch {
      // Cookies are best-effort; the API still works without them.
    }
    try {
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
          `${label} ${outcome.stage ?? "upload"}: ${outcome.status}${outcome.detail ? ` (${outcome.detail})` : ""}`,
        );
        break;
      }
    }
    throw new Error(`No browser download (${notes.join(" | ")})`);
  } finally {
    await browser.close().catch(() => undefined);
  }
}
