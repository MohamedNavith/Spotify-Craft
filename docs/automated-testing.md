# Verification playbook

Use the [setup commands](../README.md). The comprehensive website command is **npm run verify:web**. It builds an isolated Pages export, starts a loopback-only server on port 3160, runs named tests and disposes the server. Stop other listeners on that port before starting. Use a fresh worktree. Never point fixture tests at production. For an existing installation, CHROME_PATH overrides Chromium, BACKGROUND_CHROME selects a standalone system browser and QA_ARTIFACT_DIR selects output.

| Script or job | Coverage and persona |
|---|---|
| lint and scan-secrets | Oxlint error rules, common secret formats and service-role tokens. Check the complete diff separately |
| test-policies | Temporary PostgreSQL, stub identity, owner policies, replay, key merge, version conflict, deletion |
| test-accounts-and-verci-e2e | New, switching, recovering, returning and signing-out users. Simulated OTP, two contexts, retries, fresh install, deletion and Verci |
| test-playwright-live | Despite the legacy filename, local authenticated smoke across five widths, four routes, clear-search and overflow |
| test-release | First visitor, returning user, keyboard and touch, shared playlist URL, entry and playlist at 21 sizes, all player routes, linked paths, queue, local start and transition, eight axe states |
| test-playlists | Heavy playlist and regional catalog user. Local search under provider outage, edit, import, browser reload, offline blob |
| test-player-ux | Frequent skips, keyboard/media commands, duplicate positions, tablet hit testing, signal response to EQ, invalid source, nested dialogs |
| test-background-playback | Multitasking listener. Standalone browser, two synthetic tones, hidden transition and deliberate mute |
| test-mobile-gestures and test-verci-repeat | Small screens, touch stack, overlays, repeat modes, Verci and Lumn |
| test-stress | Slow link, 4× CPU throttling, large text, 500 items and offline/online visibility. Compare two reduced-motion frames for instability. Review before/after manually for design drift |
| backend unit tests | Auth, provider and registry. No live credentials. CI additionally builds Android and Windows |

The matrix uses 320×568, 360×640, 360×800, 375×667, 375×812, 384×854, 390×844, 393×852, 412×915, 430×932, 844×390, 768×1024, 820×1180, 1024×768, 1280×720, 1366×768, 1440×900, 1536×864, 1920×1080, 2560×1440 and 3440×1440. These are viewport simulations. Hardware audio, human comprehension, live discovery, native notifications and cross-device consistency require separate acceptance.

## CI troubleshooting

- [October Pages failure](https://github.com/MohamedNavith/Spotify-Craft/actions/runs/39318428928) reported HTTP Not Found during Setup Pages. Confirm Pages publishing source and authorization. The current workflow publishes gh-pages on main.
- [December Pages failure](https://github.com/MohamedNavith/Spotify-Craft/actions/runs/47480684095) showed a full-screen overlay intercepting Clear catalog search at all five widths. Retain the click assertion and explicitly handle update reminders. PR checks run against the exact base path. Production builds now require nonempty public Auth configuration.
- Supabase migration history was reconciled in [PR 7](https://github.com/MohamedNavith/Spotify-Craft/pull/7). Keep the existing ledger immutable. Supabase Preview is skipped here. Isolated SQL cannot verify the hosted deployment.
- [First candidate](https://github.com/MohamedNavith/Spotify-Craft/actions/runs/50516512862) failed to obtain a DevTools port from the standalone browser. CI now selects the system Chrome for this test without disabling sandboxing or hidden-tab throttling. Browser measurements are serialized to reduce resource contention.

- [Merged candidate](https://github.com/MohamedNavith/Spotify-Craft/actions/runs/50518249135) recorded both tones with the system browser. A separate test timed out while comparing Rock to the first nonzero Flat level. That single startup buffer can contain silence. Measure after the audio clock has advanced at least 250 ms, then use the median of five non-overlapping windows. Keep the same thresholds and reject silent windows. The original run did not retain the baseline level, so the precise trigger for that timeout cannot be established retroactively.

Use the release-browser-qa artifact for viewport PNGs, engine report.json and campaign output. Retention is 14 days. For private debugging use Playwright context tracing around the failing action with synthetic data, inspect locally and discard. Do not publish real session traces.

### Slow-runner reproduction

Two consecutive local repeats of the five-window comparison passed, but a third under concurrent browser load produced valid Flat and Rock windows and then timed out awaiting signal for the final Flat comparison. The old recording lasted only 40 seconds and was already playing during the viewport checks. The run had no end-state telemetry, so source exhaustion was a possibility rather than a confirmed cause. The synthetic recording now spans the five-minute suite deadline. Sampling runs inside the browser and distinguishes a stopped, paused or stalled clock from silent samples. The timer, preview and separately measured four-second hidden-tab transitions retain their original durations.

### December 20 navigation follow-up

The hosted run on bfb8ace passed all three jobs. A separate local WebKit pass reported a failed lazy AppWeb chunk and speculative navigation requests for Local files and Podcasts. Both occurred across two loopback HTTP servers. A Firefox repeat also reported a chunk error. The previous browser code requested a Capacitor Android-only back-button listener and handled synchronous errors only. The follow-up restricts native registration and exit to Android, disposes late subscriptions and preserves browser history and document events. Home shortcuts now fetch their routes on demand. The browser suite keeps the page-error assertion and also checks that Home does not automatically request either destination’s route data. Verify actual taps separately on Android and Safari.
