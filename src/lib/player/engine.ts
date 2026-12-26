// Browser player: direct catalog audio through Web Audio (10-band equalizer),
// with the hidden YouTube embed as the last-resort fallback.
import { catalog } from "@/lib/catalog/catalog";
import { audioProxyUrl, isAllowedAudioUrl } from "@/lib/player/audio-proxy";
import { toClientTrack, largeCover, type Track } from "@/lib/music/model";
import { EQ_BANDS, EQ_BAND_Q, eqPreampDb, isEqActive } from "./equalizer";
import { currentTrack, getPlayerState, setPlayerState, type PlayerState } from "./store";
import { isYoutubeId, nextIndex, previousIndex, shuffleAround } from "./queue";
import { YoutubeBackend } from "./youtube";
import { PlayTracker } from "./telemetry";
import { isIOSDevice, isMobilePlaybackDevice } from "./platform";
import { isLoopWrap } from "./loop";
import {
  androidAutoControl,
  initAndroidAuto,
  releaseAndroidAuto,
  type AndroidAutoState,
} from "./android-auto";

interface PrefetchedStream {
  trackId: string;
  videoId: string;
  url: string;
}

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
  private prefetched: PrefetchedStream | null = null;
  private prefetchingFor: string | null = null;
  private wrapHandledAt = 0;
  private manualSeekUntil = 0;
  private loading = false;
  private mediaPrimed = false;
  private pausedBySystem = false;
  private explicitPause = false;
  private keepAlive: HTMLAudioElement | null = null;
  private retryArmed = false;
  private backgroundSkips = 0;
  private pendingAdvance = false;
  private nativeUrl: string | null = null;
  private nativeProxied = false;
  private nativeDirect = false;
  private nativeToken = 0;
  private storedRetries = 0;
  private radioFailures = 0;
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
        // WebKit bug 261554 needs a second silent media element in the DOM for
        // source switches while the page is suspended. It must NOT play: a
        // second playing element competes for the iOS audio session and can
        // pause the real track when the screen locks.
        this.enablePlaybackAudioSession();
        const keepAlive = new Audio(this.silenceUrl);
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
    // The silent primer that unlocks audio on iOS is not the track: its events
    // must never mark the player as playing or move the timeline. Before this
    // guard the first tap on a phone showed the pause button and a stuck 0:00
    // while the stream was still being resolved.
    a.addEventListener("playing", () => {
      if (this.isPrimer()) return;
      this.onPlaying();
    });
    a.addEventListener("pause", () => {
      if (this.isPrimer() || !this.isNative()) return;
      // The system pauses the element when the screen locks or the browser
      // reclaims its audio session. Remember it so unlocking resumes instead of
      // leaving the player dead until the user taps play again.
      if (document.hidden && !this.explicitPause) this.pausedBySystem = true;
      this.onPaused();
    });
    a.addEventListener("waiting", () => {
      if (this.isPrimer() || a.paused) return;
      setPlayerState({ buffering: true });
    });
    a.addEventListener("timeupdate", () => {
      if (this.isPrimer() || !this.isNative() || this.loading || a.seeking) return;
      const time = a.currentTime;
      const duration = this.knownDuration(a.duration);
      // Mobile playback loops the element so iOS keeps its audio session open.
      // A jump from the end to the start is therefore the real "track ended".
      if (
        this.mobilePlayback &&
        a.loop &&
        Date.now() >= this.manualSeekUntil &&
        isLoopWrap(this.lastNativeTime, time, duration)
      ) {
        this.handleLoopWrap();
        return;
      }
      this.lastNativeTime = time;
      setPlayerState({ positionMs: time * 1000 });
      this.tracker.tick(true);
      this.syncMediaSessionPosition();
    });
    a.addEventListener("durationchange", () => {
      if (this.isPrimer()) return;
      if (this.isNative() && Number.isFinite(a.duration)) {
        setPlayerState({ durationMs: a.duration * 1000 });
        this.syncMediaSessionPosition();
      }
    });
    a.addEventListener("loadedmetadata", () => {
      if (this.isPrimer()) return;
      this.syncMediaSessionPosition();
    });
    a.addEventListener("seeking", () => {
      if (this.isPrimer() || !this.isNative() || this.loading) return;
      const manual = Date.now() < this.manualSeekUntil;
      if (
        !manual &&
        this.mobilePlayback &&
        a.loop &&
        isLoopWrap(this.lastNativeTime, a.currentTime, this.knownDuration(a.duration))
      ) {
        this.handleLoopWrap();
        return;
      }
      this.lastNativeTime = a.currentTime;
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.enablePlaybackAudioSession();
        if (this.ctx?.state === "suspended") void this.ctx.resume();
        if (getPlayerState().isPlaying) this.startKeepAlive();
        // Re-claim the session as the screen goes off. iOS decides whether the
        // page keeps running from the handlers and the state it sees at that
        // moment, and a session without them is the one it suspends.
        this.setupMediaSession();
        this.syncMediaSessionState(getPlayerState().isPlaying ? "playing" : "paused");
        return;
      }
      if (this.ctx?.state === "suspended") void this.ctx.resume();
      this.syncMediaSessionPosition();
      if (this.pausedBySystem) {
        this.pausedBySystem = false;
        if (this.isNative() && currentTrack()) this.resume();
      }
      // A locked phone kept looping the current track because swapping in the
      // next stream could not be trusted while the page was suspended. The
      // queue moves on now that the page is awake again.
      if (this.pendingAdvance) {
        this.pendingAdvance = false;
        if (getPlayerState().isPlaying) this.next(true);
      }
    });
    a.addEventListener("ended", () => {
      if (this.isPrimer()) return;
      if (this.isNative()) this.onEnded();
    });
    a.addEventListener("error", () => {
      if (this.isPrimer() || !this.isNative() || !a.getAttribute("src")) return;
      if (this.nativeToken !== this.token) return;
      const track = currentTrack();
      if (!track) return;
      // Licensed catalog files (Audius, Jamendo) can fail straight from their
      // host on iOS: Audius redirects across three domains and Safari's media
      // element gives up. Retry once through the same-origin relay; community
      // uploads are not on that allowlist and keep the plain error.
      if (track.audioUrl) {
        if (this.nativeUrl && !this.nativeProxied && isAllowedAudioUrl(this.nativeUrl)) {
          const retryToken = this.token;
          const retryUrl = this.nativeUrl;
          setPlayerState({ buffering: true, isPlaying: false, error: null });
          void this.startNative(retryUrl, "stream", retryToken, true, 0, true, true);
          return;
        }
        this.failOrSkip();
        return;
      }
      // A stored song that is still downloading can answer 503 while the
      // remaining parts arrive. On phones a radio sends many of these fresh
      // songs, and the media element does not retry by itself. Retry the same
      // stored URL with a short backoff instead of jumping to the iframe or an
      // error after one failed range request.
      if (this.nativeUrl && this.isStoredUrl(this.nativeUrl) && !document.hidden) {
        if (this.storedRetries < 3) {
          this.storedRetries += 1;
          const delay = 1_000 * 2 ** (this.storedRetries - 1);
          const retryToken = this.token;
          const retryUrl = this.nativeUrl;
          setPlayerState({ buffering: true, isPlaying: false, error: null });
          window.setTimeout(() => {
            if (retryToken !== this.token || !this.isNative()) return;
            void this.startNative(retryUrl, "stream", retryToken);
          }, delay);
          return;
        }
      }
      // Mobile audio is loaded straight from the signed stream so it is not tied
      // to the page or the worker while iOS is suspended. If that direct URL is
      // rejected, retry the same object through the same-origin relay. Community
      // uploads are not YouTube streams, so the relay cannot serve them and the
      // retry would only fail a second time.
      if (this.nativeUrl && !this.nativeProxied && !this.nativeDirect) {
        void this.startNative(this.nativeUrl, "stream", this.token, true);
        return;
      }
      // The hidden YouTube embed pauses itself as soon as the page is hidden, so
      // on a phone it cannot cover a locked screen. Mobile stays on the media
      // element and either retries or skips. The cap keeps a queue of dead
      // streams from skipping forever.
      if (this.mobilePlayback) {
        if (!document.hidden && this.fallbackVideoId) {
          void this.playIframe(this.fallbackVideoId, this.token);
          return;
        }
        if (this.isRadioContext()) {
          this.failOrSkip();
          return;
        }
        setPlayerState({
          buffering: false,
          isPlaying: false,
          error: "Esta canción no se puede reproducir.",
        });
        if (document.hidden && this.backgroundSkips < 2) {
          this.backgroundSkips += 1;
          this.next(true, true);
        }
        return;
      }
      // A signed URL can expire or be missing for a track: try the hidden
      // YouTube embed before resolving the track again.
      if (this.src() === "stream" && this.fallbackVideoId) {
        void this.playIframe(this.fallbackVideoId, this.token);
      } else {
        void this.playFallback(track, this.token);
      }
    });
    // YouTube's player keeps its state after a track moves to the native stream;
    // a late ended/paused event from the old video must not advance the queue or
    // pause the song that is playing from Marea.
    this.yt = new YoutubeBackend({
      onPlaying: () => {
        if (this.src() === "youtube") this.onPlaying();
      },
      onPaused: () => {
        if (this.src() === "youtube") this.onPaused();
      },
      onEnded: () => {
        if (this.src() === "youtube") this.onEnded();
      },
      onBuffering: () => {
        if (this.src() === "youtube") setPlayerState({ buffering: true });
      },
      onError: () => {
        if (this.src() !== "youtube") return;
        // A radio moves on by itself; a single song stays stopped with the
        // error so the listener decides what to do next.
        this.failOrSkip();
      },
    });
    this.applyVolume();
    this.setupMediaSession();
    initAndroidAuto((state) => this.adoptAndroidAutoState(state));
  }

  private src() {
    return getPlayerState().source;
  }

  private isNative() {
    const source = this.src();
    return source === "stream";
  }

  // Radio stations use the "radio:<station>" context; single songs use other
  // or no context.
  private isRadioContext(): boolean {
    return Boolean(getPlayerState().context?.startsWith("radio:"));
  }

  // A failed song in a radio skips to the next one instead of leaving the
  // station stopped on the error. The cap stops a broken tanda from skipping
  // forever. Single songs keep the error on screen.
  private failOrSkip(message = "Esta canción no se puede reproducir.") {
    const s = getPlayerState();
    if (!currentTrack(s)) return;
    if (!this.isRadioContext()) {
      setPlayerState({ buffering: false, isPlaying: false, error: message });
      return;
    }
    this.radioFailures += 1;
    if (this.radioFailures > Math.min(Math.max(s.queue.length, 1), 8)) {
      this.radioFailures = 0;
      this.stopAtQueueEnd();
      setPlayerState({ error: message });
      return;
    }
    setPlayerState({ buffering: true, isPlaying: false, error: null });
    this.next(true, true);
  }

  // Stored audio served by Marea itself; these URLs can recover when a fresh
  // download is still finishing.
  private isStoredUrl(url: string): boolean {
    try {
      const parsed = new URL(url, window.location.origin);
      return parsed.pathname === "/api/audio" && parsed.searchParams.has("id");
    } catch {
      return false;
    }
  }

  // True while the element only holds the silent loop that primes iOS audio.
  private isPrimer() {
    return this.audio.getAttribute("src") === this.silenceUrl;
  }

  // Streamed formats sometimes report an infinite duration. The metadata known
  // for the track still tells a loop wrap apart from an ordinary seek.
  private knownDuration(seconds: number): number {
    if (Number.isFinite(seconds) && seconds > 0) return seconds;
    const ms = getPlayerState().durationMs;
    return Number.isFinite(ms) && ms > 0 ? ms / 1000 : 0;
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
  // the lock screen; the equalizer opts into the processed path from the panel.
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
      false,
      this.audio.currentTime,
      !this.audio.paused,
      this.nativeDirect,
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
    if (!keepAlive || keepAlive.readyState >= 1) return;
    // Only load it: a second playing element can take the audio session away
    // from the real track on iOS.
    keepAlive.load();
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
    this.radioFailures = 0;
    this.unlock();
    releaseAndroidAuto();
    this.prefetched = null;
    const { shuffle } = getPlayerState();
    const start = Math.min(Math.max(0, startIndex), list.length - 1);
    const queue = shuffle ? shuffleAround(list, start) : list;
    setPlayerState({ queue, original: list, index: shuffle ? 0 : start, context });
    void this.load();
  }

  jumpTo(index: number) {
    const { queue } = getPlayerState();
    if (!queue[index]) return;
    this.radioFailures = 0;
    this.unlock();
    releaseAndroidAuto();
    this.prefetched = null;
    setPlayerState({ index });
    void this.load();
  }

  private async load() {
    const token = ++this.token;
    this.storedRetries = 0;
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
    // Metadata and the lock screen move on when the new stream is actually
    // ready (see startNative / playIframe). Announcing the next title while the
    // old track is still audible made a locked phone show one song and play
    // another during the lookup.
    await this.playFallback(track, token);
  }

  // Catalog audio through the native media element (relayed for the equalizer).
  private async startNative(
    url: string,
    source: "stream",
    token: number,
    forceProxy = false,
    startAt = 0,
    autoplay = true,
    direct = false,
  ) {
    if (token !== this.token) return;
    setPlayerState({ source });
    this.lastNativeTime = 0;
    this.loading = false;
    this.nativeUrl = url;
    this.nativeToken = token;
    this.nativeDirect = direct;
    const playing = currentTrack();
    if (playing) this.updateMetadata(playing);
    // On phones the element plays the signed googlevideo URL straight: the relay
    // is only needed for the Web Audio equalizer (it needs CORS). Keeping the
    // relayed URL there tied every byte to a Worker response, which is the part
    // that does not survive the screen locking — the native media session dies
    // with the request. forceProxy is the retry when YouTube rejects the direct
    // URL. Desktop keeps the relay so the equalizer can process the stream.
    // Community uploads already live on a CORS-friendly public bucket, so there
    // is nothing to relay for them anywhere: the relay only understands YouTube.
    this.nativeProxied = direct
      ? forceProxy || (this.mobilePlayback && getPlayerState().eqMobile)
      : forceProxy || !this.mobilePlayback || getPlayerState().eqMobile;
    this.enablePlaybackAudioSession();
    this.applyCrossOrigin();
    this.audio.loop = this.mobilePlayback;
    // Pause inside the same event that detected the track change. iOS will not
    // start a new source after an await while the screen is locked. While the
    // page is hidden the pause is left to the source swap itself: an explicit
    // pause hands the iOS audio session back and the play() below can be
    // refused, which is what left locked phones silent.
    if (!(this.mobilePlayback && document.hidden)) this.audio.pause();
    this.audio.src = this.nativeProxied ? audioProxyUrl(url) : url;
    if (startAt > 0) {
      this.manualSeekUntil = Date.now() + 1_500;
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
    // Start resolving the next URL while this stream is still loading. The
    // play event will reuse the in-flight lookup instead of starting one late.
    this.prefetchNext();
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
    const id = track.id.replace(/^yt:/, "");
    if (isYoutubeId(id)) return id;
    // Uploads and licensed tracks carry their own file and never exist in the
    // YouTube catalog.
    if (!track.audioUrl && !track.id.startsWith("upload:")) {
      const found = await catalog
        .search(`${track.title} ${track.artists}`, "track")
        .catch(() => null);
      const item = found?.items.find(
        (i) => i.type === "track" && isYoutubeId(i.id.replace(/^yt:/, "")),
      );
      return item?.id.replace(/^yt:/, "") ?? null;
    }
    return null;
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
    // Licensed catalog tracks (Audius, Jamendo) and community uploads bring
    // their own audio URL and play through the native media element, which is
    // what keeps working with the screen locked.
    if (track.audioUrl) {
      this.fallbackVideoId = null;
      await this.startNative(track.audioUrl, "stream", token, false, 0, true, true);
      return;
    }
    const prefetched = this.prefetched?.trackId === track.id ? this.prefetched : null;
    if (prefetched) {
      if (token !== this.token) return;
      this.prefetched = null;
      this.fallbackVideoId = prefetched.videoId;
      await this.startNative(prefetched.url, "stream", token);
      return;
    }
    const videoId = await this.resolveVideoId(track);
    if (token !== this.token) return;
    if (!videoId) {
      // Unlike the async stream lookup, an unresolvable track has no later
      // source swap, so stop any previous audio instead of leaving it playing.
      this.audio.pause();
      this.loading = false;
      this.failOrSkip();
      return;
    }
    this.fallbackVideoId = videoId;
    // Do not pause or remove the current source while the stream is being
    // resolved: if the page is hidden, that ends the iOS audio session before
    // the new URL exists. startNative swaps the source when it is ready.
    try {
      const stream = await catalog.stream(videoId, this.preferredCodec());
      if (token !== this.token) return;
      if (stream?.url) {
        await this.startNative(stream.url, "stream", token);
        return;
      }
    } catch {
      // YouTube may refuse direct audio; the hidden embed is still available.
    }
    if (token !== this.token) return;
    // Not every track resolves: the catalog resolver is bot-checked from a
    // Worker's address for a lot of licensed music. The hidden YouTube embed
    // is the fallback that keeps those songs playing.
    if (this.mobilePlayback && document.hidden) {
      this.loading = false;
      if (this.isRadioContext()) {
        this.failOrSkip();
        return;
      }
      setPlayerState({
        buffering: false,
        isPlaying: false,
        error: "Esta canción no se puede reproducir.",
      });
      if (this.backgroundSkips < 2) {
        this.backgroundSkips += 1;
        this.next(true, true);
      }
      return;
    }
    await this.playIframe(videoId, token);
  }

  // Start a stream URL that was resolved while the current track was playing.
  // This runs inside the loop event, so iOS swaps sources synchronously instead
  // of waiting for a network request after the screen is locked.
  private playPrefetched(index: number, prefetched: PrefetchedStream): boolean {
    const s = getPlayerState();
    const track = s.queue[index];
    if (!track || track.id !== prefetched.trackId) return false;
    const token = ++this.token;
    this.prefetched = null;
    this.loading = false;
    this.yt.pause();
    if (this.ytTimer) clearInterval(this.ytTimer);
    this.ytTimer = null;
    this.tracker.start(track, s.context);
    this.updateMetadata(track);
    setPlayerState({
      index,
      positionMs: 0,
      durationMs: track.durationMs,
      buffering: true,
      error: null,
      isPlaying: false,
    });
    this.fallbackVideoId = prefetched.videoId;
    void this.startNative(prefetched.url, "stream", token);
    return true;
  }

  // Resolve the next track while the current one is still audible. The URL is
  // ready before the loop wrap, which is essential when iOS suspends the page.
  private prefetchNext() {
    this.ensureQueueAhead();
    if (this.src() !== "stream") return;
    const s = getPlayerState();
    // Repeat-one loops the same element, but a manual "next" from the lock
    // screen still advances, so keep that track warm too.
    const next = nextIndex(s.queue.length, s.index, s.repeat === "one" ? "all" : s.repeat);
    if (next === null) return;
    const track = s.queue[next];
    const current = currentTrack(s);
    // Uploads are not in the YouTube catalog, so there is no stream to warm up.
    if (!track || track.audioUrl || !current || track.id === current.id) return;
    if (this.prefetched?.trackId === track.id || this.prefetchingFor === track.id) return;
    this.prefetchingFor = track.id;
    const currentId = current.id;
    void this.fetchStream(track)
      .then((stream) => {
        if (!stream) return;
        // Ignore a result if the current track or the next slot moved on.
        const now = getPlayerState();
        const nextNow = nextIndex(
          now.queue.length,
          now.index,
          now.repeat === "one" ? "all" : now.repeat,
        );
        if (!currentTrack(now) || currentTrack(now)?.id !== currentId) return;
        if (nextNow === null || now.queue[nextNow]?.id !== stream.trackId) return;
        this.prefetched = stream;
        this.advanceWhenPrefetched();
      })
      .finally(() => {
        if (this.prefetchingFor === track.id) this.prefetchingFor = null;
      });
    this.ensureQueueAhead();
  }

  // Keep the queue from running out: when fewer than three tracks remain
  // ahead, grow it from the current seed so playback feels endless.
  private ensureQueueAhead() {
    const s = getPlayerState();
    const remaining = s.queue.length - s.index - 1;
    if (remaining > 2 || this.radioLoading) return;
    const seed = currentTrack(s);
    if (!seed || seed.id.startsWith("upload:")) return;
    void this.appendRadio(false);
  }

  private async fetchStream(track: Track): Promise<PrefetchedStream | null> {
    const videoId = await this.resolveVideoId(track);
    if (!videoId) return null;
    try {
      const stream = await catalog.stream(videoId, this.preferredCodec());
      return stream?.url ? { trackId: track.id, videoId, url: stream.url } : null;
    } catch {
      return null;
    }
  }

  // A locked phone waits for the next loop event to swap in the next stream,
  // because iOS only accepts the source change inside that media event. When
  // the prefetched URL lands after the wrap, jump to the end of the looping
  // track so that event arrives now instead of after a whole extra play.
  private advanceWhenPrefetched() {
    if (!this.pendingAdvance || !this.prefetched) return;
    const s = getPlayerState();
    const next = nextIndex(s.queue.length, s.index, s.repeat === "one" ? "all" : s.repeat);
    if (next === null || s.queue[next]?.id !== this.prefetched.trackId) return;
    if (this.src() !== "stream" || !this.audio.loop || this.audio.paused) return;
    if (!document.hidden) {
      this.pendingAdvance = false;
      this.next(true);
      return;
    }
    const duration = this.knownDuration(this.audio.duration);
    if (duration <= 2 || this.audio.currentTime >= duration - 1.5) return;
    try {
      this.audio.currentTime = Math.max(0, duration - 0.3);
    } catch {
      // Seeking is best-effort while the new stream is loading.
    }
  }

  private handleLoopWrap() {
    const now = Date.now();
    if (now - this.wrapHandledAt < 1_000) return;
    this.wrapHandledAt = now;
    this.lastNativeTime = 0;
    this.onEnded();
  }

  private async playIframe(videoId: string, token: number) {
    this.loading = false;
    this.audio.pause();
    this.audio.removeAttribute("src");
    setPlayerState({ source: "youtube" });
    const track = currentTrack();
    if (track) this.updateMetadata(track);
    const { volume, muted } = getPlayerState();
    try {
      await this.yt.load(videoId, volume, muted);
    } catch {
      if (token === this.token) this.failOrSkip("No se pudo cargar la canción.");
      return;
    }
    if (token !== this.token) return;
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
    this.backgroundSkips = 0;
    this.storedRetries = 0;
    this.radioFailures = 0;
    this.explicitPause = false;
    this.pausedBySystem = false;
    this.enablePlaybackAudioSession();
    if (this.ctx?.state === "suspended") void this.ctx.resume();
    setPlayerState({ isPlaying: true, buffering: false, error: null });
    this.tracker.playing();
    // Re-register after playback starts: iOS sometimes ignores handlers
    // registered before the Now Playing session exists.
    this.setupMediaSession();
    this.prefetchNext();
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
      // The mobile element is already looping. Pausing or seek(0) here
      // closes the background session on iOS.
      if (this.mobilePlayback && this.src() === "stream" && this.audio.loop) return;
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
    if (androidAutoControl("pause")) {
      setPlayerState({ isPlaying: false });
      return;
    }
    this.explicitPause = true;
    this.stopKeepAlive();
    if (this.src() === "youtube") this.yt.pause();
    else this.audio.pause();
  }

  resume() {
    if (androidAutoControl("play")) {
      setPlayerState({ isPlaying: true });
      return;
    }
    this.unlock();
    const s = getPlayerState();
    if (s.source === "youtube") this.yt.play();
    else if (s.source === "stream") void this.audio.play().catch(() => undefined);
    // A tap on play while the stream is still being resolved must wait for the
    // pending lookup. Starting it again threw away the work in flight and, on
    // the first play of a phone, kept the song loading forever.
    else if (this.loading) return;
    else if (currentTrack(s)) void this.load();
  }

  next(auto = false, force = false) {
    if (!auto && androidAutoControl("next")) return;
    const s = getPlayerState();
    if (!auto) {
      this.radioFailures = 0;
      this.unlock();
    }
    const n = nextIndex(
      s.queue.length,
      s.index,
      s.repeat === "one" && !auto ? "all" : s.repeat === "one" ? "off" : s.repeat,
    );
    // With one track on repeat-all, the looping element already continues; do
    // not pause it to reload the same stream while the screen is locked.
    if (
      auto &&
      n === s.index &&
      this.mobilePlayback &&
      this.src() === "stream" &&
      this.audio.loop
    ) {
      return;
    }
    if (n !== null) {
      const nextTrack = s.queue[n];
      const prefetched = this.prefetched;
      if (nextTrack && prefetched?.trackId === nextTrack.id) {
        if (this.playPrefetched(n, prefetched)) return;
      }
      // A locked screen suspends the page far more aggressively than it suspends
      // media playback, so resolving the next stream may never happen there.
      // Rather than pause into silence, keep the looping track audible and let
      // the queue advance on the next loop (if the prefetch lands) or on unlock.
      if (
        auto &&
        !force &&
        this.mobilePlayback &&
        document.hidden &&
        this.src() === "stream" &&
        this.audio.loop
      ) {
        this.pendingAdvance = true;
        this.prefetchNext();
        return;
      }
      this.pendingAdvance = false;
      this.prefetched = null;
      setPlayerState({ index: n });
      void this.load();
      return;
    }
    if (s.autoplay && currentTrack(s)) {
      void this.appendRadio(true);
      return;
    }
    this.stopAtQueueEnd();
  }

  private stopAtQueueEnd() {
    this.prefetched = null;
    this.tracker.flush();
    this.stopBackends();
    this.stopKeepAlive();
    setPlayerState({ isPlaying: false, buffering: false, positionMs: 0 });
  }

  previous() {
    if (androidAutoControl("previous")) return;
    this.radioFailures = 0;
    this.unlock();
    const s = getPlayerState();
    if (s.positionMs > 3000) {
      this.seek(0);
      return;
    }
    this.prefetched = null;
    setPlayerState({ index: previousIndex(s.queue.length, s.index, s.repeat) });
    void this.load();
  }

  seek(ms: number) {
    if (androidAutoControl("seek", ms)) {
      setPlayerState({ positionMs: ms });
      return;
    }
    this.manualSeekUntil = Date.now() + 1_500;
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
    this.prefetchNext();
  }

  cycleRepeat() {
    const r = getPlayerState().repeat;
    setPlayerState({ repeat: r === "off" ? "all" : r === "all" ? "one" : "off" });
    this.prefetchNext();
  }

  addToQueue(track: Track) {
    const s = getPlayerState();
    if (!currentTrack(s)) return this.playTracks([track]);
    setPlayerState({ queue: [...s.queue, track], original: [...s.original, track] });
    this.prefetchNext();
  }

  playNext(track: Track) {
    const s = getPlayerState();
    if (!currentTrack(s)) return this.playTracks([track]);
    const queue = s.queue.slice();
    queue.splice(s.index + 1, 0, track);
    setPlayerState({ queue, original: [...s.original, track] });
    this.prefetchNext();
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
    this.prefetchNext();
  }

  async startRadio(track: Track) {
    this.playTracks([track], 0, `radio:${track.id}`);
    await this.appendRadio(false);
  }

  private async appendRadio(playAfter: boolean) {
    const s = getPlayerState();
    const seed = currentTrack(s);
    // Uploads are not catalog tracks: there is no radio seed for them. With
    // nothing left to queue the looping mobile element has to stop: leaving it
    // on repeated the last song forever while the UI said it was paused.
    if (!seed || seed.id.startsWith("upload:")) {
      if (playAfter) this.stopAtQueueEnd();
      return;
    }
    if (this.radioLoading) return;
    this.radioLoading = true;
    try {
      const res = await catalog.radio(seed.id, 25);
      const seen = new Set(getPlayerState().queue.map((t) => t.id));
      const rawExtra = res.items.map(toClientTrack).filter((t) => t.id && !seen.has(t.id));
      const artistCounts = new Map<string, number>();
      const extra = rawExtra.filter((track) => {
        const artist = (track.artistList?.[0]?.name ?? track.artists.split(",")[0] ?? "")
          .trim()
          .toLowerCase();
        const count = artistCounts.get(artist) ?? 0;
        if (count >= 2) return false;
        artistCounts.set(artist, count + 1);
        return true;
      });
      if (!extra.length) {
        if (playAfter) this.stopAtQueueEnd();
        return;
      }
      const now = getPlayerState();
      setPlayerState({ queue: [...now.queue, ...extra], original: [...now.original, ...extra] });
      if (playAfter) {
        setPlayerState({ index: now.queue.length });
        void this.load();
      }
      this.prefetchNext();
    } catch {
      if (playAfter) this.stopAtQueueEnd();
    } finally {
      this.radioLoading = false;
    }
  }

  stopAll() {
    releaseAndroidAuto();
    this.radioFailures = 0;
    this.tracker.flush();
    this.stopBackends();
    this.stopKeepAlive();
    this.audio.removeAttribute("src");
    this.prefetched = null;
    this.prefetchingFor = null;
    this.nativeUrl = null;
    this.nativeDirect = false;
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

  // ---- Android Auto (native Media3 player in the wrapper) -----------------
  // The car player owns the audio while it is in charge: silence this element
  // without treating it as a user pause, then mirror what the car is playing.
  private adoptAndroidAutoState(state: AndroidAutoState) {
    const s = getPlayerState();
    this.explicitPause = true;
    this.stopKeepAlive();
    this.audio.pause();
    this.yt.pause();
    if (this.ytTimer) {
      clearInterval(this.ytTimer);
      this.ytTimer = null;
    }
    const index = state.index >= 0 && state.index < s.queue.length ? state.index : s.index;
    const track = s.queue[index] ?? null;
    setPlayerState({
      ...(index !== s.index ? { index } : {}),
      isPlaying: state.playing,
      buffering: state.playing && state.buffering,
      positionMs: state.positionMs,
      ...(state.durationMs > 0
        ? { durationMs: state.durationMs }
        : track
          ? { durationMs: track.durationMs }
          : {}),
      error: null,
    });
    if (track) this.updateMetadata(track);
  }

  // ---- system media controls (lock screen, headphones, keyboard) ---------
  private setupMediaSession() {
    if (!("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(a, h);
      } catch {
        // Some platforms expose only a subset of the hardware actions.
      }
    };
    set("play", () => this.resume());
    set("pause", () => this.pause());
    set("stop", () => this.pause());
    set("previoustrack", () => this.previous());
    set("nexttrack", () => this.next());
    // iOS falls back to its ±10s buttons when these are present and then hides
    // previous/next on the Dynamic Island. The app still supports seekto.
    set("seekbackward", null);
    set("seekforward", null);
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
