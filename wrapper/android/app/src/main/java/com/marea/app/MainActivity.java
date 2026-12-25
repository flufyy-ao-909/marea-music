package com.marea.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.marea.app.auto.MareaAutoPlugin;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(MareaAutoPlugin.class);
    super.onCreate(savedInstanceState);
  }
}
