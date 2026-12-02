// A browser is the one "address" YouTube does not bot-check: a plain request from
// the Worker is a script and gets "Sign in to confirm you're not a bot", while a
// real Chromium runs the challenge and its player gets served normally.
// Cloudflare lends that browser through the BROWSER binding (Browser Run), which
// is why this module only exists on the server.
//
// The URLs a browser receives are bound to the browser's own address (`sparams`
// covers `ip`), so they are useless to a relay running from another one. What is
// portable is the attestation: the player sends a `poToken` with its request, and
// the Worker can bring that to its own player request. One browser visit mints a
// token that the isolate reuses for a while.
import puppeteer from "@cloudflare/puppeteer";

export type BrowserBinding = Parameters<typeof puppeteer.launch>[0];

export interface IntegrityToken {
  poToken: string;
  visitorData: string;
}

const DESKTOP_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
const NAVIGATION_TIMEOUT_MS = 25_000;
const TOKEN_WAIT_MS = 15_000;
const TOKEN_TTL_MS = 30 * 60 * 1000;

let cached: { token: IntegrityToken; expiresAt: number } | null = null;

// The binding only exists on Workers. In `vite dev` the import cannot resolve,
// so the caller falls back to resolving over plain HTTP.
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

// Runs before the page's own scripts: puppeteer's request events do not reach the
// Worker here, so the player call is inspected where it is made.
function pageCapture() {
  const state: { poToken: string; visitorData: string } = { poToken: "", visitorData: "" };
  (window as unknown as { __marea?: unknown }).__marea = state;
  const remember = (body: unknown) => {
    try {
      const text = typeof body === "string" ? body : "";
      if (!text.includes("poToken")) return;
      const parsed = JSON.parse(text) as {
        serviceIntegrityDimensions?: { poToken?: unknown };
        context?: { client?: { visitorData?: unknown } };
      };
      const poToken = parsed.serviceIntegrityDimensions?.poToken;
      const visitorData = parsed.context?.client?.visitorData;
      if (typeof poToken === "string" && poToken) state.poToken = poToken;
      if (typeof visitorData === "string" && visitorData) state.visitorData = visitorData;
    } catch {
      // A body that is not JSON is not the player call.
    }
  };
  const target = window as unknown as { fetch: (...args: unknown[]) => Promise<Response> };
  const originalFetch = target.fetch.bind(window);
  target.fetch = (...args: unknown[]) => {
    const url = String(
      typeof args[0] === "string" ? args[0] : ((args[0] as { url?: unknown })?.url ?? ""),
    );
    if (url.includes("/youtubei/v1/player"))
      remember((args[1] as { body?: unknown } | undefined)?.body);
    return originalFetch(...args);
  };
  const proto = XMLHttpRequest.prototype as unknown as {
    open: (...args: unknown[]) => void;
    send: (...args: unknown[]) => void;
  };
  const originalOpen = proto.open.bind(XMLHttpRequest.prototype);
  const originalSend = proto.send.bind(XMLHttpRequest.prototype);
  let playerRequest = false;
  proto.open = (...args: unknown[]) => {
    playerRequest = String(args[1] ?? "").includes("/youtubei/v1/player");
    originalOpen(...args);
  };
  proto.send = (...args: unknown[]) => {
    if (playerRequest) remember(args[0]);
    originalSend(...args);
  };
}

// Also runs inside the page: only the two strings come back.
function pageToken() {
  const state = (window as unknown as { __marea?: { poToken?: string; visitorData?: string } })
    .__marea;
  const video = document.querySelector("video");
  return {
    poToken: state?.poToken ?? "",
    visitorData: state?.visitorData ?? "",
    video: video ? `${video.readyState}/${Math.round(video.currentTime)}` : null,
    title: document.title,
  };
}

// The page answers the bot check but does not start by itself, and it is playing
// that makes the player send its attested request. Muted playback is allowed
// without a gesture, which is enough.
function pagePlay() {
  const video = document.querySelector("video");
  if (video) {
    video.muted = true;
    void video.play().catch(() => undefined);
  }
  const button = document.querySelector(".ytp-large-play-button, button.ytp-play-button");
  if (button instanceof HTMLElement) button.click();
}

interface PageLike {
  evaluate: (fn: () => unknown) => Promise<unknown>;
}

export async function browserIntegrity(
  binding: BrowserBinding,
  videoId: string,
  signal?: AbortSignal,
): Promise<IntegrityToken> {
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  const browser = await puppeteer.launch(binding);
  const notes: string[] = [];
  try {
    const page = await browser.newPage();
    try {
      await page.setUserAgent(DESKTOP_USER_AGENT);
      await page.setExtraHTTPHeaders({ "accept-language": "en-US,en;q=0.9" });
      await page.evaluateOnNewDocument(pageCapture);
    } catch {
      // Older bindings ignore these; the page still loads with defaults.
    }
    for (const url of [
      `https://www.youtube.com/watch?v=${videoId}&hl=en&gl=US`,
      `https://www.youtube.com/embed/${videoId}?autoplay=1&hl=en`,
    ]) {
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAVIGATION_TIMEOUT_MS });
      } catch (error) {
        notes.push(`navigation: ${String(error).slice(0, 120)}`);
        continue;
      }
      const started = Date.now();
      const deadline = started + TOKEN_WAIT_MS;
      let nudges = 0;
      for (;;) {
        if (signal?.aborted) throw new Error("Resolution cancelled.");
        if (nudges < 4 && Date.now() > started + 1_000 + nudges * 3_500) {
          nudges += 1;
          try {
            await page.evaluate(pagePlay);
          } catch {
            // A consent or challenge page simply has no player to press.
          }
        }
        let state: { poToken: string; visitorData: string; video: string | null; title: string };
        try {
          state = (await page.evaluate(pageToken)) as typeof state;
        } catch {
          state = { poToken: "", visitorData: "", video: null, title: "" };
        }
        if (state.poToken) {
          const token = {
            poToken: state.poToken,
            visitorData: state.visitorData,
          };
          cached = { token, expiresAt: Date.now() + TOKEN_TTL_MS };
          return token;
        }
        if (Date.now() > deadline) break;
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      notes.push("no player request in time");
    }
    throw new Error(`No browser token (${notes.join(" | ")})`);
  } finally {
    await browser.close().catch(() => undefined);
  }
}
