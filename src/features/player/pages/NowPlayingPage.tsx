import { useNavigate } from "react-router";
import { ArrowDown } from "lucide-react";
import { useAudioPlayer } from "../../../context/useAudioPlayer";

export default function NowPlayingPage() {
    const navigate = useNavigate();
    const { currentTrack } = useAudioPlayer();

    if (!currentTrack) {
        navigate("/");
        return null;
    }

    return (
        <div className="fixed inset-0 z-100 flex flex-col bg-app-bg px-6 pt-12 text-white">
            <header className="flex items-center justify-between">
                <button
                    onClick={() => navigate(-1)}
                    aria-label="Close player"
                    className="rounded-full p-2 hover:bg-white/10"
                >
                    <ArrowDown size={24} />
                </button>

                <p className="text-sm font-medium text-white/60">NOW PLAYING</p>

                <div className="w-10" />
            </header>

            <div className="flex flex-1 flex-col items-center justify-center">
                <img
                    src={currentTrack.coverUrl || "/assets/images/default-cover.png"}
                    alt={currentTrack.title}
                    className="aspect-square w-full max-w-85 rounded-2xl object-cover shadow-2xl"
                />

                <div className="mt-8 w-full max-w-85">
                    <h1 className="truncate text-2xl font-bold">{currentTrack.title}</h1>

                    <p className="mt-1 truncate text-base text-white/50">
                        {currentTrack.artist}
                    </p>
                </div>
            </div>
        </div>
    );
}
