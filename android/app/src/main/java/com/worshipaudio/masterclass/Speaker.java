package com.worshipaudio.masterclass;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Reads lecture passages aloud with the phone's speech engine. All methods except the engine callbacks run on the main thread. */
class Speaker {
    interface Events { void on(String kind, String json); }

    private final Context context;
    private final Events events;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AudioManager audio;
    private final List<Runnable> waiting = new ArrayList<>();
    private final AudioManager.OnAudioFocusChangeListener focus = change -> {
        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) pause();
    };
    // Headphones unplugged: stop instead of continuing on the loudspeaker.
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { pause(); }
    };
    private TextToSpeech tts;
    private boolean ready, failed, speaking, listening;
    private int run, last;

    Speaker(Context context, Events events) {
        this.context = context;
        this.events = events;
        audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
    }

    private void whenReady(Runnable job) {
        if (ready) { job.run(); return; }
        waiting.add(job);
        if (tts != null && !failed) return;
        if (tts != null) tts.shutdown();
        failed = false;
        tts = new TextToSpeech(context, status -> main.post(() -> started(status)));
    }

    private void started(int status) {
        if (tts == null) return;
        if (status != TextToSpeech.SUCCESS) {
            failed = true;
            waiting.clear();
            stop();
            events.on("error", "null");
            return;
        }
        ready = true;
        tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { report(id, "start"); }
            @Override public void onDone(String id) { report(id, "done"); }
            @Override public void onError(String id) { report(id, "error"); }
            @Override public void onError(String id, int code) { report(id, "error"); }
        });
        List<Runnable> jobs = new ArrayList<>(waiting);
        waiting.clear();
        for (Runnable j : jobs) j.run();
    }

    /** Utterance ids are "run:index", so that late reports from a cancelled reading are ignored. */
    private void report(String id, String kind) {
        main.post(() -> {
            String[] p = id.split(":");
            int n = Integer.parseInt(p[1]);
            if (Integer.parseInt(p[0]) != run || !speaking) return;
            if (kind.equals("done")) {
                if (n < last) return;
                stop();
            } else if (kind.equals("error")) {
                stop();
            }
            events.on(kind, String.valueOf(n));
        });
    }

    /** Queues every passage at once, so that reading carries on when the screen is locked. */
    void speak(String passages, int first, float rate, String voice) {
        int mine = ++run;
        whenReady(() -> {
            if (mine != run) return;
            tts.stop();
            if (!choose(voice)) { stop(); events.on("error", "null"); return; }
            tts.setSpeechRate(rate);
            try {
                JSONArray a = new JSONArray(passages);
                if (a.length() == 0) return;
                if (audio.requestAudioFocus(focus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
                    events.on("paused", "null");
                    return;
                }
                if (!listening) {
                    context.registerReceiver(noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
                    listening = true;
                }
                speaking = true;
                last = first + a.length() - 1;
                for (int k = 0; k < a.length(); k++) {
                    if (tts.speak(a.getString(k), TextToSpeech.QUEUE_ADD, null, mine + ":" + (first + k)) != TextToSpeech.SUCCESS) {
                        stop();
                        events.on("error", "null");
                        return;
                    }
                }
            } catch (JSONException e) {
                stop();
                events.on("error", "null");
            }
        });
    }

    private boolean choose(String name) {
        if (!name.isEmpty()) for (Voice v : usable()) if (v.getName().equals(name)) return tts.setVoice(v) == TextToSpeech.SUCCESS;
        for (Locale l : new Locale[]{Locale.UK, Locale.US, Locale.ENGLISH}) if (tts.setLanguage(l) >= TextToSpeech.LANG_AVAILABLE) return true;
        return false;
    }

    /** English voices already on the phone that work without internet. */
    private List<Voice> usable() {
        List<Voice> out = new ArrayList<>();
        Set<Voice> all = null;
        try { all = tts.getVoices(); } catch (RuntimeException ignored) { /* some engines fail here; the default voice still works */ }
        if (all != null) for (Voice v : all) {
            if (v.getLocale().getLanguage().equals("en") && !v.isNetworkConnectionRequired()
                    && !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) out.add(v);
        }
        out.sort((a, b) -> (a.getLocale().getDisplayCountry() + a.getName()).compareTo(b.getLocale().getDisplayCountry() + b.getName()));
        return out;
    }

    void voices() {
        whenReady(() -> {
            JSONArray a = new JSONArray();
            String country = "";
            int n = 0;
            try {
                for (Voice v : usable()) {
                    String c = v.getLocale().getDisplayCountry();
                    n = c.equals(country) ? n + 1 : 1;
                    country = c;
                    a.put(new JSONObject().put("n", v.getName()).put("l", (c.isEmpty() ? "English" : c) + ", voice " + n));
                }
            } catch (JSONException ignored) { /* strings only: cannot happen */ }
            events.on("voices", a.toString());
        });
    }

    boolean isSpeaking() { return speaking; }

    void pause() {
        if (!speaking) return;
        stop();
        events.on("paused", "null");
    }

    void stop() {
        run++;
        speaking = false;
        if (ready) tts.stop();
        audio.abandonAudioFocus(focus);
        if (listening) { context.unregisterReceiver(noisy); listening = false; }
    }

    void close() {
        stop();
        waiting.clear();
        if (tts != null) tts.shutdown();
        tts = null;
        ready = false;
    }
}
