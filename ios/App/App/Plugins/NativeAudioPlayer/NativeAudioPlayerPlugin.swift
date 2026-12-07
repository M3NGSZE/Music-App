
import Foundation
import AVFoundation
import Capacitor
import MediaPlayer

@objc(NativeAudioPlayerPlugin)
public class NativeAudioPlayerPlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate {

    public let identifier = "NativeAudioPlayerPlugin"
    public let jsName = "NativeAudioPlayer"

    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resume", returnType: CAPPluginReturnPromise)
    ]

    private var audioPlayer: AVAudioPlayer?

    
    @objc func play(_ call: CAPPluginCall) {
        guard let uri = call.getString("uri"),
            let url = URL(string: uri),
            url.isFileURL else {
            call.reject("Valid local audio file URI is required.")
            return
        }

        let title = call.getString("title") ?? "Unknown Title"
        let artist = call.getString("artist") ?? "Unknown Artist"
        let album = call.getString("album") ?? "Unknown Album"

        do {
            try AVAudioSession.sharedInstance().setCategory(
                .playback,
                mode: .default
            )

            try AVAudioSession.sharedInstance().setActive(true)

            audioPlayer?.stop()
            audioPlayer = nil

            let player = try AVAudioPlayer(contentsOf: url)
            player.delegate = self
            player.prepareToPlay()

            guard player.play() else {
                call.reject("Unable to start audio playback.")
                return
            }

            audioPlayer = player

            updateNowPlaying(
                title: title,
                artist: artist,
                album: album,
                duration: player.duration
            )

            call.resolve()

        } catch {
            call.reject("Unable to play audio.", nil, error)
        }
    }

    @objc func pause(_ call: CAPPluginCall) {
        audioPlayer?.pause()
        MPNowPlayingInfoCenter.default().nowPlayingInfo?[
            MPNowPlayingInfoPropertyPlaybackRate
        ] = 0.0
        call.resolve()
    }

    @objc func resume(_ call: CAPPluginCall) {
        guard let player = audioPlayer else {
            call.reject("No audio player initialized.")
            return
        }

        guard player.play() else {
            call.reject("Unable to resume playback.")
            return
        }

        call.resolve()
    }

    public func audioPlayerDidFinishPlaying(
    _ player: AVAudioPlayer,
    successfully flag: Bool
    ) {
        guard player === audioPlayer else { return }
        guard flag else { return }

        notifyListeners("playbackCompleted", data: [:])
    }

    private func updateNowPlaying(
        title: String,
        artist: String,
        album: String,
        duration: TimeInterval
    ) {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = [
            MPMediaItemPropertyTitle: title,
            MPMediaItemPropertyArtist: artist,
            MPMediaItemPropertyAlbumTitle: album,
            MPMediaItemPropertyPlaybackDuration: duration,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: 0,
            MPNowPlayingInfoPropertyPlaybackRate: 1.0
        ]
    }
}
