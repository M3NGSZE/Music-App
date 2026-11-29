import { FastForward, Pause, Rewind, Play } from "lucide-react";
import { useAudioPlayer } from "../../context/useAudioPlayer";
import { useNavigate } from "react-router";
import { Capacitor } from "@capacitor/core";

export default function MiniPlayer() {
  const { isPlaying, currentTrack, pause, resume, playNext, playPrevious } =
    useAudioPlayer();

  const navigate = useNavigate();

  // Browser-only sample track for UI development.
  const isPreview = !currentTrack && Capacitor.getPlatform() === "web";

  const displayTrack =
    currentTrack ??
    (isPreview
      ? {
          title: "Midnight Dreams",
          artist: "Sample Artist",
          coverUrl: "/assets/images/default-cover.png",
        }
      : null);

  const handlePlayPause = async () => {
    if (isPreview) return;

    try {
      if (isPlaying) {
        pause();
      } else {
        await resume();
      }
    } catch (error) {
      console.error("Audio playback error:", error);
    }
  };

  const handleNext = async () => {
    if (isPreview) return;

    try {
      await playNext();
    } catch (error) {
      console.error("Next track playback error:", error);
    }
  };

  const handlePrevious = async () => {
    if (isPreview) return;

    try {
      await playPrevious();
    } catch (error) {
      console.error("Previous track playback error:", error);
    }
  };

  if (!displayTrack) return null;

  return (
    <div className="w-[90%] max-w-md">
      <div className="flex items-center rounded-2xl border border-white/15 bg-white/8 p-2 shadow-[0_8px_32px_rgba(0,0,0,0.35)] backdrop-blur-2xl">
        {/* Song information navigates to Now Playing */}
        <button
          type="button"
          className="flex w-[70%] min-w-0 items-center gap-3 text-left"
          onClick={() => navigate("/now-playing")}
        >
          <img
            src={displayTrack.coverUrl || "/assets/images/default-cover.png"}
            alt={displayTrack.title}
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = "/assets/images/default-cover.png";
            }}
            className="h-12 w-12 shrink-0 rounded-lg object-cover"
          />

          <div className="flex min-w-0 flex-col justify-center">
            <p className="truncate text-sm font-semibold text-white">
              {displayTrack.title}
            </p>

            <p className="truncate text-xs text-white/50">
              {displayTrack.artist}
            </p>
          </div>
        </button>

        {/* Playback controls */}
        <div className="flex w-[30%] items-center justify-center gap-2">
          <button
            onClick={handlePrevious}
            disabled={isPreview}
            className="text-white/70 transition hover:text-white disabled:opacity-30"
            aria-label="Previous track"
          >
            <Rewind size={20} />
          </button>

          <button
            className="text-white transition hover:scale-110 disabled:opacity-30"
            onClick={handlePlayPause}
            disabled={isPreview}
            aria-label={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? <Pause size={22} /> : <Play size={22} />}
          </button>

          <button
            onClick={handleNext}
            disabled={isPreview}
            className="text-white/70 transition hover:text-white disabled:opacity-30"
            aria-label="Next track"
          >
            <FastForward size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
