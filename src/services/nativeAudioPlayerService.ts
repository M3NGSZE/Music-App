
import {
    Capacitor,
    registerPlugin,
    type PluginListenerHandle,
} from "@capacitor/core";

interface NativeAudioPlayerPlugin {
    connect(): Promise<void>;

    play(options: { uri: string }): Promise<void>;
    pause(): Promise<void>;
    resume(): Promise<void>;

    addListener(
        eventName: "playbackCompleted",
        listener: () => void
    ): Promise<PluginListenerHandle>;

    addListener(
        eventName: "playbackStateChanged",
        listener: (state: NativePlaybackState) => void
    ): Promise<PluginListenerHandle>;
    
    getPlaybackState(): Promise<NativePlaybackState>;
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

export async function playNativeAudio(uri: string): Promise<void> {
    await connectNativeAudioPlayer();
    await NativeAudioPlayer.play({ uri });
}

export async function pauseNativeAudio(): Promise<void> {
    await NativeAudioPlayer.pause();
}

export async function resumeNativeAudio(): Promise<void> {
    await NativeAudioPlayer.resume();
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