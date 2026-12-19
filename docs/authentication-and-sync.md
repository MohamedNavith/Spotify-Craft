# Identity and library boundaries

**Partially Verified** in isolated environments. Static exports make client assets public. The session gate controls the UI. Supabase authorization and owner policies enforce access to account data.

## How it works

Opening a protected path mounts no player until a valid session is restored. The client checks the cached session with Auth, matches the ID and hydrates account state. Bookmark query strings stay on the original path. Login and registration aliases return to the root. A new registration must complete verification unless Auth returns a confirmed session. OTP forms support sign-up, recovery, back and resend. The UI uses six digits, ten minutes, a 60-second resend delay and five attempts. These are client limits. Check actual Auth and SMTP limits separately.

A UID selects playlist and like caches, settings, pending work and IndexedDB. A generation guard rejects obsolete hydration. Sign-out resets the player, EQ and Media Session and clears the active library. Device-scoped copies may remain. A failed server sign-out also tries to remove persisted local tokens. Offline local deletion cannot revoke a token on another device.

| Data | Authority and recovery |
|---|---|
| Profile, likes, playlists and item positions | Existing Supabase tables and invoker mutations. Explicit guest import, stable mutation IDs, retryable outbox. Verify simultaneous changes on staging |
| Theme, favourite artists, requested quality, repeat, canvas, island, mode and lyric offset | Owner-scoped preference cache and listener_preferences JSON patch. Disjoint keys merge. A later accepted change to the same key wins. Restore on account hydration. No promise of instantaneous device handoff |
| Playback volume, mute, listening history, local audio, downloaded files | Per-device storage. History limited to 50 selections and excludes persisted blob URLs. Clear browser data on shared systems |
| Account deletion | Existing delete-account endpoint checks the bearer identity. Service key stays in the function. SQL cascade and browser cleanup are distinct tests |

## Safe setup and verification

1. Use an approved disposable project. Compare the migration ledger to main and [history repair](https://github.com/MohamedNavith/Spotify-Craft/pull/7). Never edit or replay an already applied migration. Inspect 20261219170000 before applying it in staging.
2. Enable confirmed email, configure signup and recovery templates to include the six-digit token, restrict URLs to approved origins and the Pages path. Check sender alignment, quotas, cooldown, rate limits, expiry, abuse controls and bounce handling. Configure deletion server-side.
3. Supply only the public URL and publishable/anon key to the browser. No service-role access. Confirm a missing configuration keeps the player closed.
4. Run node scripts/test-policies.js. The original add mutation raised 42P10 because its conflict columns missed owner_id. The migration matches the partial unique index. The new invoker preference patch uses RLS and bounds the JSON object at 16 KiB.
5. Run the [real A/B protocol](release-checklist.md) before deployment. Local HTTP fixtures do not verify mail delivery, deployed policies, server configuration or real persistence.
