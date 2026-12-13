
import {
    Capacitor,
    registerPlugin,
    type PluginListenerHandle,
} from "@capacitor/core";

interface NativeAudioPlayerPlugin {
    connect(): Promise<void>;

    play(options: {
        uri: string;
        title: string;
        artist: string;
        album: string;
        artworkUrl?: string;
    }): Promise<void>;
    pause(): Promise<void>;
    resume(): Promise<void>;

    seekTo(options: { position: number }): Promise<void>;

    addListener(
        eventName: "playbackCompleted",
        listener: () => void
    ): Promise<PluginListenerHandle>;

    addListener(
        eventName: "playbackStateChanged",
        listener: (state: NativePlaybackState) => void
    ): Promise<PluginListenerHandle>;

    setQueue(options: {
        tracks: {
            id: string;
            title: string;
            artist: string;
            album: string;
            source: string;
            artworkUri?: string;
        }[];
        startIndex: number;
        autoPlay?: boolean;
        position?: number;
    }): Promise<void>;

    getPlaybackState(): Promise<NativePlaybackState>;

    skipToNext(): Promise<void>;
    
    skipToPrevious(): Promise<void>;

    addListener(
        eventName: "remoteNextRequested",
        listener: () => void
    ): Promise<PluginListenerHandle>;

    addListener(
        eventName: "remotePreviousRequested",
        listener: () => void
    ): Promise<PluginListenerHandle>;
}
export interface NativePlaybackState {
    isPlaying: boolean;
    uri: string | null;
    position: number;
    duration: number;
    playbackState: number;
}

const NativeAudioPlayer =
    registerPlugin<NativeAudioPlayerPlugin>("NativeAudioPlayer");

export async function playNativeAudio(
    uri: string,
    metadata?: {
        title: string;
        artist: string;
        album: string;
        artworkUrl?: string;
    }
): Promise<void> {
    await connectNativeAudioPlayer();

    await NativeAudioPlayer.play({
        uri,
        title: metadata?.title ?? "Unknown Title",
        artist: metadata?.artist ?? "Unknown Artist",
        album: metadata?.album ?? "Unknown Album",
        artworkUrl: metadata?.artworkUrl,
    });
}

export async function setNativeQueue(
    tracks: {
        id: string;
        title: string;
        artist: string;
        album: string;
        source: string;
        artworkUri?: string;
    }[],
    startIndex: number,
    options?: {
        autoPlay?: boolean;
        position?: number;
    },
): Promise<void> {
    await connectNativeAudioPlayer();

    await NativeAudioPlayer.setQueue({
        tracks,
        startIndex,
        autoPlay: options?.autoPlay,
        position: options?.position,
    });
}

export async function skipNativeToNext(): Promise<void> {
    await NativeAudioPlayer.skipToNext();
}

export async function skipNativeToPrevious(): Promise<void> {
    await NativeAudioPlayer.skipToPrevious();
}

export async function pauseNativeAudio(): Promise<void> {
    await NativeAudioPlayer.pause();
}

export async function resumeNativeAudio(): Promise<void> {
    await NativeAudioPlayer.resume();
}

export async function seekNativeAudio(position: number): Promise<void> {
    await connectNativeAudioPlayer();
    await NativeAudioPlayer.seekTo({ position });
}

export function addNativePlaybackCompletedListener(
    callback: () => void
): Promise<PluginListenerHandle> {
    return NativeAudioPlayer.addListener("playbackCompleted", callback);
}

export async function connectNativeAudioPlayer(): Promise<void> {
    if (Capacitor.getPlatform() !== "android") {
        return;
    }

    await NativeAudioPlayer.connect();
}

export async function getNativePlaybackState(): Promise<NativePlaybackState> {
    await connectNativeAudioPlayer();
    return NativeAudioPlayer.getPlaybackState();
}

export function addNativePlaybackStateChangedListener(
    callback: (state: NativePlaybackState) => void
): Promise<PluginListenerHandle> {
    return NativeAudioPlayer.addListener(
        "playbackStateChanged",
        callback
    );
}

export const addNativeRemoteNextListener = (
    listener: () => void
) => {
    return NativeAudioPlayer.addListener(
        "remoteNextRequested",
        listener
    );
};

export const addNativeRemotePreviousListener = (
    listener: () => void
) => {
    return NativeAudioPlayer.addListener(
        "remotePreviousRequested",
        listener
    );
};