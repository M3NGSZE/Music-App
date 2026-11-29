
package com.m3ngsze.sentry.musicplayer.plugins;

import android.net.Uri;
import android.content.ComponentName;
import android.os.Looper;
import android.os.Handler;
import java.util.ArrayList;
import java.util.List;

import com.getcapacitor.JSArray;
import org.json.JSONObject;

import androidx.annotation.Nullable;
import androidx.media3.common.MediaMetadata;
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

                @Override
                public void onMediaItemTransition(
                        @Nullable MediaItem mediaItem,
                        int reason
                ) {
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
    public void setQueue(PluginCall call) {

        JSArray tracks = call.getArray("tracks");
        int startIndex = call.getData().optInt("startIndex", 0);
        long position = call.getData().optLong("position", 0L);
        boolean autoPlay = call.getData().optBoolean("autoPlay", true);

        if (tracks == null || tracks.length() == 0) {
            call.reject("Playback queue cannot be empty.");
            return;
        }

        mainHandler.post(() -> {

            if (mediaController == null) {
                call.reject("MediaController is not connected.");
                return;
            }

            try {
                List<MediaItem> mediaItems = new ArrayList<>();

                for (int i = 0; i < tracks.length(); i++) {

                    JSONObject track = tracks.getJSONObject(i);

                    String uri = track.optString("source", "");

                    if (uri.isEmpty()) {
                        continue;
                    }

                    MediaMetadata metadata = new MediaMetadata.Builder()
                            .setTitle(track.optString("title", "Unknown"))
                            .setArtist(track.optString("artist", "Unknown"))
                            .setAlbumTitle(track.optString("album", "Unknown"))
                            .build();

                    MediaItem item = new MediaItem.Builder()
                            .setMediaId(track.optString("id", uri))
                            .setUri(Uri.parse(uri))
                            .setMediaMetadata(metadata)
                            .build();

                    mediaItems.add(item);
                }

                if (mediaItems.isEmpty()) {
                    call.reject("No valid tracks in playback queue.");
                    return;
                }

                int selectedIndex = Math.max(
                        0,
                        Math.min(startIndex, mediaItems.size() - 1)
                );

                mediaController.setMediaItems(
                        mediaItems,
                        selectedIndex,
                        Math.max(0L, position)
                );

                mediaController.prepare();

                if (autoPlay) {
                    mediaController.play();
                } else {
                    mediaController.pause();
                }

                call.resolve();

            } catch (Exception error) {
                call.reject("Unable to set playback queue.", error);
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
    public void seekTo(PluginCall call) {

        long position = call.getData().optLong("position", -1L);

        if (position < 0) {
            call.reject("A valid playback position is required.");
            return;
        }

        mainHandler.post(() -> {

            if (mediaController == null) {
                call.reject("MediaController is not connected.");
                return;
            }

            try {
                mediaController.seekTo(position);
                call.resolve();

            } catch (Exception error) {
                call.reject("Unable to seek playback position.", error);
            }
        });
    }

    @PluginMethod
    public void skipToNext(PluginCall call) {
        mainHandler.post(() -> {
            if (mediaController == null) {
                call.reject("MediaController is not connected.");
                return;
            }

            if (mediaController.hasNextMediaItem()) {
                mediaController.seekToNext();
            }

            call.resolve();
        });
    }

    @PluginMethod
    public void skipToPrevious(PluginCall call) {
        mainHandler.post(() -> {
            if (mediaController == null) {
                call.reject("MediaController is not connected.");
                return;
            }

            if (mediaController.hasPreviousMediaItem()) {
                mediaController.seekToPrevious();
            }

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
