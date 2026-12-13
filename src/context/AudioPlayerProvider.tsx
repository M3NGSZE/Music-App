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
  seekNativeAudio,
  setNativeQueue,
  addNativePlaybackCompletedListener,
  addNativePlaybackStateChangedListener,
  getNativePlaybackState,
  skipNativeToNext,
  skipNativeToPrevious,
} from "../services/nativeAudioPlayerService";
import type { MusicTrack } from "../types/MusicTrack";
import { getFavoriteIds, saveFavoriteIds } from "../services/favoritesService";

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

  const [currentPosition, setCurrentPosition] = useState(0);
  const [duration, setDuration] = useState(0);

  const PLAYBACK_STORAGE_KEY = "music-player-last-track";
  const QUEUE_STORAGE_KEY = "music-player-queue";
  const QUEUE_INDEX_STORAGE_KEY = "music-player-queue-index";

  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(() => {
    try {
      const savedTrack = localStorage.getItem(PLAYBACK_STORAGE_KEY);
      return savedTrack ? (JSON.parse(savedTrack) as MusicTrack) : null;
    } catch (error) {
      console.error("Failed to restore last played track:", error);
      return null;
    }
  });

  const [debugLogs, setDebugLogs] = useState<string[]>([]);

  const addDebugLog = (message: string, data?: unknown) => {
    const log = data ? `${message}: ${JSON.stringify(data)}` : message;

    console.log(log);

    setDebugLogs((previous) => [
      ...previous.slice(-19),
      `${new Date().toLocaleTimeString()} - ${log}`,
    ]);
  };

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    getFavoriteIds(),
  );

  const toggleFavorite = useCallback((trackId: string) => {
    setFavoriteIds((previousIds) => {
      const nextIds = previousIds.includes(trackId)
        ? previousIds.filter((id) => id !== trackId)
        : [...previousIds, trackId];

      saveFavoriteIds(nextIds);

      return nextIds;
    });
  }, []);

  const [queue, setQueue] = useState<MusicTrack[]>(() => {
    const platform = Capacitor.getPlatform();

    if (platform !== "android" && platform !== "ios") {
      return [];
    }

    try {
      const savedQueue = localStorage.getItem(QUEUE_STORAGE_KEY);
      if (!savedQueue) return [];

      const parsedQueue = JSON.parse(savedQueue);
      return Array.isArray(parsedQueue) ? parsedQueue : [];
    } catch (error) {
      console.error("Failed to restore playback queue:", error);
      return [];
    }
  });

  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    const platform = Capacitor.getPlatform();

    if (platform !== "android" && platform !== "ios") {
      return -1;
    }

    try {
      const savedIndex = localStorage.getItem(QUEUE_INDEX_STORAGE_KEY);
      return savedIndex !== null ? Number(savedIndex) : -1;
    } catch (error) {
      console.error("Failed to restore queue index:", error);
      return -1;
    }
  });

  const initialPlaybackStateRef = useRef({
    queue,
    currentIndex,
    currentTrack,
  });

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
          await playNativeAudio(source, {
            title: track?.title ?? "Unknown Title",
            artist: track?.artist ?? "Unknown Artist",
            album: track?.album ?? "Unknown Album",
            artworkUrl: track?.artworkUri,
          });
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

  const seekTo = useCallback(async (position: number) => {
    const target = Math.max(0, position);

    if (engineRef.current === "native") {
      try {
        await seekNativeAudio(target);
        setCurrentPosition(target);
      } catch (error) {
        console.error("Native seek failed:", error);
      }

      return;
    }

    const audio = audioRef.current;

    if (!audio || !Number.isFinite(audio.duration)) return;

    const durationMs = audio.duration * 1000;
    const clampedPosition = Math.min(target, durationMs);

    audio.currentTime = clampedPosition / 1000;
    setCurrentPosition(clampedPosition);
  }, []);

  // Play a selected track and establish its queue
  const playQueue = useCallback(
    async (tracks: MusicTrack[], index: number) => {
      const selectedTrack = tracks[index];

      if (!selectedTrack) return;

      setQueue(tracks);
      setCurrentIndex(index);

      const platform = Capacitor.getPlatform();

      if (
        (platform === "android" &&
          selectedTrack.source.startsWith("content://")) ||
        (platform === "ios" && selectedTrack.source.startsWith("file://"))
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
              artworkUri: track.artworkUri,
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
      (Capacitor.getPlatform() === "android" ||
        Capacitor.getPlatform() === "ios") &&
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
      (Capacitor.getPlatform() === "android" ||
        Capacitor.getPlatform() === "ios") &&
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

  // Save native playback queue and current index.
  useEffect(() => {
    const platform = Capacitor.getPlatform();

    if (platform !== "android" && platform !== "ios") return;

    const expectedPrefix = platform === "android" ? "content://" : "file://";

    try {
      if (queue.length === 0) {
        localStorage.removeItem(QUEUE_STORAGE_KEY);
        localStorage.removeItem(QUEUE_INDEX_STORAGE_KEY);
      } else if (
        queue.every((track) => track.source.startsWith(expectedPrefix))
      ) {
        localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
        localStorage.setItem(QUEUE_INDEX_STORAGE_KEY, String(currentIndex));
      }
    } catch (error) {
      console.error("Failed to save playback queue:", error);
    }
  }, [queue, currentIndex]);

  // Restore native playback state when React starts.
  useEffect(() => {
    const platform = Capacitor.getPlatform();

    if (platform !== "android" && platform !== "ios") return;

    let cancelled = false;

    const restorePlaybackState = async () => {
      try {
        const state = await getNativePlaybackState();

        const savedQueue = initialPlaybackStateRef.current.queue;
        const savedIndex = initialPlaybackStateRef.current.currentIndex;
        const savedTrack = initialPlaybackStateRef.current.currentTrack;

        addDebugLog("Native startup state", state);

        addDebugLog("Saved React queue", {
          queueLength: savedQueue.length,
          currentIndex: savedIndex,
          currentTrack: savedTrack?.title ?? null,
        });

        if (cancelled) return;

        // Native player has no track loaded.
        if (!state.uri) {
          addDebugLog("Native player has no active URI");

          if (savedQueue.length > 0) {
            const savedTrackIndex = savedQueue.findIndex(
              (track) => track.source === savedTrack?.source,
            );

            const restoredIndex =
              savedTrackIndex !== -1
                ? savedTrackIndex
                : Math.max(0, Math.min(savedIndex, savedQueue.length - 1));

            const selectedTrack = savedQueue[restoredIndex];

            if (!selectedTrack) {
              engineRef.current = null;
              setIsPlaying(false);
              return;
            }

            await setNativeQueue(
              savedQueue.map((track) => ({
                id: track.id,
                title: track.title,
                artist: track.artist,
                album: track.album,
                source: track.source,
                artworkUri: track.artworkUri,
              })),
              restoredIndex,
              {
                autoPlay: false,
                position: 0,
              },
            );

            if (cancelled) return;

            engineRef.current = "native";
            setCurrentIndex(restoredIndex);
            setCurrentTrack(selectedTrack);
            setIsPlaying(false);

            addDebugLog("Native queue restored without autoplay", {
              selectedTrack: selectedTrack.title,
              restoredIndex,
              queueLength: savedQueue.length,
            });

            return;
          }

          engineRef.current = null;
          setIsPlaying(false);

          addDebugLog("No saved native queue to restore.");
          return;
        }

        // Native player already has a track.
        engineRef.current = "native";
        setIsPlaying(state.isPlaying);

        addDebugLog("Native player already has a track", {
          uri: state.uri,
          isPlaying: state.isPlaying,
          position: state.position,
          duration: state.duration,
        });

        const restoredIndex = savedQueue.findIndex(
          (track) => track.source === state.uri,
        );

        // Restore iOS queue without restarting current track.
        if (platform === "ios" && restoredIndex !== -1) {
          await setNativeQueue(
            savedQueue.map((track) => ({
              id: track.id,
              title: track.title,
              artist: track.artist,
              album: track.album,
              source: track.source,
              artworkUri: track.artworkUri,
            })),
            restoredIndex,
            {
              autoPlay: false,
              position: state.position,
            },
          );

          if (cancelled) return;
        }

        if (restoredIndex !== -1) {
          setCurrentIndex(restoredIndex);
          setCurrentTrack(savedQueue[restoredIndex]);
        } else {
          setCurrentTrack((previousTrack) => {
            if (previousTrack?.source === state.uri) {
              return previousTrack;
            }

            addDebugLog("Native playback track does not match saved queue", {
              nativeUri: state.uri,
            });

            return null;
          });
        }

        addDebugLog("Native playback state restored", state);
      } catch (error) {
        addDebugLog("Native playback restoration failed", String(error));
      }
    };

    void restorePlaybackState();

    return () => {
      cancelled = true;
    };
  }, []);

  // Listen for native playback state changes.
  useEffect(() => {
    const platform = Capacitor.getPlatform();

    if (platform !== "android" && platform !== "ios") {
      return;
    }

    let listener: { remove: () => Promise<void> } | undefined;
    let cancelled = false;

    addNativePlaybackStateChangedListener((state) => {
      if (cancelled) return;

      setIsPlaying(state.isPlaying);

      setCurrentPosition(state.position);
      setDuration(state.duration > 0 ? state.duration : 0);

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

          getNativePlaybackState()
            .then((state) => {
              if (cancelled) return;

              setIsPlaying(state.isPlaying);
              setCurrentPosition(state.position);
              setDuration(state.duration > 0 ? state.duration : 0);

              if (state.uri) {
                const matchedIndex = queue.findIndex(
                  (track) => track.source === state.uri,
                );

                if (matchedIndex !== -1) {
                  setCurrentIndex(matchedIndex);
                  setCurrentTrack(queue[matchedIndex]);
                }
              }

              console.log("Initial native playback state:", state);
            })
            .catch((error) => {
              console.error(
                "Failed to get initial native playback state:",
                error,
              );
            });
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

  // Synchronize Android native playback progress.
  useEffect(() => {
    const platform = Capacitor.getPlatform();

    if (
      (platform !== "android" && platform !== "ios") ||
      engineRef.current !== "native" ||
      !isPlaying
    ) {
      return;
    }

    let cancelled = false;

    const syncProgress = async () => {
      try {
        const state = await getNativePlaybackState();

        if (cancelled) return;

        setCurrentPosition(state.position);
        setDuration(state.duration > 0 ? state.duration : 0);
      } catch (error) {
        console.error("Failed to synchronize playback progress:", error);
      }
    };

    void syncProgress();

    const interval = window.setInterval(() => {
      void syncProgress();
    }, 500);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isPlaying]);

  // Listen for native playback completion.
  useEffect(() => {
    let listener: { remove: () => Promise<void> } | undefined;
    let cancelled = false;

    addNativePlaybackCompletedListener(() => {
      console.log("Native playback completed");
      setIsPlaying(false);
    })
      .then((handle) => {
        if (cancelled) void handle.remove();
        else listener = handle;
      })
      .catch((error) => {
        console.error(
          "Failed to register playback completion listener:",
          error,
        );
      });

    return () => {
      cancelled = true;
      if (listener) void listener.remove();
    };
  }, []);

  return (
    <AudioPlayerContext.Provider
      value={{
        isPlaying,
        currentTrack,
        queue,
        currentPosition,
        duration,
        seekTo,
        play,
        playQueue,
        playNext,
        playPrevious,
        pause,
        resume,
        favoriteIds,
        toggleFavorite,
        debugLogs,
        clearDebugLogs: () => setDebugLogs([]),
      }}
    >
      <audio
        ref={audioRef}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentPosition(0);
          void playNextRef.current();
        }}
        onTimeUpdate={(event) => {
          setCurrentPosition(event.currentTarget.currentTime * 1000);
        }}
        onLoadedMetadata={(event) => {
          const seconds = event.currentTarget.duration;

          setDuration(Number.isFinite(seconds) ? seconds * 1000 : 0);
        }}
        onDurationChange={(event) => {
          const seconds = event.currentTarget.duration;

          setDuration(Number.isFinite(seconds) ? seconds * 1000 : 0);
        }}
        preload="metadata"
      />

      {children}

      <div
        style={{
          position: "fixed",
          bottom: "10px",
          left: "10px",
          right: "10px",
          zIndex: 99999,
          maxHeight: "35vh",
          overflowY: "auto",
          padding: "12px",
          background: "#111",
          color: "#00ff88",
          border: "1px solid #444",
          borderRadius: "8px",
          fontSize: "11px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <strong>Native Audio Debug Logs</strong>
          <button onClick={() => setDebugLogs([])}>Clear</button>
        </div>

        {debugLogs.map((log, index) => (
          <p key={index} style={{ margin: "6px 0", overflowWrap: "anywhere" }}>
            {log}
          </p>
        ))}
      </div>
    </AudioPlayerContext.Provider>
  );
}
