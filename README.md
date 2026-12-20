# Wavelength 🎧

> Wavelength is a music player for the web, Android, and Windows, with a companion Discord music bot.

[![Live Web Player](https://img.shields.io/badge/Web_Player-Live_on_GitHub_Pages-1ed760.svg)](https://mohamednavith.github.io/Spotify-Craft/)
[![Discord Bot](https://img.shields.io/badge/Discord_Bot-Add_to_Server-5865F2.svg)](https://discord.com/oauth2/authorize?client_id=1563521762656780299&permissions=8&scope=bot%20applications.commands)
[![Android APK](https://img.shields.io/badge/Android_APK-v4.0.0_Releases-3DDC84.svg)](https://github.com/MohamedNavith/Spotify-Craft/releases/tag/v4.0.0)
[![Windows PC](https://img.shields.io/badge/Windows_App-v4.0.0_Releases-0078D6.svg)](https://github.com/MohamedNavith/Spotify-Craft/releases/tag/v4.0.0)

---

## ⚡ Quick Access & 1-Click Downloads

| Platform | Type | Description | Instant Link |
| :--- | :--- | :--- | :--- |
| **🌐 Web Player** | Browser App | Music search, a personal library and an editable queue. | [▶️ **Launch Web Player**](https://mohamednavith.github.io/Spotify-Craft/) |
| **🤖 Discord Bot** | Bot Service | Voice playback, DSP filters and supported music links. | [➕ **Add Bot to Discord**](https://discord.com/oauth2/authorize?client_id=1563521762656780299&permissions=8&scope=bot%20applications.commands) |
| **📱 Android APK** | Mobile App | Offline download safeguards, optional in-app island, gestures and native media controls. | [⬇️ **Android release**](https://github.com/MohamedNavith/Spotify-Craft/releases/tag/v4.0.0) |
| **💻 Windows PC (Portable EXE)** | Desktop App | Single-file Windows player with media key shortcuts. | [⬇️ **Windows release**](https://github.com/MohamedNavith/Spotify-Craft/releases/tag/v4.0.0) |

---

## Interface gallery

![Wavelength desktop web player with personalized mixes and the library sidebar](docs/screenshots/01_desktop_home.png)

| Artist discovery | Song and playlist search |
| --- | --- |
| ![Popular artists with credited performer photographs](docs/screenshots/desktop-artists.png) | ![Searching for Bruno returns tracks and playlists](docs/screenshots/03_desktop_search.png) |

| Mobile home | Playlist detail |
| --- | --- |
| <img src="docs/screenshots/05_mobile_home.png" width="270" alt="Home shortcuts and daily mixes on a phone"> | <img src="docs/screenshots/mobile-playlist.png" width="270" alt="Today's Top Hits with its track order, play button and save action"> |

**Windows app** · Song results for a three-letter search in the released Windows player.

![The Windows app showing songs that match ari](docs/screenshots/windows-search.png)

**Android APK** · The current debug build running on an Android 14 emulator.

| Artist preferences | Saved playlist |
| --- | --- |
| <img src="docs/screenshots/android-settings.png" width="270" alt="Android artist picker showing performer portraits and corner selection badges"> | <img src="docs/screenshots/android-playlist.png" width="270" alt="An editable playlist open inside the Android app"> |

## Latest web interface

![Updated Wavelength desktop interface](docs/evidence/after-1440x900.webp)

| Mobile interface | Playlist detail |
| --- | --- |
| <img src="docs/evidence/after-393x852.webp" width="270" alt="Updated Wavelength mobile interface"> | ![Updated web playlist view](docs/evidence/playlist.webp) |

| Mini player | Play queue |
| --- | --- |
| ![Updated mini player](docs/screenshots/player-mini-after.png) | ![Updated queue](docs/screenshots/player-queue-after.png) |

The gallery includes earlier Android, Windows and web captures. The latest web update adds email verification and account recovery, synced likes and playlists, a redesigned listening home, editable queues and clearer playback errors. See the [web changelog](docs/changelog.md) for platform and release details.

## Finding and saving playlists

Search accepts partial song, artist and playlist names. Type `chi` for Chill Waves & Lo-Fi or `bol` for Bollywood collections. Use the **Playlists** filter for saved playlists, curated mixes and public Jamendo results. A playlist opens with its track list and a play button. **Save a copy to library** makes a collection editable in your library. Signed-in listeners can recover synced likes and playlists on another device.

Choose **Create Playlist** in the library to build your own. **Sync Spotify** accepts supported public links, Spotify playlist JSON exports, and song-and-artist CSV or text files. For a JSON file containing multiple playlists, choose the one you want to save. The import preview shows how many songs matched.

## Playback quality

Settings lets you select a preferred audio quality. The stream supplied by the provider, the output device, and the operating system determine what you hear. A quality selection alone does not verify the codec, sample rate, or bit-perfect output.

### 📱 Legacy Capacitor gesture implementation (v2.0.0; not the current native Android app)
- **Back Button & Hierarchical Modal Dismissal**: Integrated `@capacitor/app` native listener. Pressing back dismisses active sheets (Now Playing, Lyrics, Quality Modal, Queue, Equalizer), navigates back through previously viewed tabs (`router.back()`), and requires a confirmed double-press on root Home to exit the app.
- **Deck Swipe & Isolated Scrubber**: Horizontal track skipping is scoped strictly to the central album artwork deck, eliminating conflicts with timeline seeking and volume sliders.
- **Pull-Down Sheet Collapse**: Natural downward drag gesture from the top bar smoothly minimizes full-screen player back to floating mini player.
- **Instant Haptic Touch Feedback**: Integrated micro-vibrations for all interactive player controls.

### 🤖 Enterprise Discord Music Bot (`Wavelength#9248`)
- **Discord voice playback**: 48kHz stereo via native `libopus` with Discord DAVE E2EE protocol support.
- **Hardware-Level DSP Audio Suite**:
  - `!bass` — Punchy sub-bass boost (Low / Med / High)
  - `!8d` — Dynamic 360-degree rotating binaural spatial audio
  - `!nightcore` — Accelerated pitch and tempo boost
  - `!vaporwave` — Slowed + reverb aesthetic soundscape
  - `!karaoke` — Center-channel vocal reduction
- **Universal Link Support**: Paste any Spotify track, playlist, album, or YouTube link directly.
- **Dedicated Request Channels (`/setup`)**: Automatically creates an interactive song request channel like Hydra/Rythm with persistent playback controls.
- **Custom Multi-Prefix Engine**: Default `!` (e.g. `!play`, `!skip`, `!volume`), fully customizable with `!prefix <symbol>`.

---

## 📄 License & Terms

The project identifies its software license as MIT. The artist photographs have individual source and license credits. [Artist photo credits](frontend/public/artists/CREDITS.txt)
