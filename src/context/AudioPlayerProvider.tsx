import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Capacitor } from "@capacitor/core";
import { AudioPlayerContext } from "./AudioPlayerContext";
import {
  playNativeAudio,
  pauseNativeAudio,
  resumeNativeAudio,
  setNativeQueue,
  addNativePlaybackCompletedListener,
  addNativePlaybackStateChangedListener,
  getNativePlaybackState,
  skipNativeToNext,
  skipNativeToPrevious,
} from "../services/nativeAudioPlayerService";
import type { MusicTrack } from "../types/MusicTrack";

interface AudioPlayerProviderProps {
  children: ReactNode;
}

type PlaybackEngine = "web" | "native" | null;

export function AudioPlayerProvider({ children }: AudioPlayerProviderProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const engineRef = useRef<PlaybackEngine>(null);
  const playNextRef = useRef<() => Promise<void>>(async () => {});

  const [isPlaying, setIsPlaying] = useState(false);

  const PLAYBACK_STORAGE_KEY = "music-player-last-track";

  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(() => {
    try {
      const savedTrack = localStorage.getItem(PLAYBACK_STORAGE_KEY);
      return savedTrack ? (JSON.parse(savedTrack) as MusicTrack) : null;
    } catch (error) {
      console.error("Failed to restore last played track:", error);
      return null;
    }
  });

  const [queue, setQueue] = useState<MusicTrack[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);

  // Release previously created Blob URLs
  const releaseObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  // Play a track using native or web playback
  const play = useCallback(
    async (source: Blob | string, track?: MusicTrack) => {
      console.log("PLAY called:", source);

      if (track) {
        setCurrentTrack(track);
      }

      // Native playback for Android and iOS
      const platform = Capacitor.getPlatform();

      const isAndroidNative =
        platform === "android" &&
        typeof source === "string" &&
        source.startsWith("content://");

      const isIOSNative =
        platform === "ios" &&
        typeof source === "string" &&
        source.startsWith("file://");

      if (isAndroidNative || isIOSNative) {
        const audio = audioRef.current;

        audio?.pause();
        audio?.removeAttribute("src");
        audio?.load();

        releaseObjectUrl();

        engineRef.current = "native";

        try {
          await playNativeAudio(source);
          setIsPlaying(true);
          console.log(`${platform} native playback started`);
        } catch (error) {
          setIsPlaying(false);
          engineRef.current = null;
          console.error("Native playback failed:", error);
        }

        return;
      }

      // Web playback (also used for imported Blob files)
      if (engineRef.current === "native") {
        await pauseNativeAudio();
      }

      const audio = audioRef.current;

      if (!audio) return;

      releaseObjectUrl();

      let audioSource: string;

      if (source instanceof Blob) {
        audioSource = URL.createObjectURL(source);
        objectUrlRef.current = audioSource;
      } else {
        audioSource = source;
      }

      engineRef.current = "web";

      setIsPlaying(false);

      audio.src = audioSource;
      audio.load();

      try {
        await audio.play();
        setIsPlaying(true);
        console.log("Web playback started");
      } catch (error) {
        setIsPlaying(false);
        console.error("Web playback failed:", error);
      }
    },
    [releaseObjectUrl],
  );

  // Pause playback
  const pause = useCallback(() => {
    if (engineRef.current === "native") {
      pauseNativeAudio()
        .then(() => setIsPlaying(false))
        .catch((error) => console.error("Native pause failed:", error));

      return;
    }

    audioRef.current?.pause();
  }, []);

  // Resume playback
  const resume = useCallback(async () => {
    // Player hasn't been initialized, restore the saved track.
    if (!engineRef.current && currentTrack) {
      await play(currentTrack.source, currentTrack);
      return;
    }

    if (engineRef.current === "native") {
      try {
        await resumeNativeAudio();
        setIsPlaying(true);
        console.log("Native playback resumed");
      } catch (error) {
        console.error("Native resume failed:", error);
      }

      return;
    }

    const audio = audioRef.current;

    if (!audio || !audio.src || !audio.paused) return;

    try {
      await audio.play();
    } catch (error) {
      console.error("Web resume failed:", error);
    }
  }, [currentTrack, play]);

  // Play a selected track and establish its queue
  const playQueue = useCallback(
    async (tracks: MusicTrack[], index: number) => {
      const selectedTrack = tracks[index];

      if (!selectedTrack) return;

      setQueue(tracks);
      setCurrentIndex(index);

      const platform = Capacitor.getPlatform();

      if (
        platform === "android" &&
        selectedTrack.source.startsWith("content://")
      ) {
        try {
          engineRef.current = "native";

          const audio = audioRef.current;
          audio?.pause();
          audio?.removeAttribute("src");
          audio?.load();

          releaseObjectUrl();

          await setNativeQueue(
            tracks.map((track) => ({
              id: track.id,
              title: track.title,
              artist: track.artist,
              album: track.album,
              source: track.source,
            })),
            index,
          );

          setCurrentTrack(selectedTrack);
          setIsPlaying(true);
        } catch (error) {
          engineRef.current = null;
          setIsPlaying(false);
          console.error("Failed to start native queue:", error);
        }

        return;
      }

      await play(selectedTrack.source, selectedTrack);
    },
    [play, releaseObjectUrl],
  );

  // Play the next track
  const playNext = useCallback(async () => {
    if (
      Capacitor.getPlatform() === "android" &&
      engineRef.current === "native"
    ) {
      try {
        await skipNativeToNext();
      } catch (error) {
        console.error("Native skip to next failed:", error);
      }

      return;
    }

    const nextIndex = currentIndex + 1;

    if (nextIndex >= queue.length) return;

    const nextTrack = queue[nextIndex];

    setCurrentIndex(nextIndex);
    await play(nextTrack.source, nextTrack);
  }, [currentIndex, queue, play]);

  // Keep the latest playNext function available to native and audio events
  useEffect(() => {
    playNextRef.current = playNext;
  }, [playNext]);

  // Play the previous track
  const playPrevious = useCallback(async () => {
    if (
      Capacitor.getPlatform() === "android" &&
      engineRef.current === "native"
    ) {
      try {
        await skipNativeToPrevious();
      } catch (error) {
        console.error("Native skip to previous failed:", error);
      }

      return;
    }

    const previousIndex = currentIndex - 1;

    if (previousIndex < 0) return;

    const previousTrack = queue[previousIndex];

    setCurrentIndex(previousIndex);
    await play(previousTrack.source, previousTrack);
  }, [currentIndex, queue, play]);

  // Cleanup playback resources when the provider unmounts
  useEffect(() => {
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const audio = audioRef.current;

      if (audio) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }

      if (
        engineRef.current === "native" &&
        Capacitor.getPlatform() !== "android"
      ) {
        pauseNativeAudio().catch(console.error);
      }

      releaseObjectUrl();
    };
  }, [releaseObjectUrl]);

  // Save the current track
  useEffect(() => {
    try {
      if (currentTrack) {
        localStorage.setItem(
          PLAYBACK_STORAGE_KEY,
          JSON.stringify(currentTrack),
        );
      } else {
        localStorage.removeItem(PLAYBACK_STORAGE_KEY);
      }
    } catch (error) {
      console.error("Failed to save last played track:", error);
    }
  }, [currentTrack]);

  // Restore Android native playback state when React starts.
  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") {
      return;
    }

    let cancelled = false;

    const restorePlaybackState = async () => {
      try {
        const state = await getNativePlaybackState();

        if (cancelled) return;

        // No track is currently loaded in the native player.
        if (!state.uri) {
          engineRef.current = null;
          setIsPlaying(false);
          return;
        }

        // Native Android player is the source of truth.
        engineRef.current = "native";
        setIsPlaying(state.isPlaying);

        // Restore track metadata only when the URI matches.
        setCurrentTrack((savedTrack) => {
          if (savedTrack?.source === state.uri) {
            return savedTrack;
          }

          console.warn("Native playback track does not match saved track.", {
            nativeUri: state.uri,
            savedTrack: savedTrack,
          });

          return null;
        });

        console.log("Native playback state restored:", state);
      } catch (error) {
        console.error("Failed to restore native playback state:", error);
      }
    };

    void restorePlaybackState();

    return () => {
      cancelled = true;
    };
  }, []);

  // Listen for native playback state changes.
  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") {
      return;
    }

    let listener: { remove: () => Promise<void> } | undefined;
    let cancelled = false;

    addNativePlaybackStateChangedListener((state) => {
      setIsPlaying(state.isPlaying);

      if (state.uri) {
        const matchedIndex = queue.findIndex(
          (track) => track.source === state.uri,
        );

        if (matchedIndex !== -1) {
          setCurrentIndex(matchedIndex);
          setCurrentTrack(queue[matchedIndex]);
        }
      }

      console.log("Native playback state changed:", state);
    })
      .then((handle) => {
        if (cancelled) {
          void handle.remove();
        } else {
          listener = handle;
        }
      })
      .catch((error) => {
        console.error(
          "Failed to register native playback state listener:",
          error,
        );
      });

    return () => {
      cancelled = true;

      if (listener) {
        void listener.remove();
      }
    };
  }, [queue]);

  // Listen for native playback completion.
  useEffect(() => {
    let listener: { remove: () => Promise<void> } | undefined;
    let cancelled = false;

    addNativePlaybackCompletedListener(() => {
      console.log("Native playback completed");

      setIsPlaying(false);

      // Android ExoPlayer manages its own queue.
      // React should not advance it again.
      if (Capacitor.getPlatform() !== "android") {
        void playNextRef.current();
      }
    })
      .then((handle) => {
        if (cancelled) {
          void handle.remove();
        } else {
          listener = handle;
        }
      })
      .catch((error) => {
        console.error(
          "Failed to register playback completion listener:",
          error,
        );
      });

    return () => {
      cancelled = true;

      if (listener) {
        void listener.remove();
      }
    };
  }, []);

  return (
    <AudioPlayerContext.Provider
      value={{
        isPlaying,
        currentTrack,
        queue,
        play,
        playQueue,
        playNext,
        playPrevious,
        pause,
        resume,
      }}
    >
      <audio
        ref={audioRef}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          void playNextRef.current();
        }}
        preload="metadata"
      />

      {children}
    </AudioPlayerContext.Provider>
  );
}
