
import Foundation
import AVFoundation
import Capacitor
import MediaPlayer
import UIKit

@objc(NativeAudioPlayerPlugin)
public class NativeAudioPlayerPlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate {

    public let identifier = "NativeAudioPlayerPlugin"
    public let jsName = "NativeAudioPlayer"

    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seekTo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPlaybackState", returnType: CAPPluginReturnPromise)
    ]

    private var audioPlayer: AVAudioPlayer?

    private var currentUri: String?
    private var currentTitle = "Unknown Title"
    private var currentArtist = "Unknown Artist"
    private var currentAlbum = "Unknown Album"
    private var currentArtworkUrl: String?
    private var currentArtwork: MPMediaItemArtwork?
    private var progressTimer: Timer?
    private var remoteCommandsConfigured = false

    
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
        let artworkUrl = call.getString("artworkUrl")

        do {

            configureRemoteCommands()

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

            currentUri = uri
            currentTitle = title
            currentArtist = artist
            currentAlbum = album
            currentArtworkUrl = artworkUrl
            currentArtwork = loadArtwork(from: artworkUrl)

            updateNowPlaying(
                title: title,
                artist: artist,
                album: album,
                duration: player.duration
            )

            startProgressUpdates()
            notifyPlaybackStateChanged()

            call.resolve()

        } catch {
            call.reject("Unable to play audio.", nil, error)
        }
    }

    @objc func pause(_ call: CAPPluginCall) {
        audioPlayer?.pause()

        stopProgressUpdates()

        updateNowPlaying(
            title: currentTitle,
            artist: currentArtist,
            album: currentAlbum,
            duration: audioPlayer?.duration ?? 0
        )

        notifyPlaybackStateChanged()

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

        startProgressUpdates()

        updateNowPlaying(
            title: currentTitle,
            artist: currentArtist,
            album: currentAlbum,
            duration: player.duration
        )

        notifyPlaybackStateChanged()

        call.resolve()
    }

    public func audioPlayerDidFinishPlaying(
        _ player: AVAudioPlayer,
        successfully flag: Bool
    ) {
        guard player === audioPlayer else { return }
        guard flag else { return }

        stopProgressUpdates()

        updateNowPlaying(
            title: currentTitle,
            artist: currentArtist,
            album: currentAlbum,
            duration: player.duration
        )

        notifyPlaybackStateChanged()
        notifyListeners("playbackCompleted", data: [:])
    }

    
    private func loadArtwork(from artworkUrl: String?) -> MPMediaItemArtwork? {
        var image: UIImage?

        // First, try to load the song's actual album artwork.
        if let artworkUrl = artworkUrl,
        let url = URL(string: artworkUrl),
        url.isFileURL {
            image = UIImage(contentsOfFile: url.path)
        }

        // If the song has no artwork, use the default cover.
        if image == nil,
        let fallbackURL = Bundle.main.url(
            forResource: "default-cover",
            withExtension: "png",
            subdirectory: "public/assets/images"
        ) {
            image = UIImage(contentsOfFile: fallbackURL.path)
        }

        guard let image = image else {
            print("Alicia: Could not load album artwork or default cover.")
            return nil
        }

        return MPMediaItemArtwork(boundsSize: image.size) { _ in
            return image
        }
    }

    private func updateNowPlaying(
        title: String,
        artist: String,
        album: String,
        duration: TimeInterval
    ) {
        var nowPlayingInfo: [String: Any] = [
            MPMediaItemPropertyTitle: title,
            MPMediaItemPropertyArtist: artist,
            MPMediaItemPropertyAlbumTitle: album,
            MPMediaItemPropertyPlaybackDuration: duration,
            MPNowPlayingInfoPropertyMediaType:
                MPNowPlayingInfoMediaType.audio.rawValue,
            MPNowPlayingInfoPropertyElapsedPlaybackTime:
                audioPlayer?.currentTime ?? 0,
            MPNowPlayingInfoPropertyPlaybackRate:
                audioPlayer?.isPlaying == true ? 1.0 : 0.0
        ]

        if let artwork = currentArtwork {
            nowPlayingInfo[MPMediaItemPropertyArtwork] = artwork
        }

        MPNowPlayingInfoCenter.default().nowPlayingInfo = nowPlayingInfo

        print("🎵 Alicia Now Playing metadata:")
        print(nowPlayingInfo)
    }

    @objc func seekTo(_ call: CAPPluginCall) {
        guard let player = audioPlayer else {
            call.reject("No audio player initialized.")
            return
        }

        // React sends milliseconds; AVAudioPlayer uses seconds.
        let position = call.getDouble("position") ?? 0
        let target = max(0, min(position / 1000, player.duration))

        player.currentTime = target

        updateNowPlaying(
            title: currentTitle,
            artist: currentArtist,
            album: currentAlbum,
            duration: player.duration
        )

        if player.isPlaying {
            startProgressUpdates()
        }

        notifyPlaybackStateChanged()
        call.resolve()
    }

    @objc func getPlaybackState(_ call: CAPPluginCall) {
        call.resolve(playbackStatePayload())
    }

    private func playbackStatePayload() -> [String: Any] {
        let player = audioPlayer

        return [
            "isPlaying": player?.isPlaying ?? false,
            "uri": currentUri ?? "",
            "position": (player?.currentTime ?? 0) * 1000,
            "duration": (player?.duration ?? 0) * 1000,
            "playbackState": player?.isPlaying == true ? 3 : 2
        ]
    }

    private func notifyPlaybackStateChanged() {
        notifyListeners(
            "playbackStateChanged",
            data: playbackStatePayload()
        )
    }

    private func startProgressUpdates() {
        stopProgressUpdates()

        guard audioPlayer?.isPlaying == true else {
            return
        }

        progressTimer = Timer.scheduledTimer(
            withTimeInterval: 0.5,
            repeats: true
        ) { [weak self] _ in
            guard let self = self,
                let player = self.audioPlayer,
                player.isPlaying else {
                self?.stopProgressUpdates()
                return
            }

            self.notifyPlaybackStateChanged()

            self.updateNowPlaying(
                title: self.currentTitle,
                artist: self.currentArtist,
                album: self.currentAlbum,
                duration: player.duration
            )
        }
    }

    private func stopProgressUpdates() {
        progressTimer?.invalidate()
        progressTimer = nil
    }

    private func configureRemoteCommands() {
        guard !remoteCommandsConfigured else { return }

        let commandCenter = MPRemoteCommandCenter.shared()

        commandCenter.playCommand.isEnabled = true
        commandCenter.pauseCommand.isEnabled = true
        commandCenter.togglePlayPauseCommand.isEnabled = true

        commandCenter.playCommand.addTarget { [weak self] _ in
            guard let self = self, let player = self.audioPlayer else {
                return .commandFailed
            }

            guard player.play() else {
                return .commandFailed
            }

            self.startProgressUpdates()
            self.updateNowPlaying(
                title: self.currentTitle,
                artist: self.currentArtist,
                album: self.currentAlbum,
                duration: player.duration
            )
            self.notifyPlaybackStateChanged()

            return .success
        }

        commandCenter.pauseCommand.addTarget { [weak self] _ in
            guard let self = self, let player = self.audioPlayer else {
                return .commandFailed
            }

            player.pause()
            self.stopProgressUpdates()

            self.updateNowPlaying(
                title: self.currentTitle,
                artist: self.currentArtist,
                album: self.currentAlbum,
                duration: player.duration
            )
            self.notifyPlaybackStateChanged()

            return .success
        }

        commandCenter.togglePlayPauseCommand.addTarget { [weak self] _ in
            guard let self = self, let player = self.audioPlayer else {
                return .commandFailed
            }

            if player.isPlaying {
                player.pause()
                self.stopProgressUpdates()
            } else {
                guard player.play() else {
                    return .commandFailed
                }
                self.startProgressUpdates()
            }

            self.updateNowPlaying(
                title: self.currentTitle,
                artist: self.currentArtist,
                album: self.currentAlbum,
                duration: player.duration
            )
            self.notifyPlaybackStateChanged()

            return .success
        }

        commandCenter.changePlaybackPositionCommand.isEnabled = true

        commandCenter.changePlaybackPositionCommand.addTarget {
            [weak self] event in

            guard
                let self = self,
                let positionEvent = event as? MPChangePlaybackPositionCommandEvent,
                let player = self.audioPlayer
            else {
                return .commandFailed
            }

            let target = max(
                0,
                min(positionEvent.positionTime, player.duration)
            )

            player.currentTime = target

            self.updateNowPlaying(
                title: self.currentTitle,
                artist: self.currentArtist,
                album: self.currentAlbum,
                duration: player.duration
            )

            self.notifyPlaybackStateChanged()

            return .success
        }

        commandCenter.nextTrackCommand.isEnabled = true
        commandCenter.previousTrackCommand.isEnabled = true

        commandCenter.nextTrackCommand.addTarget { [weak self] _ in
            guard let self = self else {
                return .commandFailed
            }

            print("🎵 iOS Remote Next command received")

            DispatchQueue.main.async {
                self.notifyListeners("remoteNextRequested", data: [:])
            }

            return .success
        }

        commandCenter.previousTrackCommand.addTarget { [weak self] _ in
            guard let self = self else {
                return .commandFailed
            }

            print("🎵 iOS Remote Previous command received")

            DispatchQueue.main.async {
                self.notifyListeners("remotePreviousRequested", data: [:])
            }

            return .success
        }

        remoteCommandsConfigured = true
    }
}
