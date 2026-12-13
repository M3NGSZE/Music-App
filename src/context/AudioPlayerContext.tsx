import { createContext } from "react";
import type { MusicTrack } from "../types/MusicTrack";

export interface AudioPlayerContextType {
    isPlaying: boolean;
    currentTrack: MusicTrack | null;
    queue: MusicTrack[];

    currentPosition: number;
    duration: number;

    favoriteIds: string[];
    toggleFavorite: (trackId: string) => void;

    debugLogs: string[];
    clearDebugLogs: () => void;

    play: (source: Blob | string, track?: MusicTrack) => Promise<void>;
    playQueue: (tracks: MusicTrack[], index: number) => Promise<void>;
    playNext: () => Promise<void>;
    playPrevious: () => Promise<void>;

    pause: () => void;
    resume: () => Promise<void>;
    seekTo: (position: number) => Promise<void>;
}

export const AudioPlayerContext =
    createContext<AudioPlayerContextType | null>(null);