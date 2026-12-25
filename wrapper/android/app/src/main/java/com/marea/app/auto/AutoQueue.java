package com.marea.app.auto;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.text.TextUtils;
import androidx.annotation.Nullable;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Queue snapshot shared by the WebView plugin and the media service. The web
 * app pushes what the listener has queued; the native player reads it to build
 * the Android Auto browse tree and streams every song through Marea's own
 * /api/audio, so the car never talks to YouTube directly.
 */
final class AutoQueue {
  static final String BASE_URL = "https://marea.flufyy.workers.dev";
  private static final String PREFS = "marea_auto";
  private static final String KEY_TRACKS = "tracks";
  private static final String KEY_INDEX = "index";
  private static final String KEY_POSITION = "position";
  private static final String KEY_PLAYING = "playing";
  private static final Pattern VIDEO_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");

  static final class AutoTrack {
    final int jsIndex;
    final String id;
    final String title;
    final String artists;
    final String coverUrl;
    final String audioUrl;
    final long durationMs;

    AutoTrack(
        int jsIndex,
        String id,
        String title,
        String artists,
        String coverUrl,
        String audioUrl,
        long durationMs) {
      this.jsIndex = jsIndex;
      this.id = id;
      this.title = title;
      this.artists = artists;
      this.coverUrl = coverUrl;
      this.audioUrl = audioUrl;
      this.durationMs = durationMs;
    }

    // The index between separators is the position in the web queue, so the
    // service can tell the app which track the car is playing.
    String mediaId() {
      return "track:" + jsIndex + ":" + id;
    }

    @Nullable
    String streamUri() {
      if (!TextUtils.isEmpty(audioUrl)
          && (audioUrl.startsWith("https://") || audioUrl.startsWith("http://"))) {
        return audioUrl;
      }
      String videoId = id.startsWith("yt:") ? id.substring(3) : id;
      if (!VIDEO_ID.matcher(videoId).matches()) return null;
      // The service resolves this URL with /api/prepare before ExoPlayer opens
      // it; /api/audio then serves the stored AAC with byte ranges.
      return BASE_URL + "/api/audio?id=" + videoId + "&wait=1";
    }

    @Nullable
    MediaItem toMediaItem() {
      String uri = streamUri();
      if (uri == null) return null;
      MediaMetadata.Builder metadata =
          new MediaMetadata.Builder()
              .setTitle(title)
              .setArtist(artists)
              .setIsBrowsable(false)
              .setIsPlayable(true)
              .setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC);
      if (!TextUtils.isEmpty(coverUrl)) metadata.setArtworkUri(Uri.parse(coverUrl));
      return new MediaItem.Builder()
          .setMediaId(mediaId())
          .setUri(uri)
          .setMediaMetadata(metadata.build())
          .build();
    }
  }

  private AutoQueue() {}

  private static SharedPreferences prefs(Context context) {
    return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  static void save(Context context, String tracksJson, int index, boolean playing, long positionMs) {
    prefs(context)
        .edit()
        .putString(KEY_TRACKS, tracksJson)
        .putInt(KEY_INDEX, index)
        .putBoolean(KEY_PLAYING, playing)
        .putLong(KEY_POSITION, Math.max(0L, positionMs))
        .apply();
  }

  static void saveIndex(Context context, int index) {
    prefs(context).edit().putInt(KEY_INDEX, Math.max(0, index)).apply();
  }

  static void savePosition(Context context, long positionMs, boolean playing) {
    prefs(context)
        .edit()
        .putLong(KEY_POSITION, Math.max(0L, positionMs))
        .putBoolean(KEY_PLAYING, playing)
        .apply();
  }

  static int loadIndex(Context context) {
    return prefs(context).getInt(KEY_INDEX, 0);
  }

  static long loadPosition(Context context) {
    return prefs(context).getLong(KEY_POSITION, 0L);
  }

  static List<AutoTrack> load(Context context) {
    List<AutoTrack> tracks = new ArrayList<>();
    String raw = prefs(context).getString(KEY_TRACKS, "[]");
    if (raw == null || raw.isEmpty()) return tracks;
    try {
      JSONArray array = new JSONArray(raw);
      for (int i = 0; i < array.length(); i++) {
        JSONObject item = array.optJSONObject(i);
        if (item == null) continue;
        String id = item.optString("id", "");
        if (id.isEmpty()) continue;
        tracks.add(
            new AutoTrack(
                i,
                id,
                item.optString("title", "Sin título"),
                item.optString("artists", ""),
                item.optString("coverUrl", ""),
                item.optString("audioUrl", ""),
                item.optLong("durationMs", 0L)));
      }
    } catch (JSONException ignored) {
      // A broken snapshot only means an empty browse tree.
    }
    return tracks;
  }

  @Nullable
  static AutoTrack findByMediaId(Context context, String mediaId) {
    if (mediaId == null) return null;
    for (AutoTrack track : load(context)) {
      if (track.mediaId().equals(mediaId)) return track;
    }
    return null;
  }
}
