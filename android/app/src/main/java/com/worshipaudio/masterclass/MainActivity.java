package com.worshipaudio.masterclass;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/** Hosts the offline course pages packaged in the APK. */
public class MainActivity extends Activity {
    private static final int PICK_AUDIO = 1;
    private static final String HOME = "file:///android_asset/index.html";
    private static long lastRestart;
    private WebView web;
    private Speaker speaker;
    private FrameLayout root;
    private ValueCallback<Uri[]> pending;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#14171A"));
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        root.addView(web);
        setContentView(root);
        // Android 15 draws apps behind the system bars, so keep content clear of them and the keyboard.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, in) -> {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(Math.round(100 * getResources().getConfiguration().fontScale));
        speaker = new Speaker(getApplicationContext(), (kind, json) -> {
            if (!isDestroyed()) web.evaluateJavascript("window.ttsEvent&&ttsEvent('" + kind + "'," + json + ")", null);
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            // Only the packaged pages may load in the app.
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !r.getUrl().toString().startsWith(HOME);
            }

            // If Android stops the page renderer (for example, when memory is low), reopen the app instead of closing it.
            // Progress is already saved.
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                long now = SystemClock.elapsedRealtime();
                boolean repeated = lastRestart != 0 && now - lastRestart < 10_000;
                lastRestart = now;
                if (repeated) finish(); else recreate();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (pending != null) pending.onReceiveValue(null);
                pending = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*");
                try {
                    startActivityForResult(i, PICK_AUDIO);
                } catch (ActivityNotFoundException e) {
                    pending = null;
                    return false;
                }
                return true;
            }
        });
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req != PICK_AUDIO || pending == null) return;
        pending.onReceiveValue(res == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null);
        pending = null;
    }

    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override protected void onPause() {
        web.evaluateJavascript("window.stopAudio&&stopAudio()", null);
        web.onPause();
        super.onPause();
    }

    /** Reading continues when the screen is locked, but stops when the learner goes to another app. */
    @Override protected void onStop() {
        if (((PowerManager) getSystemService(POWER_SERVICE)).isInteractive()) speaker.pause();
        super.onStop();
    }

    @Override protected void onResume() { super.onResume(); web.onResume(); }

    @Override protected void onDestroy() { speaker.close(); root.removeView(web); web.destroy(); super.onDestroy(); }

    private class Bridge {
        /** Voice reader: passages is a JSON list of strings, first is the number of its first item. */
        @JavascriptInterface public void speak(String passages, int first, float rate, String voice) {
            runOnUiThread(() -> speaker.speak(passages, first, rate, voice));
        }

        @JavascriptInterface public void hush() { runOnUiThread(() -> speaker.stop()); }

        @JavascriptInterface public void voices() { runOnUiThread(() -> speaker.voices()); }

        /** Opens the share sheet with the learner's backup text. */
        @JavascriptInterface public void share(String text) {
            runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_SUBJECT, "Audio Masterclass backup").putExtra(Intent.EXTRA_TEXT, text), "Save backup")));
        }

        /** Matches the system bars to the page theme. */
        @JavascriptInterface public void bars(boolean dark) {
            runOnUiThread(() -> {
                int c = Color.parseColor(dark ? "#14171A" : "#EEF0F1");
                root.setBackgroundColor(c);
                getWindow().setStatusBarColor(c);
                getWindow().setNavigationBarColor(Build.VERSION.SDK_INT >= 27 ? c : Color.BLACK);
                if (Build.VERSION.SDK_INT >= 30) {
                    int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    getWindow().getInsetsController().setSystemBarsAppearance(dark ? 0 : m, m);
                } else {
                    int f = dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (!dark && Build.VERSION.SDK_INT >= 27) f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    getWindow().getDecorView().setSystemUiVisibility(f);
                }
            });
        }
    }
}
