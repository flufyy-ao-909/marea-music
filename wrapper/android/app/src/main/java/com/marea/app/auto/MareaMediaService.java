package com.marea.app.auto;

import android.app.PendingIntent;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.annotation.Nullable;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.datasource.DataSpec;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.datasource.ResolvingDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.session.LibraryResult;
import androidx.media3.session.MediaLibraryService;
import androidx.media3.session.MediaSession;
import com.getcapacitor.JSObject;
import com.google.common.collect.ImmutableList;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.json.JSONObject;

/**
 * Android Auto media app: a Media3 library service that lets the car browse
 * and play the queue the app has synced. Audio still comes from Marea's own
 * /api/audio (the Worker resolves and stores it), so the phone keeps playing
 * with the screen off while Android Auto is in front.
 */
public class MareaMediaService extends MediaLibraryService {
  static final String ROOT_ID = "marea:root";
  static final String QUEUE_ID = "marea:queue";
  private static final Pattern VIDEO_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");
  private static final long STATE_TICK_MS = 1_000L;
  private static final long POSITION_SAVE_MS = 3_000L;

  private static MareaMediaService active;

  private ExoPlayer player;
  private MediaLibrarySession session;
  private final Handler handler = new Handler(Looper.getMainLooper());
  private final Map<String, String> prepared = new ConcurrentHashMap<>();
  private long lastPositionSave = 0L;

  @Nullable
  static MareaMediaService active() {
    return active;
  }

  private final Runnable tick =
      new Runnable() {
        @Override
        public void run() {
          if (player == null) return;
          emitState();
          if (SystemClock.elapsedRealtime() - lastPositionSave >= POSITION_SAVE_MS) {
            savePositionNow();
          }
          if (player.isPlaying() || player.getPlaybackState() == Player.STATE_BUFFERING) {
            handler.postDelayed(this, STATE_TICK_MS);
          }
        }
      };

  @Override
  public void onCreate() {
    super.onCreate();
    active = this;

    DefaultHttpDataSource.Factory http =
        new DefaultHttpDataSource.Factory()
            .setUserAgent("Marea Android Auto")
            .setConnectTimeoutMs(15_000)
            .setReadTimeoutMs(30_000)
            .setAllowCrossProtocolRedirects(true);
    ResolvingDataSource.Factory dataSource =
        new ResolvingDataSource.Factory(http, this::resolveDataSpec);
    AudioAttributes audioAttributes =
        new AudioAttributes.Builder()
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .setUsage(C.USAGE_MEDIA)
            .build();

    player =
        new ExoPlayer.Builder(this)
            .setMediaSourceFactory(
                new DefaultMediaSourceFactory(this).setDataSourceFactory(dataSource))
            .setAudioAttributes(audioAttributes, true)
            .setHandleAudioBecomingNoisy(true)
            .build();
    player.addListener(
        new Player.Listener() {
          @Override
          public void onMediaItemTransition(@Nullable MediaItem mediaItem, int reason) {
            saveCurrentIndex();
            emitState();
            scheduleTicks();
          }

          @Override
          public void onIsPlayingChanged(boolean isPlaying) {
            savePositionNow();
            emitState();
            scheduleTicks();
          }

          @Override
          public void onPlaybackStateChanged(int playbackState) {
            emitState();
            scheduleTicks();
          }

          @Override
          public void onPositionDiscontinuity(
              Player.PositionInfo oldPosition,
              Player.PositionInfo newPosition,
              int reason) {
            emitState();
          }
        });

    MediaLibrarySession.Builder builder = new MediaLibrarySession.Builder(this, player, new LibraryCallback());
    Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
    if (launch != null) {
      builder.setSessionActivity(
          PendingIntent.getActivity(
              this,
              0,
              launch,
              PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }
    session = builder.build();
  }

  @Nullable
  @Override
  public MediaLibrarySession onGetSession(MediaSession.ControllerInfo controllerInfo) {
    return session;
  }

  @Override
  public void onDestroy() {
    handler.removeCallbacksAndMessages(null);
    if (session != null) session.release();
    if (player != null) player.release();
    session = null;
    player = null;
    if (active == this) active = null;
    MareaAutoPlugin.emitReleased();
    super.onDestroy();
  }

  // ---- playback for the app's controls ------------------------------------

  void control(String action, long positionMs) {
    if (player == null) return;
    switch (action) {
      case "play":
        player.play();
        break;
      case "pause":
        player.pause();
        break;
      case "next":
        player.seekToNext();
        player.play();
        break;
      case "previous":
        player.seekToPrevious();
        player.play();
        break;
      case "seek":
        player.seekTo(Math.max(0L, positionMs));
        break;
      case "stop":
        player.stop();
        player.clearMediaItems();
        emitState();
        break;
      default:
        break;
    }
  }

  void fillState(JSObject out) {
    if (player == null) {
      out.put("active", false);
      return;
    }
    MediaItem item = player.getCurrentMediaItem();
    long duration = player.getDuration();
    out.put("active", player.getMediaItemCount() > 0);
    out.put("playing", player.isPlaying());
    out.put("buffering", player.getPlaybackState() == Player.STATE_BUFFERING);
    out.put("ended", player.getPlaybackState() == Player.STATE_ENDED);
    out.put("index", jsIndex(item));
    out.put("positionMs", Math.max(0L, player.getCurrentPosition()));
    out.put("durationMs", duration == C.TIME_UNSET || duration < 0 ? 0L : duration);
    out.put("trackId", trackIdOf(item));
  }

  // ---- audio: /api/audio?id=<videoId> is resolved through /api/prepare -----

  private DataSpec resolveDataSpec(DataSpec dataSpec) throws IOException {
    Uri uri = dataSpec.uri;
    if (!AutoQueue.BASE_URL.equals(uri.getScheme() + "://" + uri.getHost())) return dataSpec;
    if (!"/api/audio".equals(uri.getPath()) || uri.getQueryParameter("u") != null) {
      return dataSpec;
    }
    String id = uri.getQueryParameter("id");
    if (id == null || !VIDEO_ID.matcher(id).matches()) return dataSpec;
    String target = prepared.get(id);
    if (target == null) {
      target = prepareStream(id);
      prepared.put(id, target);
    }
    return dataSpec.withUri(Uri.parse(target));
  }

  // /api/prepare answers with NDJSON lines: a "ready" line carries the stream
  // URL, "failed" means the song cannot be resolved right now. For a stored
  // song it answers at once; for a new one it triggers the Worker download.
  private String prepareStream(String videoId) throws IOException {
    HttpURLConnection connection = null;
    try {
      String endpoint =
          AutoQueue.BASE_URL + "/api/prepare?id=" + URLEncoder.encode(videoId, "UTF-8");
      connection = (HttpURLConnection) new URL(endpoint).openConnection();
      connection.setConnectTimeout(15_000);
      connection.setReadTimeout(30_000);
      connection.setRequestProperty("Accept", "application/x-ndjson");
      int status = connection.getResponseCode();
      if (status != 200) throw new IOException("prepare status " + status);
      long deadline = SystemClock.elapsedRealtime() + 250_000L;
      try (BufferedReader reader =
          new BufferedReader(
              new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8))) {
        String line;
        while ((line = reader.readLine()) != null) {
          if (SystemClock.elapsedRealtime() > deadline) break;
          line = line.trim();
          if (line.isEmpty()) continue;
          try {
            JSONObject message = new JSONObject(line);
            String state = message.optString("status", "");
            if ("ready".equals(state)) {
              JSONObject stream = message.optJSONObject("stream");
              String url = stream == null ? "" : stream.optString("url", "");
              if (!url.isEmpty()) {
                return url.startsWith("/") ? AutoQueue.BASE_URL + url : url;
              }
            } else if ("failed".equals(state)) {
              break;
            }
          } catch (Exception ignored) {
            // A malformed line is not the answer; keep reading.
          }
        }
      }
      throw new IOException("No stream for " + videoId);
    } catch (IOException error) {
      throw error;
    } catch (Exception error) {
      throw new IOException("prepare failed", error);
    } finally {
      if (connection != null) connection.disconnect();
    }
  }

  // ---- state shared with the WebView --------------------------------------

  private void emitState() {
    if (player == null) return;
    MediaItem item = player.getCurrentMediaItem();
    long duration = player.getDuration();
    MareaAutoPlugin.emitState(
        player.getMediaItemCount() > 0,
        player.isPlaying(),
        player.getPlaybackState() == Player.STATE_BUFFERING,
        player.getPlaybackState() == Player.STATE_ENDED,
        jsIndex(item),
        Math.max(0L, player.getCurrentPosition()),
        duration == C.TIME_UNSET || duration < 0 ? 0L : duration,
        trackIdOf(item));
  }

  private void saveCurrentIndex() {
    if (player == null) return;
    int index = jsIndex(player.getCurrentMediaItem());
    if (index >= 0) AutoQueue.saveIndex(this, index);
  }

  private void savePositionNow() {
    if (player == null) return;
    AutoQueue.savePosition(this, Math.max(0L, player.getCurrentPosition()), player.isPlaying());
    lastPositionSave = SystemClock.elapsedRealtime();
  }

  private void scheduleTicks() {
    handler.removeCallbacks(tick);
    if (player != null
        && (player.isPlaying() || player.getPlaybackState() == Player.STATE_BUFFERING)) {
      handler.postDelayed(tick, STATE_TICK_MS);
    }
  }

  private static int jsIndex(@Nullable MediaItem item) {
    if (item == null) return -1;
    String[] parts = item.mediaId.split(":", 3);
    if (parts.length < 3 || !"track".equals(parts[0])) return -1;
    try {
      return Integer.parseInt(parts[1]);
    } catch (NumberFormatException error) {
      return -1;
    }
  }

  private static String trackIdOf(@Nullable MediaItem item) {
    if (item == null) return "";
    String[] parts = item.mediaId.split(":", 3);
    return parts.length < 3 ? "" : parts[2];
  }

  // ---- browse tree for Android Auto ---------------------------------------

  private List<MediaItem> queueItems() {
    List<MediaItem> items = new ArrayList<>();
    for (AutoQueue.AutoTrack track : AutoQueue.load(this)) {
      MediaItem item = track.toMediaItem();
      if (item != null) items.add(item);
    }
    return items;
  }

  private MediaItem queueFolder() {
    int count = queueItems().size();
    MediaMetadata metadata =
        new MediaMetadata.Builder()
            .setTitle("Cola actual")
            .setSubtitle(count == 1 ? "1 canción" : count + " canciones")
            .setIsBrowsable(true)
            .setIsPlayable(true)
            .setMediaType(MediaMetadata.MEDIA_TYPE_PLAYLIST)
            .build();
    return new MediaItem.Builder().setMediaId(QUEUE_ID).setMediaMetadata(metadata).build();
  }

  private MediaItem rootItem() {
    MediaMetadata metadata =
        new MediaMetadata.Builder()
            .setTitle("Marea")
            .setIsBrowsable(true)
            .setIsPlayable(false)
            .setMediaType(MediaMetadata.MEDIA_TYPE_FOLDER_MIXED)
            .build();
    return new MediaItem.Builder().setMediaId(ROOT_ID).setMediaMetadata(metadata).build();
  }

  @Nullable
  private MediaItem resolveItem(MediaItem item) {
    AutoQueue.AutoTrack track = AutoQueue.findByMediaId(this, item.mediaId);
    if (track != null) return track.toMediaItem();
    if (item.localConfiguration != null && item.localConfiguration.uri != null) return item;
    return null;
  }

  private MediaSession.MediaItemsWithStartPosition queueFromStart(long startPositionMs) {
    List<MediaItem> items = queueItems();
    if (items.isEmpty()) {
      return new MediaSession.MediaItemsWithStartPosition(
          Collections.emptyList(), 0, C.TIME_UNSET);
    }
    int saved = AutoQueue.loadIndex(this);
    int start = Math.max(0, Math.min(saved, items.size() - 1));
    return new MediaSession.MediaItemsWithStartPosition(items, start, startPositionMs);
  }

  private final class LibraryCallback implements MediaLibraryService.MediaLibrarySession.Callback {

    @Override
    public ListenableFuture<LibraryResult<MediaItem>> onGetLibraryRoot(
        MediaLibrarySession session,
        MediaSession.ControllerInfo browser,
        @Nullable LibraryParams params) {
      return Futures.immediateFuture(LibraryResult.ofItem(rootItem(), params));
    }

    @Override
    public ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> onGetChildren(
        MediaLibrarySession session,
        MediaSession.ControllerInfo browser,
        String parentId,
        int page,
        int pageSize,
        @Nullable LibraryParams params) {
      List<MediaItem> children = new ArrayList<>();
      if (ROOT_ID.equals(parentId)) {
        children.add(queueFolder());
      } else if (QUEUE_ID.equals(parentId)) {
        children.addAll(queueItems());
      }
      return Futures.immediateFuture(
          LibraryResult.ofItemList(ImmutableList.copyOf(children), params));
    }

    @Override
    public ListenableFuture<LibraryResult<Void>> onSubscribe(
        MediaLibrarySession session,
        MediaSession.ControllerInfo browser,
        String parentId,
        @Nullable LibraryParams params) {
      return Futures.immediateFuture(LibraryResult.ofVoid());
    }

    @Override
    public ListenableFuture<LibraryResult<Void>> onUnsubscribe(
        MediaLibrarySession session, MediaSession.ControllerInfo browser, String parentId) {
      return Futures.immediateFuture(LibraryResult.ofVoid());
    }

    @Override
    public ListenableFuture<LibraryResult<MediaItem>> onGetItem(
        MediaLibrarySession session, MediaSession.ControllerInfo browser, String mediaId) {
      if (ROOT_ID.equals(mediaId)) {
        return Futures.immediateFuture(LibraryResult.ofItem(rootItem(), null));
      }
      if (QUEUE_ID.equals(mediaId)) {
        return Futures.immediateFuture(LibraryResult.ofItem(queueFolder(), null));
      }
      AutoQueue.AutoTrack track = AutoQueue.findByMediaId(MareaMediaService.this, mediaId);
      MediaItem item = track == null ? null : track.toMediaItem();
      if (item == null) {
        return Futures.immediateFuture(LibraryResult.ofError(LibraryResult.RESULT_ERROR_BAD_VALUE));
      }
      return Futures.immediateFuture(LibraryResult.ofItem(item, null));
    }

    @Override
    public ListenableFuture<List<MediaItem>> onAddMediaItems(
        MediaSession mediaSession,
        MediaSession.ControllerInfo controller,
        List<MediaItem> mediaItems) {
      List<MediaItem> resolved = new ArrayList<>();
      for (MediaItem item : mediaItems) {
        if (QUEUE_ID.equals(item.mediaId)) {
          resolved.addAll(queueItems());
          continue;
        }
        MediaItem full = resolveItem(item);
        if (full != null) resolved.add(full);
      }
      return Futures.immediateFuture(resolved);
    }

    @Override
    public ListenableFuture<MediaSession.MediaItemsWithStartPosition> onSetMediaItems(
        MediaSession mediaSession,
        MediaSession.ControllerInfo controller,
        List<MediaItem> mediaItems,
        int startIndex,
        long startPositionMs) {
      // Playing the "Cola actual" folder starts where the app left off.
      if (mediaItems.size() == 1 && QUEUE_ID.equals(mediaItems.get(0).mediaId)) {
        return Futures.immediateFuture(queueFromStart(C.TIME_UNSET));
      }
      return MediaLibraryService.MediaLibrarySession.Callback.super.onSetMediaItems(
          mediaSession, controller, mediaItems, startIndex, startPositionMs);
    }

    @Override
    public ListenableFuture<MediaSession.MediaItemsWithStartPosition> onPlaybackResumption(
        MediaSession mediaSession, MediaSession.ControllerInfo controller) {
      return Futures.immediateFuture(queueFromStart(AutoQueue.loadPosition(MareaMediaService.this)));
    }
  }
}
