# Audio evidence and provider boundaries

**Partially Verified.** A user selection identifies the recording. A direct original or permitted local URL can start immediately. Otherwise an authorized provider must resolve the same ID. Requests are cancellable and a late result cannot replace a newer request. The engine keeps one music element, stops an old element on a source class change, and starts decorative video muted. A failed remote source gets a bounded refresh or reconnect path. Errors offer a retry instead of claiming playback.

## Sources

| Source | Allowed path in this build | Release gate |
|---|---|---|
| Night Signals | Three original synthetic stereo recordings, original artwork, MP3 encoded at 160 kb/s. Podcast sample explicitly plays the same original | Verify distribution and final metadata. FFmpeg inspection is source evidence only |
| Local file and offline blob | Listener-selected media, rights declaration and browser decoder. Device storage for permitted downloads | Do not promise uploads, device migration or universal offline launch |
| [Jamendo](https://developer.jamendo.com/v3.0) | Configured client only. Request mp31, mp32 or FLAC when available. Honor per-track download rights | Verify client agreement, commercial restrictions, attribution and actual responses |
| Optional API | Same-ID HTTPS source only. Reject protected, premium-only or embed responses | Establish a licensed catalog, token expiry and regional rules before enabling |
| [Apple Search](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/) and imported playlist metadata | Discovery references only. No conversion of promo clips into full-track playback. Catalog-only cards and playlist entries explain availability | Clear artwork, attribution, link/badge, caching and territory rules or remove affected content before launch |
| Video, lyrics and sharing | Separate embedded video, lyrics when available and search links. No download rights inferred | Confirm YouTube, LRCLIB, other provider terms and lyrics rights. Desktop, native and bot distribution require independent clearance |

The previous web resolver was removed. There is no equivalent guarantee of mainstream catalog playback. A quality setting requests an encoding. It cannot establish bitrate, losslessness, output sample rate, DAC behaviour or improvement through upsampling.

## Connecting the web catalog

For a Jamendo-only rollout, set the GitHub Actions repository variable `JAMENDO_CLIENT_ID` to the public client ID registered for this application. GitHub Pages builds it into the frontend. This route requires no separate API deployment.

For a managed catalog, deploy an authorized API over HTTPS and set the repository variable `API_URL` to its public base URL. Confirm that the Pages origin can call `/api/search` and `/api/tracks/:id/playback`. Playback responses must identify the same track and return a permitted HTTPS audio source. Use server-side credentials only on the API host.

After changing repository variables, run the Pages deployment workflow again. Test a provider track in the deployed web player and confirm the audio plays for at least ten seconds. Check a mainstream catalog entry separately so a metadata result or a community upload cannot be mistaken for the licensed recording.

## Reproduction and measurement

- On baseline the hidden-tab harness muted browser output. That could validate timing but could not establish signal. A historical loss of physical output was not independently reproduced.
- In test-background-playback.js start synthetic 440 Hz then 660 Hz WAVs, activate Verci and bring a second tab forward. The second recording must progress with document hidden. Analyser measurements from a local run gave 430.66 and 667.53 Hz FFT bins, RMS 0.1023 and 0.1025. Element volume stayed 0.79. Intentional mute also persisted and unmute restored volume.
- In test-player-ux.js tap the real Web Audio output graph with a non-routing analyser. A 440 Hz fixture measured Flat 0.10347, Rock 0.04258, Flat 0.10304 RMS. Boosted bands reserve preamp headroom. Flat bypasses compression when compressor is off. This is a single-frequency regression, not proof of no clipping across all music.
- Browser suites exercise pause/resume, previous, next, duplicate positions, queue edits, repeat modes, media commands, preview cutoff, local failure and offline blob playback. Verify hardware keys, seek, shuffle distribution, fast skips, minimization, connection loss and URL expiry against the actual release provider.

Before any uninterrupted-playback claim, record a physical loopback or supervised listener observation through the transition, compare levels with EQ bypassed, test speaker and Bluetooth changes and complete the [eight-hour run](release-checklist.md).
