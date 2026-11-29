
import { useNavigate, Navigate } from "react-router";
import {
    ArrowDown,
    Heart,
    Shuffle,
    SkipBack,
    SkipForward,
    Play,
    Pause,
    Repeat,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { useAudioPlayer } from "../../../context/useAudioPlayer";

export default function NowPlayingPage() {
    const navigate = useNavigate();

    const {
        currentTrack,
        isPlaying,
        currentPosition,
        duration,
        seekTo,
        pause,
        resume,
        playNext,
        playPrevious,
    } = useAudioPlayer();

    // Temporary preview for browser UI development.
    const isPreview = !currentTrack && Capacitor.getPlatform() === "web";

    const displayTrack = currentTrack ?? (
        isPreview
            ? {
                title: "Midnight Dreams",
                artist: "Sample Artist",
                coverUrl: "/assets/images/default-cover.png",
            }
            : null
    );

    if (!displayTrack) {
        return <Navigate to="/" replace />;
    }

    const displayDuration = isPreview ? 224000 : duration;
    const displayPosition = isPreview ? 96000 : currentPosition;

    const formatTime = (milliseconds: number) => {
        const totalSeconds = Math.floor(milliseconds / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;

        return `${minutes}:${String(seconds).padStart(2, "0")}`;
    };

    return (
        <div className="fixed inset-0 z-[100] flex flex-col bg-app-bg px-6 pt-12 pb-10 text-white">

            {/* Header */}
            <header className="flex items-center justify-between">
                <button
                    onClick={() => navigate(-1)}
                    aria-label="Close player"
                    className="rounded-full p-2 hover:bg-white/10"
                >
                    <ArrowDown size={24} />
                </button>

                <div className="text-center">
                    <p className="text-xs font-medium tracking-[0.2em] text-white/50">
                        NOW PLAYING
                    </p>
                    <p className="mt-1 text-sm text-white/80">
                        {isPreview ? "Preview Mode" : "From your library"}
                    </p>
                </div>

                <button
                    aria-label="Favorite"
                    className="rounded-full p-2 hover:bg-white/10"
                >
                    <Heart size={22} />
                </button>
            </header>

            {/* Album Artwork */}
            <div className="flex flex-1 flex-col items-center justify-center">
                <div className="w-full max-w-85 overflow-hidden rounded-2xl shadow-2xl shadow-black/40">
                    <img
                        src={displayTrack.coverUrl || "/assets/images/default-cover.png"}
                        alt={displayTrack.title}
                        className="aspect-square w-full object-cover"
                    />
                </div>

                {/* Song Information */}
                <div className="mt-9 flex w-full max-w-85 items-center justify-between gap-4">
                    <div className="min-w-0">
                        <h1 className="truncate text-2xl font-bold">
                            {displayTrack.title}
                        </h1>

                        <p className="mt-1 truncate text-base text-white/50">
                            {displayTrack.artist}
                        </p>
                    </div>

                    <Heart size={24} className="shrink-0 text-white/50" />
                </div>
            </div>

            {/* Playback Progress */}
            <div className="mx-auto w-full max-w-[340px]">
                <input
                    type="range"
                    min={0}
                    max={displayDuration || 1}
                    value={Math.min(displayPosition, displayDuration || 1)}
                    disabled={isPreview || displayDuration <= 0}
                    onChange={(event) => void seekTo(Number(event.target.value))}
                    className="w-full accent-violet-500"
                />

                <div className="flex justify-between text-xs tabular-nums text-white/50">
                    <span>{formatTime(displayPosition)}</span>
                    <span>
                        -{formatTime(Math.max(0, displayDuration - displayPosition))}
                    </span>
                </div>

                {/* Playback Controls */}
                <div className="mt-7 flex items-center justify-between">
                    <button
                        disabled={isPreview}
                        aria-label="Shuffle"
                        className="text-white/40"
                    >
                        <Shuffle size={20} />
                    </button>

                    <button
                        disabled={isPreview}
                        onClick={() => void playPrevious()}
                        aria-label="Previous"
                        className="disabled:opacity-30"
                    >
                        <SkipBack size={30} fill="currentColor" />
                    </button>

                    <button
                        disabled={isPreview}
                        onClick={() => void (isPlaying ? pause() : resume())}
                        aria-label={isPlaying ? "Pause" : "Play"}
                        className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black disabled:opacity-50"
                    >
                        {isPlaying
                            ? <Pause size={28} fill="currentColor" />
                            : <Play size={28} fill="currentColor" className="ml-1" />
                        }
                    </button>

                    <button
                        disabled={isPreview}
                        onClick={() => void playNext()}
                        aria-label="Next"
                        className="disabled:opacity-30"
                    >
                        <SkipForward size={30} fill="currentColor" />
                    </button>

                    <button
                        disabled={isPreview}
                        aria-label="Repeat"
                        className="text-white/40"
                    >
                        <Repeat size={20} />
                    </button>
                </div>
            </div>
        </div>
    );
}
