# Trust review • 19 December 2026

## Changes and evidence

- The session gate defers private UI, verifies returning users remotely and resets playback on account changes. Browser storage remains readable by same-origin scripts. A static Pages host cannot issue HTTP-only session cookies. Prefer an isolated brand origin before public rollout.
- Existing SQL owner policies were exercised as two identities with a stubbed auth.uid. Preferences use authenticated grants, owner-only reads and writes, fixed search path and deletion cascade. Profiles, playlists, likes, replay, stale writes and cross-owner rejection are covered in scripts/test-policies.js. Review legacy grants and real RLS with live tokens in staging.
- Removed the old web source resolver and its dependency. The Discord invite requests view/send/connect/speak instead of administrator. Decorative video permissions exclude clipboard and motion sensors.
- React text rendering, username format and upload type/rights gates help at the UI boundary. Treat playlist files, metadata URLs, lyrics and media as untrusted. Require backend validation, limits and allowlists. Verify signed media URLs are never retained in shared playlists, screenshots or logs before enabling an integration.
- npm audit --omit=dev initially reported 1 high and 2 moderate frontend entries, 6 high and 5 moderate backend entries. After dependency changes including Next 15.5.31 and Nest 11 both production audits reported zero. This excludes developer tools, native dependencies and other packages. Test Nest 11 routing, CORS, uploads and authentication against an isolated database before use.
- The scanner checks tracked text for common key formats and service-role JWTs and reports paths only. It does not investigate provider logs, full Git history, compiled clients or every possible credential format. No credential exposure was confirmed by this scan. If any exposure is suspected, revoke privately, audit access, rotate and rebuild.

## Owner decisions required

Confirm the privacy and terms dialogs with counsel. Specify the operator, jurisdiction, retention and backups, minors policy, user data requests and support response process. Verify account removal end to end including any storage and device copies. Keep marketing and OTP senders separate. No advertising analytics added. Hosting, account requests, update checks, metadata, external artwork, lyrics and video can disclose IP, account or query details. Audit each processor and consent before launch.

Restrict API origins to approved clients before enabling the optional backend. Review CSP and referrer policy on the final host, explicit session invalidation across devices, signup enumeration, shipping credentials, edge quotas, rate limits and backup recovery. Withhold uncleared recordings or art. Use sanitized synthetic evidence only.
