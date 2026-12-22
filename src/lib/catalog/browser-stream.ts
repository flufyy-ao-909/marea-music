// A browser is the one "address" YouTube does not bot-check: a plain request from
// the Worker is a script and gets "Sign in to confirm you're not a bot", while a
// real Chromium runs the challenge and its player is served normally.
// Cloudflare lends that browser through the BROWSER binding (Browser Run), which
// is why this module only exists on the server.
//
// The media URL the browser receives is bound to the browser's own address
// (`sparams` covers `ip`), so the Worker cannot fetch it. Instead the browser
// fetches the AAC audio itself and POSTs the bytes to the Worker's ingest
// endpoint, which stores them for every phone to stream.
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
const PLAYER_WAIT_MS = 15_000;
const DOWNLOAD_TIMEOUT_MS = 45_000;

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

// Runs before the page's own scripts: puppeteer's response events do not reach
// the Worker here, so the player response is inspected where it is read.
function pageCapture() {
  const state: {
    formats: unknown[];
    media: string[];
    player?: { poToken?: string; visitorData?: string; clientVersion?: string };
  } = { formats: [], media: [] };
  (window as unknown as { __marea?: unknown }).__marea = state;
  const recordMedia = (url: string) => {
    if (!url.includes("googlevideo.com")) return;
    if (!state.media.includes(url)) state.media.push(url);
    if (state.media.length > 40) state.media.shift();
  };
  // The player request carries the attestation token YouTube asks for, plus the
  // visitor identity it was minted for. The Worker reuses them for its own call.
  const recordPlayerBody = (raw: unknown) => {
    if (typeof raw !== "string" || !raw) return;
    try {
      const parsed = JSON.parse(raw) as {
        serviceIntegrityDimensions?: { poToken?: unknown };
        context?: { client?: { visitorData?: unknown; clientVersion?: unknown } };
      };
      const poToken = parsed.serviceIntegrityDimensions?.poToken;
      if (typeof poToken !== "string" || !poToken) return;
      const client = parsed.context?.client;
      state.player = {
        poToken,
        ...(typeof client?.visitorData === "string" ? { visitorData: client.visitorData } : {}),
        ...(typeof client?.clientVersion === "string"
          ? { clientVersion: client.clientVersion }
          : {}),
      };
    } catch {
      // A body that is not JSON is not the player call.
    }
  };
  // iOS cannot decode Opus in a media element, and the stored copy must be AAC.
  // Hiding Opus from the page makes its player pick the MP4/AAC audio instead.
  try {
    const mediaSource = (
      window as unknown as {
        MediaSource?: { isTypeSupported?: (type: string) => boolean };
      }
    ).MediaSource;
    if (mediaSource && typeof mediaSource.isTypeSupported === "function") {
      const original = mediaSource.isTypeSupported.bind(mediaSource);
      mediaSource.isTypeSupported = (type: string) => {
        const lower = String(type).toLowerCase();
        if (lower.includes("audio/webm") || lower.includes("opus")) return false;
        return original(type);
      };
    }
  } catch {
    // Without MediaSource the page keeps its defaults.
  }
  const collect = (text: string) => {
    try {
      const parsed = JSON.parse(text) as { streamingData?: { adaptiveFormats?: unknown[] } };
      const formats = parsed.streamingData?.adaptiveFormats;
      if (!Array.isArray(formats)) return;
      const audio = formats.filter((format) => {
        const record = format as { mimeType?: unknown; url?: unknown };
        return (
          typeof record?.url === "string" && String(record.mimeType ?? "").startsWith("audio/")
        );
      });
      if (audio.length) state.formats = audio;
    } catch {
      // A body that is not JSON is not the player response.
    }
  };
  const target = window as unknown as { fetch: (...args: unknown[]) => Promise<Response> };
  const originalFetch = target.fetch.bind(window);
  target.fetch = (...args: unknown[]) => {
    const url = String(
      typeof args[0] === "string" ? args[0] : ((args[0] as { url?: unknown })?.url ?? ""),
    );
    recordMedia(url);
    if (url.includes("/youtubei/v1/player")) {
      recordPlayerBody((args[1] as { body?: unknown } | undefined)?.body);
    }
    const response = originalFetch(...args);
    if (url.includes("/youtubei/v1/player")) {
      response
        .then((res) => res.clone().text())
        .then(collect)
        .catch(() => undefined);
    }
    return response;
  };
  const proto = XMLHttpRequest.prototype as unknown as {
    open: (...args: unknown[]) => void;
    send: (...args: unknown[]) => void;
  };
  const originalOpen = proto.open;
  const originalSend = proto.send;
  let playerRequest = false;
  proto.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    const url = String(args[1] ?? "");
    playerRequest = url.includes("/youtubei/v1/player");
    recordMedia(url);
    originalOpen.apply(this, args);
  };
  proto.send = function (this: XMLHttpRequest, ...args: unknown[]) {
    if (playerRequest) {
      recordPlayerBody(args[0]);
      this.addEventListener("load", () => {
        try {
          if (typeof this.responseText === "string") collect(this.responseText);
        } catch {
          // Binary responses are not the player call.
        }
      });
    }
    originalSend.apply(this, args);
  };
}

interface PageFormat {
  itag?: unknown;
  url?: unknown;
  mimeType?: unknown;
}

// Only a few candidate URLs come back from the page. The resource timeline is
// read too: it sees media requests even when they are made off the main thread.
function pageFormats() {
  const state = (window as unknown as { __marea?: { formats?: unknown[]; media?: string[] } })
    .__marea;
  const formats = (state?.formats ?? []).slice(0, 8);
  let seen: string[] = [];
  try {
    seen = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((name) => name.includes("googlevideo.com"));
  } catch {
    seen = [];
  }
  const media = [...(state?.media ?? []), ...seen].slice(-30);
  const video = document.querySelector("video");
  return {
    formats,
    media,
    video: video ? `${video.readyState}/${Math.round(video.currentTime)}` : null,
  };
}

// Reads what the page already knows after the player call: the visitor identity
// and version YouTube assigned this browser, the attestation token it attached
// and the media URLs it requested (which carry the GVS token as `pot`).
function pageGrant() {
  const state = (
    window as unknown as {
      __marea?: {
        media?: string[];
        player?: { poToken?: string; visitorData?: string; clientVersion?: string };
      };
    }
  ).__marea;
  const cfg = (
    window as unknown as {
      ytcfg?: { get?: (key: string) => unknown; data_?: Record<string, unknown> };
    }
  ).ytcfg;
  let visitorData = "";
  let clientVersion = "";
  try {
    const visitor = cfg?.get?.("VISITOR_DATA");
    visitorData = typeof visitor === "string" ? visitor : String(cfg?.data_?.["VISITOR_DATA"] ?? "");
    const version = cfg?.get?.("INNERTUBE_CLIENT_VERSION");
    clientVersion =
      typeof version === "string"
        ? version
        : String(cfg?.data_?.["INNERTUBE_CLIENT_VERSION"] ?? "");
  } catch {
    // ytcfg is not present on every page.
  }
  let media = [...(state?.media ?? [])];
  try {
    const seen = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((name) => name.includes("googlevideo.com"));
    media = [...media, ...seen];
  } catch {
    // Resource timing is optional.
  }
  return {
    visitorData,
    clientVersion,
    poToken: state?.player?.poToken ?? "",
    playerVisitorData: state?.player?.visitorData ?? "",
    media,
  };
}

// The watch page answers the bot check but does not always start by itself, and
// it is playing that makes the player fetch the media. Muted playback is allowed
// without a gesture.
function pagePlay() {
  const video = document.querySelector("video");
  if (video) {
    video.muted = true;
    void video.play().catch(() => undefined);
  }
  const button = document.querySelector(
    "ytmusic-player-bar #play-pause-button, #play-button, .ytp-large-play-button, button.ytp-play-button",
  );
  if (button instanceof HTMLElement) button.click();
}

// Text-only snapshot used in error logs to see why playback stayed at zero.
function pageDiagnostics() {
  const video = document.querySelector("video");
  const player = (
    window as unknown as {
      ytInitialPlayerResponse?: { playabilityStatus?: { status?: string; reason?: string } };
    }
  ).ytInitialPlayerResponse;
  return {
    title: document.title.slice(0, 80),
    status: player?.playabilityStatus?.status ?? "",
    reason: String(player?.playabilityStatus?.reason ?? "").slice(0, 80),
    video: video
      ? `${video.readyState}/${video.networkState}/${video.paused}/${video.muted}/${Math.round(
          video.currentTime,
        )}`
      : "none",
    error: String(document.querySelector(".ytp-error")?.textContent ?? "").slice(0, 80),
    dialog: String(document.querySelector("tp-yt-paper-dialog")?.textContent ?? "").slice(0, 80),
    buttons: document.querySelectorAll(".ytp-large-play-button, button.ytp-play-button").length,
  };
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

interface PickedFormat {
  url: string;
  itag: number;
  contentLength: number;
}

// The media URLs the player actually requests carry the extra token (`pot`)
// googlevideo demands; the bare format URLs from the player response do not.
function pickMediaAudio(media: string[]): PickedFormat | null {
  for (const raw of media) {
    try {
      const url = new URL(raw);
      const mime = url.searchParams.get("mime") ?? "";
      const itag = Number(url.searchParams.get("itag"));
      const isAudio = mime.startsWith("audio/") || [140, 139, 251, 250, 249].includes(itag);
      if (!isAudio) continue;
      // Only AAC plays on iOS; Opus is left to the fallback path.
      if (mime && !mime.startsWith("audio/mp4")) continue;
      url.searchParams.delete("range");
      return {
        url: url.toString(),
        itag: itag || 140,
        contentLength: Number(url.searchParams.get("clen")) || 0,
      };
    } catch {
      // Ignore a malformed request URL.
    }
  }
  return null;
}

// AAC first: iOS cannot decode Opus in a media element. If YouTube offers no AAC
// the caller falls back to its own resolution.
function pickAudioFormat(formats: PageFormat[]): PickedFormat | null {
  const audio = formats.filter((format) => typeof format.url === "string");
  const toPicked = (format: PageFormat, fallbackItag: number): PickedFormat => ({
    url: String(format.url),
    itag: Number(format.itag) || fallbackItag,
    contentLength: Number((format as { contentLength?: unknown }).contentLength) || 0,
  });
  for (const itag of [140, 139]) {
    const match = audio.find((format) => format.itag === itag);
    if (match) return toPicked(match, itag);
  }
  const aac = audio.find((format) => String(format.mimeType ?? "").startsWith("audio/mp4"));
  if (aac) return toPicked(aac, 140);
  return null;
}

interface PageLike {
  evaluate: (...args: unknown[]) => Promise<unknown>;
}

interface CdpSession {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
  on(method: string, handler: (params: unknown) => void): void;
}

interface PlayerAuth {
  poToken?: string;
  visitorData?: string;
  clientVersion?: string;
}

interface CapturedNetwork {
  media: Set<string>;
  player: PlayerAuth | null;
  session: CdpSession | null;
}

function parsePlayerBody(raw: unknown): PlayerAuth | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      serviceIntegrityDimensions?: { poToken?: unknown };
      context?: { client?: { visitorData?: unknown; clientVersion?: unknown } };
    };
    const poToken = parsed.serviceIntegrityDimensions?.poToken;
    if (typeof poToken !== "string" || !poToken) return null;
    const client = parsed.context?.client;
    return {
      poToken,
      ...(typeof client?.visitorData === "string" ? { visitorData: client.visitorData } : {}),
      ...(typeof client?.clientVersion === "string"
        ? { clientVersion: client.clientVersion }
        : {}),
    };
  } catch {
    return null;
  }
}

// The player may fetch media from a worker or service worker, where page hooks
// never see the URL. Network events at the browser protocol level do.
async function captureMediaByCdp(page: PageLike): Promise<CapturedNetwork> {
  const captured: CapturedNetwork = { media: new Set<string>(), player: null, session: null };
  try {
    const factory = (page as unknown as { createCDPSession?: () => Promise<CdpSession> })
      .createCDPSession;
    if (!factory) return captured;
    const cdp = await factory.call(page);
    captured.session = cdp;
    await cdp.send("Network.enable");
    cdp.on("Network.requestWillBeSent", (params) => {
      const request = (params as { request?: { url?: string; postData?: string } })?.request;
      const url = request?.url ?? "";
      if (url.includes("googlevideo.com")) captured.media.add(url);
      if (url.includes("/youtubei/v1/player") && request?.postData) {
        const auth = parsePlayerBody(request.postData);
        if (auth) captured.player = auth;
      }
    });
  } catch {
    // Without CDP the page hooks still capture what they can.
  }
  return captured;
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
    const capturedMedia = (await captureMediaByCdp(page as unknown as PageLike)).media;
    try {
      await page.setUserAgent(DESKTOP_USER_AGENT);
      await page.setExtraHTTPHeaders({ "accept-language": "en-US,en;q=0.9" });
      await page.evaluateOnNewDocument(pageCapture);
    } catch {
      // Older bindings ignore these; the page still loads with defaults.
    }
    try {
      // Skip the cookie dialog so the player starts on the first page load.
      const cookiePage = page as unknown as {
        setCookie?: (...cookies: Record<string, string>[]) => Promise<void>;
      };
      await cookiePage.setCookie?.(
        { name: "CONSENT", value: "YES+cb.20240101-00-p0.en+FX+000", domain: ".youtube.com" },
        { name: "SOCS", value: "CAI", domain: ".youtube.com" },
      );
    } catch {
      // Cookies are best-effort; the page still works without them.
    }
    for (const url of [
      `${MUSIC_WATCH_URL}?v=${videoId}&hl=en&gl=US`,
      `https://www.youtube.com/watch?v=${videoId}&hl=en&gl=US`,
      `https://www.youtube.com/embed/${videoId}?autoplay=1&hl=en`,
    ]) {
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAVIGATION_TIMEOUT_MS });
      } catch (error) {
        notes.push(`navigation: ${String(error).slice(0, 100)}`);
        continue;
      }
      const started = Date.now();
      const deadline = started + PLAYER_WAIT_MS;
      let nudges = 0;
      let audio: PickedFormat | null = null;
      let mediaSeen = 0;
      let videoState: string | null = null;
      let audioMediaHint: string[] = [];
      for (;;) {
        if (signal?.aborted) throw new Error("Resolution cancelled.");
        if (nudges < 3 && Date.now() > started + 1_500 + nudges * 4_000) {
          nudges += 1;
          try {
            await page.evaluate(pagePlay);
          } catch {
            // A consent or challenge page simply has no player to press.
          }
        }
        let state: { formats: PageFormat[]; media: string[]; video: string | null };
        try {
          state = (await page.evaluate(pageFormats)) as typeof state;
        } catch {
          state = { formats: [], media: [], video: null };
        }
        const media = [...(state.media ?? []), ...capturedMedia];
        mediaSeen = media.length;
        videoState = state.video;
        if (media.length) audioMediaHint = media.slice(-3);
        const fromMedia = pickMediaAudio(media);
        if (fromMedia) {
          audio = fromMedia;
          break;
        }
        if (!audio) audio = pickAudioFormat(state.formats ?? []);
        if (Date.now() > deadline) break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (!audio) {
        let diag = "";
        try {
          diag = JSON.stringify(await page.evaluate(pageDiagnostics));
        } catch {
          diag = "no diagnostics";
        }
        const sample = audioMediaHint
          .map((raw) => {
            try {
              const url = new URL(raw);
              return `${url.hostname}/${url.searchParams.get("itag") ?? "?"}/${
                url.searchParams.get("mime") ?? "?"
              }`;
            } catch {
              return "?";
            }
          })
          .join(",");
        notes.push(
          `no audio format in time (video ${videoState ?? "none"}, media ${mediaSeen}, ${diag}, seen ${sample})`,
        );
        continue;
      }
      const outcome = await uploadFromPage(
        page as unknown as PageLike,
        audio.url,
        audio.contentLength,
        upload,
      );
      if (outcome.ok && outcome.bytes > 0) {
        return { bytes: outcome.bytes };
      }
      let diag = "";
      try {
        diag = JSON.stringify(await page.evaluate(pageDiagnostics));
      } catch {
        diag = "no diagnostics";
      }
      notes.push(
        `${outcome.stage ?? "upload"} failed: status ${outcome.status}${
          outcome.detail ? ` (${outcome.detail})` : ""
        } [${diag}]`,
      );
    }
    throw new Error(`No browser download (${notes.join(" | ")})`);
  } finally {
    await browser.close().catch(() => undefined);
  }
}

export interface PoTokenGrant {
  poToken: string;
  pot: string;
  visitorData: string;
  clientVersion: string;
  cookie: string;
  audioUrl: string;
  audioItag: number;
  audioMime: string;
}

interface MediaGrant {
  url: string;
  pot: string;
  itag: number;
  mime: string;
}

// The media request the player makes carries the GVS token as a `pot` parameter.
// It is bound to the video, so the Worker must use the one from this page.
// AAC/MP4 is preferred because that is the copy iOS can play.
function audioFromMedia(media: string[]): MediaGrant | null {
  let fallback: MediaGrant | null = null;
  for (let i = media.length - 1; i >= 0; i -= 1) {
    const raw = media[i];
    if (!raw) continue;
    try {
      const url = new URL(raw);
      const mime = url.searchParams.get("mime") ?? "";
      const itag = Number(url.searchParams.get("itag")) || 0;
      const isAudio = mime.startsWith("audio/") || [140, 139, 251, 250, 249].includes(itag);
      const pot = url.searchParams.get("pot") ?? "";
      if (!isAudio || !pot) continue;
      const candidate: MediaGrant = { url: raw, pot, itag, mime };
      if (mime.startsWith("audio/mp4") || itag === 140 || itag === 139) return candidate;
      fallback ??= candidate;
    } catch {
      // Ignore a malformed media URL.
    }
  }
  return fallback;
}

async function youtubeCookies(session: CdpSession | null): Promise<string> {
  if (!session) return "";
  try {
    const result = (await session.send("Network.getCookies", {
      urls: ["https://www.youtube.com"],
    })) as { cookies?: { name?: unknown; value?: unknown }[] };
    return (result.cookies ?? [])
      .filter(
        (cookie): cookie is { name: string; value: string } =>
          typeof cookie?.name === "string" && typeof cookie?.value === "string",
      )
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");
  } catch {
    return "";
  }
}

// Opens the watch page only long enough for YouTube's own player to run the
// attestation, then closes the browser. The Worker uses the token, visitor and
// cookie identity from this real session to ask for the audio itself, so a
// song costs a few seconds of browser time instead of the whole download.
const TOKEN_WAIT_MS = 15_000;
const MUSIC_WATCH_URL = "https://music.youtube.com/watch";

export async function browserPoToken(
  binding: BrowserBinding,
  videoId: string,
  signal?: AbortSignal,
): Promise<PoTokenGrant> {
  const browser = await puppeteer.launch(binding);
  try {
    const page = await browser.newPage();
    const captured = await captureMediaByCdp(page as unknown as PageLike);
    try {
      await page.setUserAgent(DESKTOP_USER_AGENT);
      await page.setExtraHTTPHeaders({ "accept-language": "en-US,en;q=0.9" });
      await page.evaluateOnNewDocument(pageCapture);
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
      // Cookies are best-effort; the page still works without them.
    }
    let diag = "";
    try {
      // YouTube Music's web player still hands out classic audio URLs, while
      // youtube.com's player is SABR-only (no URL the Worker can fetch).
      await page.goto(`${MUSIC_WATCH_URL}?v=${videoId}&hl=en&gl=US`, {
        waitUntil: "domcontentloaded",
        timeout: NAVIGATION_TIMEOUT_MS,
      });
      const started = Date.now();
      const deadline = started + TOKEN_WAIT_MS;
      let nudges = 0;
      for (;;) {
        if (signal?.aborted) throw new Error("Resolution cancelled.");
        if (nudges < 2 && Date.now() > started + 1_500 + nudges * 4_000) {
          nudges += 1;
          try {
            await page.evaluate(pagePlay);
          } catch {
            // A consent or challenge page simply has no player to press.
          }
        }
        let state: {
          visitorData: string;
          clientVersion: string;
          poToken: string;
          playerVisitorData: string;
          media: string[];
        };
        try {
          state = (await page.evaluate(pageGrant)) as typeof state;
        } catch {
          state = {
            visitorData: "",
            clientVersion: "",
            poToken: "",
            playerVisitorData: "",
            media: [],
          };
        }
        const media = [...(state.media ?? []), ...captured.media];
        const visitorData =
          state.visitorData || state.playerVisitorData || captured.player?.visitorData || "";
        const clientVersion =
          state.clientVersion || captured.player?.clientVersion || "";
        const poToken = state.poToken || captured.player?.poToken || "";
        const audio = audioFromMedia(media);
        const pot = audio?.pot ?? "";
        if (visitorData && clientVersion && (pot || poToken)) {
          const cookie = await youtubeCookies(captured.session);
          const isMp4 = Boolean(
            audio && (audio.mime.startsWith("audio/mp4") || audio.itag === 140 || audio.itag === 139),
          );
          return {
            poToken,
            pot,
            visitorData,
            clientVersion,
            cookie,
            audioUrl: isMp4 && audio ? audio.url : "",
            audioItag: audio?.itag ?? 0,
            audioMime: audio?.mime ?? "",
          };
        }
        if (Date.now() > deadline) break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      try {
        diag = JSON.stringify(await page.evaluate(pageDiagnostics));
      } catch {
        diag = "no diagnostics";
      }
    } catch (error) {
      diag = String(error).slice(0, 200);
    }
    throw new Error(`No PO token (${diag})`);
  } finally {
    await browser.close().catch(() => undefined);
  }
}
