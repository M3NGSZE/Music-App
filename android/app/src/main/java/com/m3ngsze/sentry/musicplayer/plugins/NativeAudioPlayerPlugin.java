
package com.m3ngsze.sentry.musicplayer.plugins;

import android.net.Uri;
import android.content.ComponentName;
import android.os.Looper;
import android.os.Handler;

import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.google.common.util.concurrent.ListenableFuture;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.m3ngsze.sentry.musicplayer.playback.MusicPlaybackService;
import androidx.core.content.ContextCompat;
import androidx.media3.common.C;

@CapacitorPlugin(name = "NativeAudioPlayer")
public class NativeAudioPlayerPlugin extends Plugin {

    private MediaController mediaController;
    private ListenableFuture<MediaController> controllerFuture;
    private boolean playbackListenerAttached = false;

    private final Handler mainHandler =
            new Handler(Looper.getMainLooper());


    private final Player.Listener playbackListener =
            new Player.Listener() {

                @Override
                public void onPlaybackStateChanged(int playbackState) {

                    if (playbackState == Player.STATE_ENDED) {
                        notifyListeners("playbackCompleted", new JSObject());
                    }

                    notifyPlaybackStateChanged();
                }

                @Override
                public void onIsPlayingChanged(boolean isPlaying) {
                    notifyPlaybackStateChanged();
                }
            };

    private void notifyPlaybackStateChanged() {

        if (mediaController == null) return;

        JSObject result = new JSObject();

        MediaItem currentItem = mediaController.getCurrentMediaItem();

        String uri = null;

        if (currentItem != null &&
                currentItem.localConfiguration != null) {
            uri = currentItem.localConfiguration.uri.toString();
        }

        long duration = mediaController.getDuration();

        result.put("isPlaying", mediaController.isPlaying());
        result.put("uri", uri);
        result.put("position", mediaController.getCurrentPosition());
        result.put(
                "duration",
                duration == C.TIME_UNSET ? -1 : duration
        );
        result.put("playbackState", mediaController.getPlaybackState());

        notifyListeners("playbackStateChanged", result);
    }


    @PluginMethod
    public void connect(PluginCall call) {

        if (mediaController != null) {
            call.resolve();
            return;
        }

        if (controllerFuture == null) {

            SessionToken sessionToken = new SessionToken(
                    getContext(),
                    new ComponentName(
                            getContext(),
                            MusicPlaybackService.class
                    )
            );

            controllerFuture = new MediaController.Builder(
                    getContext(),
                    sessionToken
            )
                    .setApplicationLooper(Looper.getMainLooper())
                    .buildAsync();
        }

        ListenableFuture<MediaController> future = controllerFuture;

        future.addListener(() -> {
            try {
                mediaController = future.get();

                if (!playbackListenerAttached) {
                    mediaController.addListener(playbackListener);
                    playbackListenerAttached = true;
                }

                call.resolve();

            } catch (Exception error) {

                controllerFuture = null;

                call.reject(
                        "Unable to connect to MusicPlaybackService.",
                        error
                );
            }

        }, ContextCompat.getMainExecutor(getContext()));
    }

    @PluginMethod
    public void play(PluginCall call) {

        String uriString = call.getString("uri");

        if (uriString == null || uriString.isEmpty()) {
            call.reject("Audio URI is required.");
            return;
        }

        mainHandler.post(() -> {

            if (mediaController == null) {
                call.reject("MediaController is not connected.");
                return;
            }

            try {
                MediaItem mediaItem = new MediaItem.Builder()
                        .setUri(Uri.parse(uriString))
                        .build();

                mediaController.setMediaItem(mediaItem);
                mediaController.prepare();
                mediaController.play();

                call.resolve();

            } catch (Exception error) {
                call.reject("Unable to play audio.", error);
            }
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {

        mainHandler.post(() -> {

            if (mediaController == null) {
                call.reject("MediaController is not connected.");
                return;
            }

            mediaController.pause();
            call.resolve();
        });
    }

    @PluginMethod
    public void resume(PluginCall call) {

        mainHandler.post(() -> {

            if (mediaController == null) {
                call.reject("MediaController is not connected.");
                return;
            }

            mediaController.play();
            call.resolve();
        });
    }

    @PluginMethod
    public void getPlaybackState(PluginCall call) {

        mainHandler.post(() -> {

            if (mediaController == null) {
                call.reject("MediaController is not connected.");
                return;
            }

            try {
                JSObject result = new JSObject();

                MediaItem currentItem = mediaController.getCurrentMediaItem();

                String uri = null;

                if (currentItem != null &&
                        currentItem.localConfiguration != null) {
                    uri = currentItem.localConfiguration.uri.toString();
                }

                long duration = mediaController.getDuration();

                result.put("isPlaying", mediaController.isPlaying());
                result.put("uri", uri);
                result.put("position", mediaController.getCurrentPosition());
                result.put(
                        "duration",
                        duration == C.TIME_UNSET ? -1 : duration
                );
                result.put("playbackState", mediaController.getPlaybackState());

                call.resolve(result);

            } catch (Exception error) {
                call.reject("Unable to retrieve playback state.", error);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {

        if (mediaController != null) {

            if (playbackListenerAttached) {
                mediaController.removeListener(playbackListener);
                playbackListenerAttached = false;
            }
        }

        if (controllerFuture != null) {
            MediaController.releaseFuture(controllerFuture);

            controllerFuture = null;
            mediaController = null;
        }
    }
}
