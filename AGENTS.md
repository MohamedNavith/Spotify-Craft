# Wavelength engineering guide

> All public-facing product communications must use the Wavelength brand. Marketing emails, screenshots, videos, social posts, captions, promotional messages, support communications and campaign materials must avoid personal names, personal signatures and personal branding. Use Wavelength or Team Wavelength wherever appropriate.

Keep required legal notices, artist attribution, copyright and licence credits. Use a verified Wavelength destination for campaigns. Keep creator identities separate from the brand.

## Mission and audience

Help people play authorized recordings quickly, arrange a queue they can trust and return to a private library. Design for everyday listeners, students, regional music discovery, people with assistive technology and long desktop sessions. No inserted advertising or tracking. Favour a predictable next song over an extra feature.

## Architecture and development

- frontend/src/app uses Next App Router with static export and trailing slashes. SessionGate controls the shell. components owns player, dialogs and Verci. stores owns auth and playback. lib owns provider adapters, preferences and offline storage.
- supabase/migrations and functions are the account authority. backend is an optional Nest API, separate from Supabase identity. desktop loads the web player. mobile_flutter and discord-bot have their own lifecycles.
- Use Node 22+, npm ci at root and in frontend and backend. Run npx prisma generate in backend. See README for public configuration. npm run dev:frontend serves port 3001. npm run dev:backend requires a disposable database and distinct signing secrets. Never run schema push against shared data.
- Install browser binaries with npx playwright-core install --with-deps chromium firefox webkit. On Linux with Python 3, curl, FFmpeg and coreutils run npm run verify:web. Also run npm test and npm run build in backend. Use npm run capture:launch after verification for brand-only demos. Keep generated evidence out of Git.

## Design, motion and accessibility

Use the tokens in globals.css, quiet surfaces, high-contrast mint actions and artwork as the focal point. Preserve visible titles and focus on narrow screens. Use native controls with visible labels, names matching text and state beyond colour. Trap modal focus, support Escape and restore focus. Provide retry, empty, offline and disabled states. Avoid hover-only actions. Announce errors without moving the form.
Target WCAG 2.2 AA, 4.5:1 text and 3:1 large text and controls. Aim for 44px targets. Prefer short opacity or transform transitions. Respect reduced motion, pause unseen decoration, release timers, listeners and object URLs. Never animate layout during text entry.
Test all sizes in scripts/test-release.js (320 through 3440), keyboard, 200% zoom, large text, touch, portrait, landscape, safe areas and screen readers. Use Chromium, Firefox and WebKit plus real Safari and Android Chrome before launch.

## Sound and reliability

Only resolve the requested recording, with permission. Respect stream, download and regional restrictions. Never substitute a preview, infer quality from an extension or advertise a requested bitrate as delivered. Preserve the direct source. Use flat unity gain by default, reserve EQ headroom, check bypass, clipping and decoder compatibility. Do not run competing audio engines or route opaque streams through Web Audio.
Maintain one player across navigation. Cancel stale lookups. Test next, previous, seek, volume, intentional mute, repeat, duplicate queue positions, edits, failed source, reconnect, media keys and timer. Measure actual nonzero signal on the next hidden track. Recheck a minimized window, headphones and eight hours on hardware. A changing timer cannot establish audibility.

## Authentication, privacy and Supabase

Fail closed without valid configuration. Restore a verified session before mounting account UI. Preserve internal deep links. Clear previous owner state and stop audio on logout or switch. Scope caches, queued writes and asynchronous responses by user. Keep guest import explicit. Test two users across clean contexts, expired codes, recovery, interrupted writes, duplicate retries and deletion.
Every new user table needs RLS, USING and WITH CHECK, least grants and owner-aware constraints. Prefer invoker RPCs with fixed search_path. Never rewrite applied migrations. Verify history against staging and test anonymous denial, A/B cross-writes and cascade cleanup. Use public client configuration only. Keep admin and SMTP keys in server secrets. Never log OTPs, credentials, signed URLs, personal listening data or private messages. Redact traces. Use synthetic data. Rotate suspected disclosures privately.

## Performance and mandatory regression checks

Establish a Playwright baseline on a clean export and capture affected routes before edits. Run lint, types, production export, backend tests, SQL tests, browser suites, axe, link checks and visual review after. Verify /Spotify-Craft/ assets, deep refresh and auth return. Budget LCP ≤2.5s, INP ≤200ms, CLS ≤0.1, Lighthouse performance ≥90 and accessibility ≥95. Separate lab tests from field percentiles. Investigate bundle growth, large libraries, slow networks and competing requests. Require zero critical accessibility failures, broken internal links, overlaps, unhandled errors and unexpected controlled interruptions. Document any gap as a hold.

## Research and growth

Use public interfaces, licensed documentation and recent first-hand reports. Record URL, date, problem, independent counts, uncertainty, priority and verification. Use the keywords in marketing, refresh community rules before participation and seek moderator approval where needed. Never scrape contact lists, impersonate listeners, purchase engagement or send unsolicited bulk messages. Keep consent and opt-outs private. Publishing and outreach require specific approval.

## Git and release definition of done

Inspect status, instructions, origin, main, releases and pending PRs. Preserve collaborators' edits. Work on a dedicated branch and never force-push. Review the complete diff, licenses, migration compatibility and evidence. Open a PR with reproducible steps, before/after and explicit limitations. Monitor Actions. Never substitute skipped checks for passes. No merge, production data changes, deployment, store submission or release without owner approval. Done means verified account isolation, reliable playback, usable responsive UI, resolved high risks, truthful copy, accepted device and service checks, rollback plan and signed release decision. Update this guide when changing the contract.
