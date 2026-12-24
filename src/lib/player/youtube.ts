// Official YouTube embed player for YouTube catalog tracks. Marea never
// extracts or stores YouTube audio: the iframe is rendered visibly in the
// page (see YouTubePanel) with its own controls, and the engine pauses it when
// the page is hidden, as YouTube's developer policies require.

interface YTPlayer {
  loadVideoById(opts: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(v: number): void;
  mute(): void;
  unMute(): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getIframe?(): HTMLIFrameElement;
  destroy?(): void;
}

interface YTNamespace {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YoutubeEvents {
  onPlaying: () => void;
  onPaused: () => void;
  onEnded: () => void;
  onBuffering: () => void;
  onError: (code: number) => void;
}

const HOST_ID = "marea-yt-player";
const HOST_TIMEOUT_MS = 4_000;
const READY_TIMEOUT_MS = 12_000;

let apiPromise: Promise<YTNamespace> | null = null;

function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        if (window.YT) resolve(window.YT);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = () => {
        apiPromise = null;
        reject(new Error("YouTube no está disponible."));
      };
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

// The panel is rendered by React when the player source becomes "youtube"; the
// engine can ask for the player a few frames earlier, so wait briefly for it.
function waitForHost(): Promise<HTMLElement> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const find = () => {
      const host = document.getElementById(HOST_ID);
      if (host) {
        resolve(host);
        return;
      }
      if (Date.now() - started > HOST_TIMEOUT_MS) {
        reject(new Error("El reproductor de YouTube no está visible."));
        return;
      }
      window.requestAnimationFrame(find);
    };
    find();
  });
}

export class YoutubeBackend {
  private player: YTPlayer | null = null;
  private ready: Promise<YTPlayer> | null = null;
  private host: HTMLElement | null = null;

  constructor(private events: YoutubeEvents) {}

  private ensure(): Promise<YTPlayer> {
    if (this.ready && this.host?.isConnected) return this.ready;
    this.player = null;
    this.host = null;
    const pending = (async () => {
      const host = await waitForHost();
      this.host = host;
      const YT = await loadApi();
      return new Promise<YTPlayer>((resolve, reject) => {
        host.replaceChildren();
        const inner = document.createElement("div");
        inner.style.width = "100%";
        inner.style.height = "100%";
        host.appendChild(inner);
        let settled = false;
        const p = new YT.Player(inner, {
          width: "100%",
          height: "100%",
          playerVars: {
            autoplay: 0,
            controls: 1,
            disablekb: 0,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              settled = true;
              this.player = p;
              const frame = p.getIframe?.();
              if (frame) {
                frame.style.width = "100%";
                frame.style.height = "100%";
                frame.style.border = "0";
                frame.title = "YouTube";
              }
              resolve(p);
            },
            onStateChange: (e: { data: number }) => {
              if (e.data === 1) this.events.onPlaying();
              else if (e.data === 2) this.events.onPaused();
              else if (e.data === 0) this.events.onEnded();
              else if (e.data === 3) this.events.onBuffering();
            },
            onError: (e: { data: number }) => this.events.onError(e.data),
          },
        });
        window.setTimeout(() => {
          if (!settled) reject(new Error("YouTube no está disponible."));
        }, READY_TIMEOUT_MS);
      });
    })();
    this.ready = pending.catch((error: unknown) => {
      this.ready = null;
      throw error;
    });
    return this.ready;
  }

  async load(videoId: string, volume: number, muted: boolean, autoplay = true): Promise<void> {
    const p = await this.ensure();
    p.setVolume(Math.round(volume * 100));
    if (muted) p.mute();
    else p.unMute();
    p.loadVideoById({ videoId });
    if (autoplay) p.playVideo();
    else p.pauseVideo();
  }

  play() {
    this.player?.playVideo();
  }
  pause() {
    this.player?.pauseVideo();
  }
  stop() {
    this.player?.stopVideo();
  }
  seek(ms: number) {
    this.player?.seekTo(ms / 1000, true);
  }
  setVolume(v: number, muted: boolean) {
    if (!this.player) return;
    this.player.setVolume(Math.round(v * 100));
    if (muted) this.player.mute();
    else this.player.unMute();
  }
  positionMs(): number {
    return (this.player?.getCurrentTime() ?? 0) * 1000;
  }
  durationMs(): number {
    return (this.player?.getDuration() ?? 0) * 1000;
  }
}
