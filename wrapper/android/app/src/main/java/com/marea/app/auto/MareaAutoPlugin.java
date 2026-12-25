package com.marea.app.auto;

import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * WebView bridge for Android Auto: the page mirrors its queue here and sends
 * transport controls while the native player is the one holding the audio
 * session. The service reports back what the car is playing.
 */
@CapacitorPlugin(name = "MareaAuto")
public class MareaAutoPlugin extends Plugin {
  private static MareaAutoPlugin instance;
  private final Handler main = new Handler(Looper.getMainLooper());

  @Override
  public void load() {
    instance = this;
  }

  @PluginMethod
  public void syncQueue(PluginCall call) {
    String tracks = call.getString("tracks");
    Integer index = call.getInt("index");
    Boolean playing = call.getBoolean("playing");
    Double position = call.getDouble("positionMs");
    AutoQueue.save(
        getContext(),
        tracks == null ? "[]" : tracks,
        index == null ? -1 : index.intValue(),
        playing != null && playing.booleanValue(),
        position == null ? 0L : position.longValue());
    call.resolve();
  }

  @PluginMethod
  public void control(PluginCall call) {
    String action = call.getString("action");
    Double position = call.getDouble("positionMs");
    MareaMediaService service = MareaMediaService.active();
    if (service != null && action != null) {
      service.control(action, position == null ? 0L : position.longValue());
    }
    call.resolve();
  }

  @PluginMethod
  public void getState(PluginCall call) {
    JSObject state = new JSObject();
    MareaMediaService service = MareaMediaService.active();
    if (service != null) {
      service.fillState(state);
    } else {
      state.put("active", false);
    }
    call.resolve(state);
  }

  static void emitState(
      boolean active,
      boolean playing,
      boolean buffering,
      boolean ended,
      int index,
      long positionMs,
      long durationMs,
      String trackId) {
    MareaAutoPlugin plugin = instance;
    if (plugin == null) return;
    JSObject data = new JSObject();
    data.put("active", active);
    data.put("playing", playing);
    data.put("buffering", buffering);
    data.put("ended", ended);
    data.put("index", index);
    data.put("positionMs", positionMs);
    data.put("durationMs", durationMs);
    data.put("trackId", trackId == null ? "" : trackId);
    plugin.emit(data);
  }

  static void emitReleased() {
    MareaAutoPlugin plugin = instance;
    if (plugin == null) return;
    JSObject data = new JSObject();
    data.put("released", true);
    plugin.emit(data);
  }

  private void emit(JSObject data) {
    main.post(
        () -> {
          try {
            notifyListeners("state", data);
          } catch (Exception ignored) {
            // The WebView may already be gone.
          }
        });
  }
}
