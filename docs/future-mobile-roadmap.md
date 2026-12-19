# Native follow-up • Deferred

Web acceptance comes first. Existing Android and Windows build checks do not verify a signed installation. The supplied APK was not installed or inspected. No native redesign or iOS implementation is included.

## Store readiness

- Confirm ownership of package and bundle IDs, signing, version monotonicity, age and content rating, regional rights, support URL, store metadata, honest screenshots and working review credentials. Remove unavailable claims.
- Inventory processors, collection, retention, deletion, export and backups. Match actual behaviour to Apple privacy disclosures and Google Play Data safety. Provide accessible privacy, terms and in-app deletion plus the required web path. Confirm licensing for recordings, artwork, video and lyrics.
- Request only necessary audio, notification, background and local file access with contextual explanations. Test denied and revoked permissions. Avoid scanning unrelated device files. Verify transport protection, secure credentials and deep-link validation.
- Android checks include media foreground service, audio focus, notification controls, Doze, Bluetooth, offline storage, reinstall and OEM battery savers. iOS checks include AVAudioSession interruptions, Now Playing, route change, silent mode, background audio entitlement, Dynamic Type, VoiceOver and Universal Links.
- Recheck [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/) and [Google Play policy](https://play.google.com/about/developer-content-policy/) at submission. Store approval is external.

## Weekly device procedure

Pin build SHA, OS and device. Start from a fresh profile and a separately upgraded profile. Rotate first-use, power-listener, regional and accessibility personas. Test phone and tablet, 2G-like latency and airplane mode, suspend, lock, calls and paired output. Inspect sanitized native crashes, memory and battery. Reproduce on a second device, rank by impact, fix and repeat. Archive only redacted evidence. Owner approval is required for any distribution.
