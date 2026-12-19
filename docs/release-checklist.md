# Monday, 21 December 2026 • owner acceptance

**Start only on approved staging.** Keep the candidate separate from production. Use two disposable mailboxes and a third deletion-only account if needed. Retain a redacted test log with build SHA, browser/device, network, clock, action, expected and observed outcome. Never record codes, session tokens or private inboxes.

## 08:00 • environment and first visit

1. Match the candidate SHA to green checks. Confirm backups, migration ledger, exact staging hostname and Auth allowlist. Review the SQL diff, apply to the disposable project and verify delete-account is available. Configure six-digit OTP sender, expiry and throttling. Build the candidate with staging public values, including the intended Pages prefix. Block if unavailable.
2. In a clean desktop browser visit /Spotify-Craft/playlist/?id=night-signals directly. Confirm no player, cached identity or private content appears. Read Privacy and Terms, then create account A. Time delivery, try one wrong code and one expired code within rate limits, request a replacement after cooldown and verify. Confirm the intended playlist opens.
3. Refresh and reopen the browser. Expect automatic return with a valid session. Sign out, go Back, refresh and open the bookmark in a second tab. No player or personal information may remain.

## 08:30 • isolation and recovery

4. Sign back in as A. Like two originals, create a playlist, add three tracks, reorder, rename, change theme and repeat. In the staging dashboard check owner IDs, positions, profile, two likes and preference keys. Ensure no duplicate live rows after a retry.
5. Sign out and use a fresh browser profile. Sign in as A again, verify order and settings, sign out and register B. Confirm the library and history are distinct. With B's ordinary authenticated session, attempt an owner-filtered read and edit of A's test row. Expect no rows or denial. Never perform this check with an admin credential.
6. Save different music as B. Switch back to A. Check both libraries again on a second device. While A is open twice, rename the same playlist in both sessions. Disconnect one during an edit, then reconnect and refresh. Confirm stale writes do not silently erase newer data, pending edits recover once and unrelated preference keys survive.
7. Exercise Forgot password with real recovery email. Confirm old credentials fail, new credentials work and old codes cannot be replayed. Delete only a designated disposable account using Profile. Verify reauthentication fails, active database rows are gone, device cleanup is complete and A remains unchanged.

## 09:15–17:15 • physical listening

8. Begin with moderate volume. Play Night Signals then licensed tracks on phone and desktop. Test play, pause, seek, rapid next/previous, manual duplicate queue, move, remove, repeat off/one/all, shuffle, mute, volume restore, keyboard, media keys, timer and EQ Flat → Rock → Flat.
9. Open Verci, switch tabs, minimize, lock the device and wait for the next song. Listen before returning to the player. Log the exact time if audio is absent or changes level. Repeat with intentional mute, speakers, wired and Bluetooth output. Check route changes, interruptions and screen rotation.
10. Run eight continuous hours with repeat enabled on one device. Record transitions, freezes, memory and battery hourly. On a second device disconnect Wi-Fi, switch networks, simulate a slow stream, reconnect and expire an authorized test URL. Require a clear error, bounded retry and no duplicate audio.
11. Test keyboard, screen reader, 200% zoom, mobile keyboard, reduced motion, long regional titles, upload and offline permissions. Ask independent testers to start a song and reorder the queue with no instructions. Record only consented, anonymous task outcomes.

## 17:30 • decision

Reconcile every failure, provider clearance, privacy approval, performance budget and feedback item. Any data leak, silent transition, unavailable core path or unresolved high risk means hold. Retest fixes on the same build. Record reviewer, date, SHA and decision. Only the repository owner may approve merge, release, deployment or publication.
