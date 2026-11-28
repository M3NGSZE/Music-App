package com.m3ngsze.sentry.musicplayer.playback;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import android.util.Log;

public class MusicPlaybackService extends MediaSessionService {

    private ExoPlayer player;
    private MediaSession mediaSession;

    @Override
    public void onCreate() {
        super.onCreate();

        // Configure audio playback.
        AudioAttributes audioAttributes = new AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                .build();

        // Create ExoPlayer.
        player = new ExoPlayer.Builder(this)
                .setAudioAttributes(audioAttributes, true)
                .setHandleAudioBecomingNoisy(true)
                .build();

        // Create the Android MediaSession.
        mediaSession = new MediaSession.Builder(this, player)
                .build();

    }

    @Override
    public void onTaskRemoved(@Nullable android.content.Intent rootIntent) {

        if (player == null) {
            Log.d("MusicPlaybackService", "onTaskRemoved: player is null.");
            return;
        }

        Log.d("MusicPlaybackService",
                "onTaskRemoved"
                        + " | isPlaying=" + player.isPlaying()
                        + " | playWhenReady=" + player.getPlayWhenReady()
                        + " | playbackState=" + player.getPlaybackState()
                        + " | mediaItemCount=" + player.getMediaItemCount()
        );

        if (player != null && !player.isPlaying()) {
            Log.d("MusicPlaybackService", "Stopping service because player is not playing.");
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {

        Log.d("MusicPlaybackService", "onDestroy called — service is being destroyed.");

        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }

        if (player != null) {
            player.release();
            player = null;
        }

        super.onDestroy();
    }

    @Nullable
    @Override
    public MediaSession onGetSession(
            @NonNull MediaSession.ControllerInfo controllerInfo
    ) {
        return mediaSession;
    }

}
