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
}

const MOBILE_CLIENTS: MobileClient[] = [
  {
    name: "ANDROID",
    version: "20.10.38",
    nameHeader: "3",
    userAgent: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
    extra: { osName: "Android", osVersion: "14", androidSdkVersion: 34 },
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
  },
];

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
  try {
    const response = await fetch("https://www.youtube.com/?hl=en&gl=US", {
      credentials: "include",
    });
    const html = await response.text();
    return /"visitorData":"([^"]+)"/.exec(html)?.[1] ?? "";
  } catch {
    return "";
  }
}

// Runs inside the YouTube origin page: calls the player API with a mobile
// client from the browser's own address and returns the AAC audio URL.
async function mobilePlayerInPage(
  videoId: string,
  client: MobileClient,
  visitorData: string,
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
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) {
      return { ok: false, stage: "player", detail: `HTTP ${response.status}` };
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
      return { ok: false, stage: "player", detail: `${status} ${reason}`.trim() };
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
    const chunkSize = 512 * 1024;
    const modes = [
      { name: "query+header", query: true, header: true },
      { name: "header", query: false, header: true },
      { name: "query", query: true, header: false },
      { name: "plain", query: false, header: false },
    ];
    const probeEnd = contentLength > 0 ? Math.min(chunkSize - 1, contentLength - 1) : chunkSize - 1;
    const diagnostics: string[] = [];
    let mode: { name: string; query: boolean; header: boolean } | null = null;
    let first: {
      data: Uint8Array;
      status: number;
      contentRange: string | null;
    } | null = null;
    for (const candidate of modes) {
      const url = candidate.query ? `${audioUrl}&range=0-${probeEnd}` : audioUrl;
      const headers = candidate.header ? { range: `bytes=0-${probeEnd}` } : {};
      try {
        const res = await fetch(url, { headers, credentials: "omit" });
        if (res.ok || res.status === 206) {
          const data = new Uint8Array(await res.arrayBuffer());
          if (data.byteLength) {
            mode = candidate;
            first = { data, status: res.status, contentRange: res.headers.get("content-range") };
            break;
          }
          diagnostics.push(`${candidate.name}: empty ${res.status}`);
        } else {
          const text = (await res.text().catch(() => "")).slice(0, 80);
          diagnostics.push(`${candidate.name}: ${res.status} ${text}`.trim());
        }
      } catch {
        diagnostics.push(`${candidate.name}: network`);
      }
    }
    if (!mode || !first) {
      return { ok: false, status: 0, bytes: 0, stage: "media", detail: diagnostics.join(" | ") };
    }

    const parts: Uint8Array[] = [first.data];
    let offset = first.data.byteLength;
    let total = contentLength > 0 ? contentLength : 0;
    const sizeMatch = first.contentRange ? /\/(\d+)$/.exec(first.contentRange) : null;
    if (sizeMatch?.[1]) total = Number(sizeMatch[1]) || total;
    if (first.status === 200) total = offset;
    while ((total === 0 || offset < total) && parts.length < 48) {
      const end = total > 0 ? Math.min(offset + chunkSize - 1, total - 1) : offset + chunkSize - 1;
      const url = mode.query ? `${audioUrl}&range=${offset}-${end}` : audioUrl;
      const headers = mode.header ? { range: `bytes=${offset}-${end}` } : {};
      const res = await fetch(url, { headers, credentials: "omit" });
      if (!res.ok && res.status !== 206) {
        return {
          ok: false,
          status: res.status,
          bytes: 0,
          stage: "media",
          detail: `chunk ${offset}: ${res.status}`,
        };
      }
      const data = new Uint8Array(await res.arrayBuffer());
      if (!data.byteLength) break;
      parts.push(data);
      offset += data.byteLength;
      if (res.status === 200) break;
      if (total === 0 && data.byteLength < chunkSize) break;
    }
    const length = parts.reduce((sum, part) => sum + part.byteLength, 0);
    if (!length) return { ok: false, status: 0, bytes: 0, stage: "media", detail: "no bytes" };
    const body = new Uint8Array(length);
    let at = 0;
    for (const part of parts) {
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
    let visitorData = "";
    try {
      visitorData = (await page.evaluate(visitorDataInPage)) as string;
    } catch {
      visitorData = "";
    }
    for (const client of MOBILE_CLIENTS) {
      if (signal?.aborted) throw new Error("Resolution cancelled.");
      try {
        await page.setUserAgent(client.userAgent);
      } catch {
        // The request still carries the client headers.
      }
      let played: { ok: boolean; stage: string; detail: string; url?: string; contentLength?: number };
      try {
        played = (await page.evaluate(
          mobilePlayerInPage as (...args: unknown[]) => Promise<unknown>,
          videoId,
          client,
          visitorData,
        )) as typeof played;
      } catch (error) {
        notes.push(`${client.name}: evaluate ${String(error).slice(0, 80)}`);
        continue;
      }
      if (!played.ok || !played.url) {
        notes.push(`${client.name} ${played.stage}: ${played.detail}`);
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
        `${client.name} ${outcome.stage ?? "upload"}: ${outcome.status}${
          outcome.detail ? ` (${outcome.detail})` : ""
        }`,
      );
    }
    throw new Error(`No browser download (${notes.join(" | ")})`);
  } finally {
    await browser.close().catch(() => undefined);
  }
}
