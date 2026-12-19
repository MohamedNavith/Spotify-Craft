# Web audit and visual evidence

Public entry on main compared to the branch with test account configuration, using Chromium. These are different states by design. The authenticated player is shown separately.

| Before | After |
|---|---|
| ![Desktop player open to guests](evidence/before-1440x900.webp) | ![Desktop entry with artwork and login](evidence/after-1440x900.webp) |
| ![Mobile guest home](evidence/before-393x852.webp) | ![Mobile login](evidence/after-393x852.webp) |

![Signed-in playlist](evidence/playlist.webp)

## Findings and retest paths

| Severity and reproduction | Expected result and action | Evidence |
|---|---|---|
| Critical product requirement. Open a playlist URL as a guest | Hold the path, authenticate, then open that playlist. Gate now wraps all routes | Above, gateway captures and test-release |
| High. Add to a playlist on a clean SQL install | Accept once even on retry. Owner was missing from conflict target | SQL 42P10 reproduced, test-policies. No meaningful screenshot for SQL |
| High. Leave Verci in background through track change | Measure actual signal and respect mute. Replaced muted-only check | [Signal measurements](audio-quality-audit.md) |
| High. Select a catalog result without an authorized recording | Make availability clear. Removed old resolver, label metadata and offer playable originals. Full catalog remains a release decision | Playlist controls, test-playlists |
| Medium. Use homepage filters or choose older chart shelves | Functional shortcuts and explicit collections. Replaced inert controls and unsupported chart labels | Artifact 393-home and 1440-home |
| Medium. Reorder two upcoming songs on a phone | Keep current track and enable explicit move and remove. Preserve duplicate positions | Queue in [campaign frame 5](../marketing/promotional-assets/sequence.webp), test-release and test-player-ux |
| Serious accessibility. Inspect playlist and queue names | Match spoken and visible labels. Move numbers outside the button and use actual content | Eight axe scans, including playlist and queue |
| Medium. Scroll 500 editable tracks under load | Limit initial rows and progressively reveal the rest without shortening playback | test-stress, 75 rows per batch |
| Medium. Open login in landscape with a small keyboard | Retain scrolling, wordmark, focus and visible controls | gateway-844x390. Physical keyboards and safe areas still need review |

The original responsive smoke timed out, and the original account harness used a root redirect incompatible with the Pages prefix. Reproductions in the new harness use a local static export. Failed frames and logs are diagnostic only. The repository holds small representative images. Full browser evidence is in the Actions artifact. No claim of exhaustive manual inspection of every menu, screen reader or device.
