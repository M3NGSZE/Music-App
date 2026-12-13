
import type { MusicTrack } from "../types/MusicTrack";

const FAVORITES_STORAGE_KEY = "music-player-favorites";

export function getFavoriteIds(): string[] {
    try {
        const saved = localStorage.getItem(FAVORITES_STORAGE_KEY);

        if (!saved) return [];

        const parsed: unknown = JSON.parse(saved);

        return Array.isArray(parsed)
            ? parsed.filter((id): id is string => typeof id === "string")
            : [];
    } catch (error) {
        console.error("Failed to load favorites:", error);
        return [];
    }
}

export function saveFavoriteIds(ids: string[]): void {
    try {
        localStorage.setItem(
            FAVORITES_STORAGE_KEY,
            JSON.stringify([...new Set(ids)])
        );
    } catch (error) {
        console.error("Failed to save favorites:", error);
    }
}

export function applyFavorites(
    tracks: MusicTrack[],
    favoriteIds: string[]
): MusicTrack[] {
    const favorites = new Set(favoriteIds);

    return tracks.map((track) => ({
        ...track,
        isFavorite: favorites.has(track.id),
    }));
}
