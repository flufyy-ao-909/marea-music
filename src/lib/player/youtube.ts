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
          const target = host.firstElementChild as HTMLElement;
          const p = new YT.Player(target, {
            width: 200,
            height: 200,
            playerVars: { autoplay: 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0 },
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
