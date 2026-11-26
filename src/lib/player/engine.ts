// Browser player: direct catalog audio through Web Audio (10-band equalizer),
// with the YouTube embed as the last-resort fallback.
import { catalog } from "@/lib/catalog/catalog";
import { audioProxyUrl } from "@/lib/player/audio-proxy";
import { toClientTrack, largeCover, type Track } from "@/lib/music/model";
import { EQ_BANDS, EQ_BAND_Q, eqPreampDb, isEqActive } from "./equalizer";
import { currentTrack, getPlayerState, setPlayerState, type PlayerState } from "./store";
import { isYoutubeId, nextIndex, previousIndex, shuffleAround } from "./queue";
import { YoutubeBackend } from "./youtube";
import { PlayTracker } from "./telemetry";
import { isIOSDevice, isMobilePlaybackDevice } from "./platform";

class PlayerEngine {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private filters: BiquadFilterNode[] = [];
  private preamp: GainNode | null = null;
  private yt: YoutubeBackend;
  private token = 0;
  private ytTimer: ReturnType<typeof setInterval> | null = null;
  private tracker = new PlayTracker();
  private radioLoading = false;
  private fallbackVideoId: string | null = null;
  private readonly mobilePlayback = isMobilePlaybackDevice();
  private lastNativeTime = 0;
  private loading = false;
  private mediaPrimed = false;
  private keepAlive: HTMLAudioElement | null = null;
  private retryArmed = false;
  private nativeUrl: string | null = null;
  private nativeProxied = false;
  private nativeToken = 0;
  private readonly silenceUrl = "/audio/silence.wav";

  constructor() {
    this.audio = new Audio();
    this.audio.preload = "auto";
    // Direct mobile playback must not opt into CORS: the element owns the
    // stream and background sessions are more reliable without it. When the
    // mobile equalizer is enabled we switch back to the relayed/CORS path.
    this.applyCrossOrigin();
    this.audio.setAttribute("playsinline", "true");
    this.audio.setAttribute("webkit-playsinline", "true");
    // On phones and tablets the element must own the audio output. A Web Audio
    // graph is great for the EQ on desktop, but mobile browsers can suspend it
    // when the screen locks, cutting the music off in the background.
    this.audio.loop = this.mobilePlayback;
    // iOS keeps an audio session alive in the background only while the media
    // element belongs to the document. A detached `new Audio()` is paused when
    // the screen locks, so mount it invisibly instead of leaving it floating.
    this.audio.id = "marea-audio";
    this.audio.tabIndex = -1;
    this.audio.setAttribute("aria-hidden", "true");
    this.audio.style.cssText =
      "position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;";
    if (typeof document !== "undefined") {
      const mount = () => {
        document.body?.appendChild(this.audio);
        if (!isIOSDevice()) return;
        // A second, permanently silent element keeps WebKit's audio session
        // active while the real element swaps streams (WebKit bug 261554). It
        // also makes hardware/lock-screen transport actions survive suspension.
        // iOS Safari needs the playback audio session to stay active so that
      // audio continues when the screen locks. Call enablePlaybackAudioSession
      // early so the session is established before any async track load.
      this.enablePlaybackAudioSession();
      const keepAlive = new Audio(this.silenceUrl);
        // iOS Safari needs the playback audio session to stay active so that
        // audio continues when the screen locks. Call enablePlaybackAudioSession
        // early so the session is established before any async track load.
        this.enablePlaybackAudioSession();
        keepAlive.id = "marea-audio-keepalive";
        keepAlive.loop = true;
        keepAlive.preload = "auto";
        keepAlive.setAttribute("playsinline", "true");
        keepAlive.setAttribute("aria-hidden", "true");
        keepAlive.style.cssText =
          "position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;";
        document.body?.appendChild(keepAlive);
        this.keepAlive = keepAlive;
      };
      if (document.body) mount();
      else document.addEventListener("DOMContentLoaded", mount, { once: true });
    }
    const a = this.audio;
    a.addEventListener("playing", () => this.onPlaying());
    a.addEventListener("pause", () => {
      if (this.isNative()) this.onPaused();
    });
    a.addEventListener("waiting", () => setPlayerState({ buffering: true }));
    a.addEventListener("timeupdate", () => {
      if (!this.isNative() || this.loading) return;
      const time = a.currentTime;
      // Mobile playback loops the element so iOS keeps its audio session open.
      // A jump from the end to the start is therefore the real "track ended".
      if (
        this.mobilePlayback &&
        a.loop &&
        Number.isFinite(a.duration) &&
        a.duration > 2 &&
        !a.seeking &&
        this.lastNativeTime > a.duration - 1.25 &&
        time < 0.75
      ) {
        this.lastNativeTime = 0;
        this.onEnded();
        return;
      }
      this.lastNativeTime = time;
      setPlayerState({ positionMs: time * 1000 });
      this.tracker.tick(true);
      this.syncMediaSessionPosition();
    });
    a.addEventListener("durationchange", () => {
      if (this.isNative() && Number.isFinite(a.duration)) {
        setPlayerState({ durationMs: a.duration * 1000 });
        this.syncMediaSessionPosition();
      }
    });
    a.addEventListener("loadedmetadata", () => this.syncMediaSessionPosition());
    a.addEventListener("seeking", () => {
      this.lastNativeTime = a.currentTime;
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.enablePlaybackAudioSession();
        if (this.ctx?.state === "suspended") void this.ctx.resume();
        if (getPlayerState().isPlaying) this.startKeepAlive();
        return;
      }
      if (this.ctx?.state === "suspended") void this.ctx.resume();
      this.syncMediaSessionPosition();
    });
    a.addEventListener("ended", () => {
      if (this.isNative()) this.onEnded();
    });
    a.addEventListener("error", () => {
      if (!this.isNative() || !a.getAttribute("src")) return;
      if (this.nativeToken !== this.token) return;
      const track = currentTrack();
      if (!track) return;
      // Mobile audio is loaded straight from the signed stream so it is not tied
      // to the page or the worker while iOS is suspended. If that direct URL is
      // rejected, retry the same object through the same-origin relay.
      if (this.nativeUrl && !this.nativeProxied) {
        void this.startNative(this.nativeUrl, "stream", this.token, true);
        return;
      }
      // A signed URL can expire or be missing for a track: try direct audio
      // before falling back to the YouTube iframe.
      if (this.src() === "stream" && this.fallbackVideoId) {
        void this.playIframe(this.fallbackVideoId, this.token);
      } else {
        void this.playFallback(track, this.token);
      }
    });
    this.yt = new YoutubeBackend({
      onPlaying: () => this.onPlaying(),
      onPaused: () => this.onPaused(),
      onEnded: () => this.onEnded(),
      onBuffering: () => setPlayerState({ buffering: true }),
      onError: () => {
        setPlayerState({
          buffering: false,
          isPlaying: false,
          error: "Esta canción no se puede reproducir.",
        });
        setTimeout(() => {
          if (getPlayerState().error) this.next(true);
        }, 1500);
      },
    });
    this.applyVolume();
    this.setupMediaSession();
  }

  private src() {
    return getPlayerState().source;
  }

  private isNative() {
    const source = this.src();
    return source === "stream";
  }

  // ---- audio graph -------------------------------------------------------
  canEqualize() {
    if (typeof window === "undefined") return false;
    return Boolean(
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext,
    );
  }

  // Direct audio is the default on phones because it is the path that survives
  // the lock screen most reliably. The equalizer opts into the processed path.
  isMobilePlayback() {
    return this.mobilePlayback;
  }

  private usesProcessedAudio() {
    return !this.mobilePlayback || getPlayerState().eqMobile;
  }

  private applyCrossOrigin() {
    if (this.usesProcessedAudio()) {
      if (this.audio.crossOrigin !== "anonymous") this.audio.crossOrigin = "anonymous";
    } else if (this.audio.hasAttribute("crossorigin")) {
      this.audio.removeAttribute("crossorigin");
    }
  }

  // The processed path needs the same-origin relay: Web Audio would receive
  // silence from a cross-origin media element that has no CORS approval.
  activateMobileEqualizer() {
    if (!this.mobilePlayback) return;
    setPlayerState({ eqMobile: true, eqEnabled: true });
    this.applyCrossOrigin();
    this.applyEq();
    if (!this.nativeUrl || !this.isNative() || this.nativeProxied) return;
    const source = this.src();
    if (source !== "stream") return;
    void this.startNative(
      this.nativeUrl,
      source,
      this.token,
      true,
      this.audio.currentTime,
      !this.audio.paused,
    );
  }

  private ensureGraph() {
    if (this.ctx || !this.canEqualize() || !this.usesProcessedAudio()) return;
    try {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(this.audio);
      const preamp = ctx.createGain();
      let node: AudioNode = preamp;
      source.connect(preamp);
      this.filters = EQ_BANDS.map((freq, i) => {
        const f = ctx.createBiquadFilter();
        f.type = i === 0 ? "lowshelf" : i === EQ_BANDS.length - 1 ? "highshelf" : "peaking";
        f.frequency.value = freq;
        f.Q.value = EQ_BAND_Q;
        node.connect(f);
        node = f;
        return f;
      });
      node.connect(ctx.destination);
      this.ctx = ctx;
      this.preamp = preamp;
      if (ctx.state === "suspended") void ctx.resume();
      this.applyEq();
    } catch {
      this.ctx = null;
    }
  }

  applyEq() {
    if (!this.canEqualize()) return;
    if (!this.ctx && !this.usesProcessedAudio()) return;
    this.ensureGraph();
    const { eqEnabled, eqGains } = getPlayerState();
    const active = isEqActive(eqEnabled, eqGains);
    const t = this.ctx?.currentTime ?? 0;
    this.filters.forEach((f, i) => f.gain.setTargetAtTime(active ? (eqGains[i] ?? 0) : 0, t, 0.02));
    this.preamp?.gain.setTargetAtTime(active ? Math.pow(10, eqPreampDb(eqGains) / 20) : 1, t, 0.02);
  }

  private applyVolume() {
    const { volume, muted } = getPlayerState();
    this.audio.volume = volume;
    this.audio.muted = muted;
    this.yt.setVolume(volume, muted);
  }

  // Must run inside the user's tap/click so mobile browsers allow sound.
  private unlock() {
    this.enablePlaybackAudioSession();
    this.primeMobileAudio();
    this.applyCrossOrigin();
    this.ensureGraph();
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }

  // iOS 16.4+ exposes the Web Audio Session API. Asking for the playback
  // category is what lets Safari keep the element audible under the lock
  // screen instead of treating the page as a short-lived sound effect.
  private enablePlaybackAudioSession() {
    try {
      const session = (navigator as unknown as { audioSession?: { type?: string } }).audioSession;
      if (session && session.type !== "playback") session.type = "playback";
    } catch {
      // The API is optional and unrestricted on older Safari versions.
    }
  }

  // iOS only grants long-lived background playback to a media element that has
  // already started inside a user gesture. Track streams arrive after an async
  // lookup, so start a silent inaudible loop on the tap and swap its source once
  // the real URL is ready; the same element keeps the audio session alive when
  // the screen locks.
  private primeMobileAudio() {
    if (!this.mobilePlayback) return;
    this.startKeepAlive();
    if (this.mediaPrimed) return;
    if (this.audio.getAttribute("src")) {
      this.mediaPrimed = true;
      return;
    }
    try {
      this.mediaPrimed = true;
      this.audio.loop = true;
      this.audio.src = this.silenceUrl;
      void this.audio.play().catch(() => {
        this.mediaPrimed = false;
      });
    } catch {
      this.mediaPrimed = false;
    }
  }

  private startKeepAlive() {
    const keepAlive = this.keepAlive;
    if (!keepAlive || !keepAlive.paused) return;
    void keepAlive.play().catch(() => undefined);
  }

  private stopKeepAlive() {
    this.keepAlive?.pause();
  }

  // If iOS refuses the first stream that arrives after the async lookup, the
  // next tap anywhere retries it inside a fresh user gesture instead of leaving
  // the player silently stuck.
  private armPlayRetry(token: number) {
    if (this.retryArmed) return;
    this.retryArmed = true;
    const retry = () => {
      window.removeEventListener("pointerdown", retry, true);
      window.removeEventListener("touchstart", retry, true);
      this.retryArmed = false;
      if (token === this.token) void this.audio.play().catch(() => undefined);
    };
    window.addEventListener("pointerdown", retry, { capture: true, once: true });
    window.addEventListener("touchstart", retry, { capture: true, once: true });
  }

  // Keep the element running through an async track change while the page is
  // hidden, otherwise pausing to resolve the next stream ends the iOS session.
  private shouldKeepAudioAlive() {
    if (!this.mobilePlayback) return false;
    // The silent primer may still be resolving its first play() promise at this
    // point; never pause it or iOS loses the activation we just earned.
    if (this.audio.getAttribute("src") === this.silenceUrl) return true;
    if (this.audio.paused) return false;
    return document.hidden;
  }

  // ---- loading -----------------------------------------------------------
  playTracks(tracks: Track[], startIndex = 0, context: string | null = null) {
    const list = tracks.filter((t) => t.id);
    if (!list.length) return;
    this.unlock();
    const { shuffle } = getPlayerState();
    const start = Math.min(Math.max(0, startIndex), list.length - 1);
    const queue = shuffle ? shuffleAround(list, start) : list;
    setPlayerState({ queue, original: list, index: shuffle ? 0 : start, context });
    void this.load();
  }

  jumpTo(index: number) {
    const { queue } = getPlayerState();
    if (!queue[index]) return;
    this.unlock();
    setPlayerState({ index });
    void this.load();
  }

  private async load() {
    const token = ++this.token;
    const track = currentTrack();
    const keepAudio = this.shouldKeepAudioAlive();
    this.loading = true;
    this.stopBackends(keepAudio);
    if (!track) {
      this.loading = false;
      return;
    }
    this.tracker.start(track, getPlayerState().context);
    setPlayerState({
      positionMs: 0,
      durationMs: track.durationMs,
      buffering: true,
      error: null,
      source: null,
      isPlaying: false,
    });
    this.fallbackVideoId = null;
    this.updateMetadata(track);
    await this.playFallback(track, token);
  }

  // Direct catalog audio through the same-origin relay, then the YouTube iframe.
  private async startNative(
    url: string,
    source: "stream",
    token: number,
    forceProxy = false,
    startAt = 0,
    autoplay = true,
  ) {
    setPlayerState({ source });
    this.lastNativeTime = 0;
    this.loading = false;
    this.nativeUrl = url;
    this.nativeToken = token;
    // Direct audio can be played by the media element on phones. YouTube's
    // signed URLs need relay headers, and any processed/equalized path needs
    // the same-origin relay for CORS, so those stay proxied.
    this.nativeProxied =
      forceProxy ||
      !this.mobilePlayback ||
      source === "stream" ||
      (this.mobilePlayback && getPlayerState().eqMobile);
    this.enablePlaybackAudioSession();
    this.applyCrossOrigin();
    this.audio.loop = this.mobilePlayback;
    this.audio.src = this.nativeProxied ? audioProxyUrl(url) : url;
    if (startAt > 0) {
      const seek = () => {
        if (token !== this.token) return;
        try {
          this.audio.currentTime = startAt;
        } catch {
          // Seeking is best-effort while the new stream is loading.
        }
      };
      if (this.audio.readyState >= 1) seek();
      else this.audio.addEventListener("loadedmetadata", seek, { once: true });
    }
    this.applyEq();
    if (!autoplay) {
      setPlayerState({ buffering: false, isPlaying: false });
      return;
    }
    try {
      await this.audio.play();
    } catch {
      if (token === this.token) {
        setPlayerState({ isPlaying: false, buffering: false });
        this.armPlayRetry(token);
      }
    }
  }

  private async resolveVideoId(track: Track): Promise<string | null> {
    if (isYoutubeId(track.id)) return track.id;
    const found = await catalog
      .search(`${track.title} ${track.artists}`, "track")
      .catch(() => null);
    return found?.items.find((i) => i.type === "track")?.id ?? null;
  }

  // Safari cannot decode Opus/WebM in an <audio> element. Ask YouTube for AAC
  // there so the native path keeps working instead of immediately hitting the
  // iframe fallback.
  private preferredCodec(): "opus" | "aac" {
    // iOS can advertise partial WebM support while failing to decode Opus in a
    // media element, so always ask YouTube for the AAC/MP4 stream there.
    if (isIOSDevice()) return "aac";
    try {
      const probe = document.createElement("audio");
      return probe.canPlayType('audio/webm; codecs="opus"') ? "opus" : "aac";
    } catch {
      return "aac";
    }
  }

  private async playFallback(track: Track, token: number) {
    const videoId = await this.resolveVideoId(track);
    if (token !== this.token) return;
    if (!videoId) {
      this.loading = false;
      setPlayerState({ buffering: false, error: "Esta canción no se puede reproducir." });
      return;
    }
    this.fallbackVideoId = videoId;
    this.audio.pause();
    this.audio.removeAttribute("src");
    try {
      const stream = await catalog.stream(videoId, this.preferredCodec());
      if (token !== this.token) return;
      if (stream?.url) {
        await this.startNative(stream.url, "stream", token);
        return;
      }
    } catch {
      // YouTube may refuse direct audio; the iframe is still available.
    }
    if (token !== this.token) return;
    await this.playIframe(videoId, token);
  }

  private async playIframe(videoId: string, token: number) {
    this.loading = false;
    this.audio.pause();
    this.audio.removeAttribute("src");
    setPlayerState({ source: "youtube" });
    const { volume, muted } = getPlayerState();
    try {
      await this.yt.load(videoId, volume, muted);
    } catch {
      if (token === this.token)
        setPlayerState({ buffering: false, error: "No se pudo cargar la canción." });
      return;
    }
    if (this.ytTimer) clearInterval(this.ytTimer);
    this.ytTimer = setInterval(() => {
      if (this.src() !== "youtube") return;
      const d = this.yt.durationMs();
      setPlayerState({ positionMs: this.yt.positionMs(), ...(d > 0 ? { durationMs: d } : {}) });
      this.tracker.tick(getPlayerState().isPlaying);
    }, 500);
  }

  private stopBackends(keepAudio = false) {
    if (!keepAudio) this.audio.pause();
    this.yt.pause();
    if (this.ytTimer) clearInterval(this.ytTimer);
    this.ytTimer = null;
  }

  // ---- events ------------------------------------------------------------
  private onPlaying() {
    this.enablePlaybackAudioSession();
    if (this.ctx?.state === "suspended") void this.ctx.resume();
    setPlayerState({ isPlaying: true, buffering: false, error: null });
    this.tracker.playing();
    this.syncMediaSessionState("playing");
    this.syncMediaSessionPosition();
  }

  private onPaused() {
    setPlayerState({ isPlaying: false });
    this.tracker.paused();
    this.syncMediaSessionState("paused");
  }

  private onEnded() {
    const { repeat } = getPlayerState();
    this.tracker.completed(repeat === "one");
    if (repeat === "one") {
      this.seek(0);
      this.resume();
      return;
    }
    this.next(true);
  }

  // ---- controls ----------------------------------------------------------
  toggle() {
    const s = getPlayerState();
    if (!currentTrack(s)) return;
    if (s.isPlaying) this.pause();
    else this.resume();
  }

  pause() {
    this.stopKeepAlive();
    if (this.src() === "youtube") this.yt.pause();
    else this.audio.pause();
  }

  resume() {
    this.unlock();
    const s = getPlayerState();
    if (s.source === "youtube") this.yt.play();
    else if (s.source === "stream") void this.audio.play().catch(() => undefined);
    else if (currentTrack(s)) void this.load();
  }

  next(auto = false) {
    const s = getPlayerState();
    if (!auto) this.unlock();
    const n = nextIndex(
      s.queue.length,
      s.index,
      s.repeat === "one" && !auto ? "all" : s.repeat === "one" ? "off" : s.repeat,
    );
    if (n !== null) {
      setPlayerState({ index: n });
      void this.load();
      return;
    }
    if (s.autoplay && currentTrack(s)) {
      void this.appendRadio(true);
      return;
    }
    this.tracker.flush();
    this.stopBackends();
    this.stopKeepAlive();
    setPlayerState({ isPlaying: false, positionMs: 0 });
  }

  previous() {
    this.unlock();
    const s = getPlayerState();
    if (s.positionMs > 3000) {
      this.seek(0);
      return;
    }
    setPlayerState({ index: previousIndex(s.queue.length, s.index, s.repeat) });
    void this.load();
  }

  seek(ms: number) {
    const s = getPlayerState();
    if (ms < s.positionMs) this.tracker.seekBack();
    if (s.source === "youtube") this.yt.seek(ms);
    else if (this.isNative()) this.audio.currentTime = ms / 1000;
    setPlayerState({ positionMs: ms });
  }

  setVolume(volume: number) {
    setPlayerState({ volume: Math.min(1, Math.max(0, volume)), muted: false });
    this.applyVolume();
  }

  toggleMute() {
    setPlayerState({ muted: !getPlayerState().muted });
    this.applyVolume();
  }

  toggleShuffle() {
    const s = getPlayerState();
    const track = currentTrack(s);
    if (!s.shuffle) {
      setPlayerState({
        shuffle: true,
        queue: shuffleAround(s.queue, s.index),
        index: track ? 0 : -1,
      });
    } else {
      const idx = track ? s.original.findIndex((t) => t.id === track.id) : -1;
      const base = idx >= 0 ? s.original : s.queue;
      setPlayerState({ shuffle: false, queue: base, index: idx >= 0 ? idx : s.index });
    }
  }

  cycleRepeat() {
    const r = getPlayerState().repeat;
    setPlayerState({ repeat: r === "off" ? "all" : r === "all" ? "one" : "off" });
  }

  addToQueue(track: Track) {
    const s = getPlayerState();
    if (!currentTrack(s)) return this.playTracks([track]);
    setPlayerState({ queue: [...s.queue, track], original: [...s.original, track] });
  }

  playNext(track: Track) {
    const s = getPlayerState();
    if (!currentTrack(s)) return this.playTracks([track]);
    const queue = s.queue.slice();
    queue.splice(s.index + 1, 0, track);
    setPlayerState({ queue, original: [...s.original, track] });
  }

  removeFromQueue(index: number) {
    const s = getPlayerState();
    if (index === s.index) return;
    const removed = s.queue[index];
    const queue = s.queue.filter((_, i) => i !== index);
    setPlayerState({
      queue,
      original: s.original.filter((t) => t !== removed),
      index: index < s.index ? s.index - 1 : s.index,
    });
  }

  async startRadio(track: Track) {
    this.playTracks([track], 0, `radio:${track.id}`);
    await this.appendRadio(false);
  }

  private async appendRadio(playAfter: boolean) {
    const s = getPlayerState();
    const seed = currentTrack(s);
    if (!seed || this.radioLoading) return;
    this.radioLoading = true;
    try {
      const res = await catalog.radio(seed.id, 25);
      const seen = new Set(getPlayerState().queue.map((t) => t.id));
      const extra = res.items.map(toClientTrack).filter((t) => t.id && !seen.has(t.id));
      if (!extra.length) {
        if (playAfter) setPlayerState({ isPlaying: false });
        return;
      }
      const now = getPlayerState();
      setPlayerState({ queue: [...now.queue, ...extra], original: [...now.original, ...extra] });
      if (playAfter) {
        setPlayerState({ index: now.queue.length });
        void this.load();
      }
    } catch {
      if (playAfter) setPlayerState({ isPlaying: false });
    } finally {
      this.radioLoading = false;
    }
  }

  stopAll() {
    this.tracker.flush();
    this.stopBackends();
    this.stopKeepAlive();
    this.audio.removeAttribute("src");
    this.nativeUrl = null;
    this.nativeToken = this.token;
    this.loading = false;
    // A fresh session needs a fresh gesture prime, otherwise the next async
    // track would start behind the lock screen without an audio session.
    this.mediaPrimed = false;
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = "none";
      } catch {
        // Media Session is optional in embedded browsers.
      }
    }
    setPlayerState({
      queue: [],
      original: [],
      index: -1,
      isPlaying: false,
      source: null,
      positionMs: 0,
      fullscreen: false,
    });
  }

  // ---- system media controls (lock screen, headphones, keyboard) ---------
  private setupMediaSession() {
    if (!("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler) => {
      try {
        ms.setActionHandler(a, h);
      } catch {
        // Some platforms expose only a subset of the hardware actions.
      }
    };
    const seekBy = (seconds: number) => {
      const { positionMs, durationMs } = getPlayerState();
      const max = durationMs > 0 ? durationMs : Number.POSITIVE_INFINITY;
      this.seek(Math.max(0, Math.min(max, positionMs + seconds * 1000)));
    };
    set("play", () => this.resume());
    set("pause", () => this.pause());
    set("stop", () => this.pause());
    set("previoustrack", () => this.previous());
    set("nexttrack", () => this.next());
    set("seekbackward", (d) => seekBy(-(d.seekOffset ?? 10)));
    set("seekforward", (d) => seekBy(d.seekOffset ?? 10));
    set("seekto", (d) => {
      if (d.seekTime !== undefined) this.seek(d.seekTime * 1000);
    });
  }

  private syncMediaSessionState(state: "playing" | "paused" | "none") {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      // Some embedded browsers expose Media Session without allowing state writes.
    }
  }

  private syncMediaSessionPosition() {
    if (!this.isNative() || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession as MediaSession & {
      setPositionState?: (state?: MediaPositionState) => void;
    };
    if (typeof ms.setPositionState !== "function") return;
    const duration = this.audio.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    try {
      ms.setPositionState({
        duration,
        playbackRate: this.audio.playbackRate > 0 ? this.audio.playbackRate : 1,
        position: Math.min(duration, Math.max(0, this.audio.currentTime || 0)),
      });
    } catch {
      // Ignore transient invalid states while a new stream is loading.
    }
  }

  private updateMetadata(track: Track) {
    if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    const artwork = track.coverUrl
      ? [96, 256, 512].map((size) => ({
          src: largeCover(track.coverUrl, size),
          sizes: `${size}x${size}`,
        }))
      : [];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artists,
        album: track.album?.title ?? "Marea",
        artwork,
      });
    } catch {
      // Metadata is a progressive enhancement; playback must not depend on it.
    }
  }
}

let engine: PlayerEngine | null = null;

// Browser-only: call from event handlers or effects.
export function player(): PlayerEngine {
  if (!engine) engine = new PlayerEngine();
  return engine;
}

export type { PlayerState };
