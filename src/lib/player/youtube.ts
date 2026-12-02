// Fallback for songs without a direct stream: the official YouTube embed player.
// The equalizer cannot process it (the audio stays inside YouTube's frame).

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

export class YoutubeBackend {
  private player: YTPlayer | null = null;
  private ready: Promise<YTPlayer> | null = null;
  private host: HTMLElement | null = null;
  private revealed = false;

  constructor(private events: YoutubeEvents) {}

  private ensure(): Promise<YTPlayer> {
    if (this.ready) return this.ready;
    this.ready = loadApi().then(
      (YT) =>
        new Promise<YTPlayer>((resolve) => {
          let host = document.getElementById("marea-yt-host");
          if (!host) {
            host = document.createElement("div");
            host.id = "marea-yt-host";
            host.setAttribute("aria-hidden", "true");
            host.style.cssText =
              "position:fixed;left:-9999px;bottom:0;width:200px;height:200px;pointer-events:none;";
            const inner = document.createElement("div");
            host.appendChild(inner);
            document.body.appendChild(host);
          }
          this.host = host;
          const target = host.firstElementChild as HTMLElement;
          const p = new YT.Player(target, {
            width: 200,
            height: 200,
            // Controls are off while the player is hidden behind the app's own
            // bar, but iOS needs something to tap (see reveal()).
            playerVars: { autoplay: 1, controls: 1, disablekb: 1, playsinline: 1, rel: 0 },
            events: {
              onReady: () => {
                this.player = p;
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
        }),
    );
    return this.ready;
  }

  // iOS (and only iOS here) refuses to start an embed from a script call: the
  // play has to come from a tap inside the frame. Parked offscreen there is
  // nothing to tap, so the player is shown above the bar instead and the user
  // starts it by hand.
  reveal() {
    const host = this.host;
    if (!host || this.revealed) return;
    this.revealed = true;
    host.style.cssText = [
      "position:fixed",
      "left:50%",
      "transform:translateX(-50%)",
      "bottom:calc(env(safe-area-inset-bottom) + 84px)",
      "width:min(360px, calc(100vw - 24px))",
      "height:min(220px, 42vh)",
      "z-index:60",
      "overflow:hidden",
      "border-radius:14px",
      "background:#000",
      "box-shadow:0 14px 36px rgba(0,0,0,0.45)",
      "pointer-events:auto",
    ].join(";");
    host.setAttribute("aria-hidden", "false");
    if (!document.getElementById("marea-yt-style")) {
      const style = document.createElement("style");
      style.id = "marea-yt-style";
      style.textContent =
        "#marea-yt-host iframe{position:absolute;inset:0;width:100%!important;height:100%!important;border:0;}";
      document.head.appendChild(style);
    }
  }

  hide() {
    const host = this.host;
    if (!host || !this.revealed) return;
    this.revealed = false;
    host.style.cssText =
      "position:fixed;left:-9999px;bottom:0;width:200px;height:200px;pointer-events:none;";
    host.setAttribute("aria-hidden", "true");
  }

  isRevealed() {
    return this.revealed;
  }

  async load(videoId: string, volume: number, muted: boolean): Promise<void> {
    const p = await this.ensure();
    p.setVolume(Math.round(volume * 100));
    if (muted) p.mute();
    else p.unMute();
    p.loadVideoById({ videoId });
    p.playVideo();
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
