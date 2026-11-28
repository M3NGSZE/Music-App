package com.m3ngsze.sentry.musicplayer.plugins;

import android.media.MediaPlayer;
import android.net.Uri;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import android.content.ComponentName;

import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;

import com.google.common.util.concurrent.ListenableFuture;

import com.m3ngsze.sentry.musicplayer.playback.MusicPlaybackService;

@CapacitorPlugin(name = "NativeAudioPlayer")
public class NativeAudioPlayerPlugin extends Plugin {
    private MediaPlayer mediaPlayer;
    private MediaController mediaController;
    private ListenableFuture<MediaController> controllerFuture;

    @PluginMethod
    public void play(PluginCall call) {
        String uriString = call.getString("uri");

        if (uriString == null || uriString.isEmpty()) {
            call.reject("Audio URI is required.");
            return;
        }

        try {
            releasePlayer();

            mediaPlayer = new MediaPlayer();

            mediaPlayer.setOnPreparedListener(player -> {
                player.start();
                call.resolve();
            });

            mediaPlayer.setOnCompletionListener(player -> {
                notifyListeners("playbackCompleted", new JSObject());
            });

            mediaPlayer.setOnErrorListener((player, what, extra) -> {
                call.reject("Unable to play audio. Error: " + what);
                releasePlayer();
                return true;
            });

            Uri uri = Uri.parse(uriString);

            mediaPlayer.setDataSource(getContext(), uri);
            mediaPlayer.prepareAsync();

        } catch (Exception error) {
            releasePlayer();
            call.reject("Unable to prepare audio.", error);
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        if (mediaPlayer != null && mediaPlayer.isPlaying()) {
            mediaPlayer.pause();
        }

        call.resolve();
    }

    @PluginMethod
    public void resume(PluginCall call) {
        if (mediaPlayer != null && !mediaPlayer.isPlaying()) {
            mediaPlayer.start();
        }

        call.resolve();
    }

    private void releasePlayer() {
        if (mediaPlayer != null) {
            mediaPlayer.release();
            mediaPlayer = null;
        }
    }

    @Override
    protected void handleOnDestroy() {

        if (controllerFuture != null) {
            MediaController.releaseFuture(controllerFuture);
            controllerFuture = null;
            mediaController = null;
        }

        releasePlayer();
    }

    @PluginMethod
    public void connect(PluginCall call) {

        // Already connected
        if (mediaController != null) {
            call.resolve();
            return;
        }

        // Create a token pointing to our playback service
        SessionToken sessionToken = new SessionToken(
                getContext(),
                new ComponentName(
                        getContext(),
                        MusicPlaybackService.class
                )
        );

        // Connect to the MediaSession asynchronously
        controllerFuture = new MediaController.Builder(
                getContext(),
                sessionToken
        ).buildAsync();

        ListenableFuture<MediaController> future = controllerFuture;

        future.addListener(() -> {
            try {
                mediaController = future.get();
                call.resolve();

            } catch (Exception error) {
                controllerFuture = null;
                call.reject(
                        "Unable to connect to MusicPlaybackService.",
                        error
                );
            }
        }, Runnable::run);
    }
}
