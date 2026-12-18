# Player UI and playback audit

Reviewed against `4dca1d3`. The changes cover the Next.js player, its responsive views and the Electron bridge. The highest-impact failures blocked queue selection on phones and covered playback buttons on smaller laptops.

## What changed on a 320 × 568 screen

The same test playlist is playing in both columns. The first row shows the header. The second shows what happens after expanding the player and tapping Queue.

| Before | After |
| --- | --- |
| ![The floating player covers the site title and part of Log In](screenshots/player-mini-before.png) | ![The floating player has its own space above the header](screenshots/player-mini-after.png) |
| ![The expanded player stays on top and hides the queue](screenshots/player-queue-before.png) | ![The current song and both upcoming tracks are visible and selectable](screenshots/player-queue-after.png) |

## Findings and fixes

High priority means an action was blocked, played the wrong song or left playback in the wrong state. Medium covers misleading feedback, accessibility, navigation and recovery. Some issues were identified by inspecting event handlers, hardcoded data and audio routing. The verification section distinguishes those findings from browser and device tests.

| Priority | How to reproduce or locate the problem | Fix |
| --- | --- | --- |
| High | Expand a song on a phone and open Queue. The player stays in front of the queue. | Use native modal dialogs above the player. Restore focus to the opener when a dialog closes. |
| High | Add one track to an empty queue before starting playback. The first entry is treated as already playing. | Use a separate initial position. Play starts at the first entry. On a phone the first addition opens the queue so playback is reachable. |
| High | Put the same song in positions one and three, then choose the third entry. Selection can jump to the first match. | Preserve the selected position and give repeated rows distinct keys. |
| High | At 1,105 px wide, try Next, Forward 10s and Repeat. Right-side controls intercept the clicks. | Reflow the toolbar by width. Place the tablet Now Playing panel inside the available space with a reachable Close button. |
| High | Play a corrupt file or switch songs while a previous audio request is pending. Playback can appear active after failure or a late result can replace the selection. | Ignore stale results, limit automatic recovery, show an error and provide a retry path. Keep local sources out of remote lookup. |
| High | Select different songs on the sample album when full audio is unavailable. Five tracks share one fallback clip. | Remove the shared fallback. Resolve each track or report unavailable audio. Label the shared podcast demo and remove fake resume progress. |
| High | Send desktop media commands from Electron. The renderer had no listener. | Forward play/pause, previous and next through a preload subscription and clean it up on unmount. |
| Medium | Play on a small phone, browse a narrow track grid or open the expanded view. Floating controls overlap navigation and menu content can extend beyond the viewport. | Reserve header space, hide the floating player in the expanded view, constrain menus and allow scrolling on short screens. Make repeat and download actions reachable. |
| Medium | Press Escape in search suggestions or a nested quality warning. Navigation or the underlying dialog can also be triggered. | Let the active control handle Escape once. Keep focus inside dialogs and return it on dismissal. |
| Medium | Reload Recently Played with saved entries. React reports a mismatch between static markup and browser state. Local file links also expire after a reload. | Read preferences, likes and history after mount. Filter invalid entries and temporary object URLs out of stored history. |
| Medium | Turn on preview mode and play past 30 seconds. The old toggle only changed the display. | Persist preview mode, limit the timeline and seeking, and apply queue and repeat behavior at the cutoff. |
| Medium | Change equalizer gains or compression and inspect the playback path. No audio filters were connected. | Connect ten Web Audio filters and a compressor for supported sources. Disable effects on remote streams to avoid cross-origin silence. Remove the inactive crossfade control. |
| Medium | Open quality settings or artist details. The UI claims verified hardware, specific formats or audience figures without supporting data. | Share a preference picker between Settings and the player. Identify requested quality, remove unverified claims and show when stream details are unavailable. |
| Medium | Choose local audio, then choose another file. Encoding controls do nothing and previous rights confirmation can carry over. | Explain session-only original-file playback, remove unused encoding options, validate fields and reset confirmation for each file. |
| Medium | Share from a subdirectory deployment or deny clipboard permission. Links can point outside the app or a failed copy can look successful. | Respect the deployment path, share a title search, show a selectable fallback link and respect cancellation. Remove fabricated lyrics from share cards. |
| Medium | Enter a custom favorite artist, try a different capitalization and then try removing the artist. | Display saved custom artists, prevent case-insensitive duplicates and provide removal controls. |
| Medium | Inspect visible labels against accessible names on album, podcast, navigation and settings controls. | Align visible and accessible names, label icon actions, expose selected states and improve light-theme readability. |

## Verification

- Inspected the route components, playback store, audio element, desktop preload and interaction handlers. Built production static exports at the root and under `/Spotify-Craft/`.
- Reviewed all 13 routes at 320, 768 and 1,440 px in Chromium. The routes were home, search, library, settings, history, login, register, jam, podcasts, wrapped, upload, album and playlist. Checked the viewport bounds of page regions and controls. The repeat scan found no overflows in those 39 route and viewport combinations.
- Ran axe-core with WCAG 2.0 and 2.1 A and AA tags on each initial page at 320 and 1,440 px. No violations were reported in those 26 scans after fixes. Dynamic dialogs and keyboard behavior were tested separately. Automated checks cannot establish full accessibility compliance.
- Used generated WAV audio, a duplicate-track playlist, a corrupt file and a blocked clipboard. Checked click targets with the browser's actual hit testing at 768, 1,024, 1,101, 1,200, 1,280, 1,440, 1,600 and 1,920 px. Also retested the original 1,105 px failure.
- Passed browser checks for playlists, JSON import, offline playback, repeat, mobile navigation, dialog focus, preview cutoff, audio failure recovery and background playback with volume and mute preserved. Account, OTP, library sync, conflict handling, account isolation and Verci checks used a local mock service.
- Passed the headless Linux Electron playback and media-command test, the backend build and 12 tests, the Discord bot build, Flutter analysis and 24 Flutter tests. No changes to those backend, bot or Flutter sources were necessary for the fixes above.

## How to repeat the browser tests

Install the repository, frontend and desktop dependencies using their lockfiles. From the repository root, build and serve the export.

```sh
npm run build:frontend
python3 -m http.server 3001 --bind 127.0.0.1 --directory frontend/out
```

In a second terminal, set the browser path for your machine. The account and Electron suites use their own local test environments.

```sh
export CHROME_PATH=/usr/bin/chromium
export WAVELENGTH_URL=http://127.0.0.1:3001/
node scripts/test-player-ux.js
node scripts/test-playlists.js
node scripts/test-mobile-gestures.js
node scripts/test-verci-repeat.js
node scripts/test-background-playback.js
node scripts/test-accounts-and-verci-e2e.js
node scripts/test-desktop-playback.js
```

## Remaining limits

- Chromium mobile sizes simulate the responsive web player. Physical Android gestures, Bluetooth routing, Windows global key registration and signed installer behavior need device checks. The separate Flutter client was covered by its existing analyzer and tests. Legacy mobile clients were outside the interactive review.
- Live provider availability, live authentication and Discord delivery were not exercised. A shared link opens a search and does not guarantee a particular recording. Podcast entries still use a clearly labeled shared sample.
- Equalizer support requires Web Audio and a local, downloaded or same-origin source. No encoding or crossfade engine was added. A quality selection is a preference and cannot verify what reaches a listener's hardware.
