# Tool inventory • 19 December 2026

Six separate checkouts in a sibling Wavelength-Tools directory on the Linux worker. The requested Windows drive was unavailable. Last commit dates indicate recent activity, not endorsement. Inspected docs, licensing and available dependency/install declarations. External instructions were treated as research. No external checkout was executed as an agent, vendored or given service credentials.

| Repository and exact checkout | Commit date · licence | Practical use |
|---|---|---|
| [app-store-compliance](https://github.com/mjmirza/app-store-compliance/commit/ad37ccff08d6aeb3d0eb7eeb8ab4e8145412eade) | Dec 4 · OpenRoots Agent License 2.3 | Read-only review of account deletion, privacy and listing evidence for future stores |
| [Sellbird](https://github.com/ethanplusai/sellbird/commit/b9787e43dd06f75fb000b42aab8cd611fd93abb4) | Dec 11 · AGPL-3.0 | Manual problem qualification, consent and follow-up stages only |
| [mobile-agent-testers](https://github.com/pierridotite/mobile-agent-testers/commit/a05e8291b26814a12149020a64dba92467822c23) | Dec 19 · MIT | Lifecycle, interruption and device/persona scenarios |
| [web-agent-testers](https://github.com/pierridotite/web-agent-testers/commit/af8259752a2d8677729275ee9f6a389a05f626a5) | Dec 19 · MIT | Break tasks into paths, vary viewport and retain evidence per failure |
| [Playwright](https://github.com/microsoft/playwright/commit/e9e9edc4517c0c26113861c59b1a0708f7998671) | Dec 18 · Apache-2.0 | Browser contexts, route fixtures, device sizes and video |
| [axe-core](https://github.com/dequelabs/axe-core/commit/a2d21d2becd4d3c6fe391b5b54f48b71119e744d) | Dec 17 · MPL-2.0 | WCAG scans grouped by route, impact and target |

The runners use registry packages from package-lock.json, independent of those checkouts. Playwright Core 1.65.1, axe-core 4.14.1, Oxlint and ElectricSQL PGlite are reproducible through npm ci. SQL runs in a temporary PostgreSQL engine. Use an isolated runner for browser downloads. FFmpeg is an external command for campaign encoding. Lighthouse provides a separate lab profile. Preserve third-party notices on distribution.

Review-only leads include [eqMac](https://github.com/bitgapp/eqMac) for desktop effects and [Ampache](https://github.com/ampache/ampache) for personal libraries. No runtime audio framework was needed for native browser playback. Additional video-derived repositories are unknown.
