# Wavelength

A web music player with a personal library, local file playback and a queue you can edit. The web update is live. **Public campaign and further releases remain on hold**. [Review evidence and open gates](docs/final-report.md) before shipping.

[Existing website](https://mohamednavith.github.io/Spotify-Craft/) · [Published v4.0.0 builds](https://github.com/MohamedNavith/Spotify-Craft/releases/tag/v4.0.0) · [Engineering guide](AGENTS.md)

The branch requires a verified Supabase session. Open **Night Signals** to try three original recordings, or choose **Local files** for your own audio. The catalog includes metadata-only listings. Streaming, download rights, lyrics and quality vary by provider. Browser storage is device-specific. The independent Android, Windows and bot projects have separate capabilities.

## Start locally

Use Node 22 or newer. From the repository root run the following.

```sh
npm ci
npm --prefix frontend ci
npm --prefix backend ci
(cd backend && npx prisma generate && npm test && npm run build)
npx playwright-core install --with-deps chromium firefox webkit
npm run verify:web
npm run capture:launch
```

Verification targets Linux with Bash, Python 3, curl and GNU timeout. Install FFmpeg with ffprobe and libx264 for the campaign. This builds a local Pages export with an invalid test endpoint. Playwright intercepts test traffic in the browser. Artifacts are in qa-artifacts. The test build must never be published.

For interactive development set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in an ignored frontend/.env.local for an authorized disposable project. Apply the reviewed Supabase migrations there and configure OTP and deletion as described in [account setup](docs/authentication-and-sync.md). Leave NEXT_PUBLIC_BASE_PATH empty for localhost or use /Spotify-Craft for a Pages export. Set NEXT_PUBLIC_JAMENDO_CLIENT_ID or NEXT_PUBLIC_API_URL only for authorized catalogs. No privileged keys belong in this file.

Run `npm run dev:frontend` and open http://localhost:3001/. For a real export use `NEXT_PUBLIC_BASE_PATH=/Spotify-Craft npm run build:frontend` with public configuration. The optional backend needs its own database and distinct JWT secrets. See .env.example. The static player can run without it.

## Player shortcuts

Use Space to toggle playback, Ctrl+Right or Ctrl+Left to change tracks, M to mute and / for search. Explore [testing](docs/automated-testing.md), [audio limits](docs/audio-quality-audit.md) and the [release checklist](docs/release-checklist.md).

## Credits

The existing project identifies its software licence as MIT. Individual packages may have different terms. Check distribution rights separately for artwork, recordings and metadata. Retain the [artist photograph credits](frontend/public/artists/CREDITS.txt).
