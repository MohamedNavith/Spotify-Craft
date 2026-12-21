# December 16 Wavelength configuration audit

The December 16 baseline was [4dca1d3](https://github.com/MohamedNavith/Spotify-Craft/commit/4dca1d30a1c6800e47ac5f0d6ee98a08800b772e). PR #8 changed source selection in [b4f1ce2](https://github.com/MohamedNavith/Spotify-Craft/commit/b4f1ce29694954ed8c467ea34f92242ab2d316df) and reached main through [c1fd490](https://github.com/MohamedNavith/Spotify-Craft/commit/c1fd490ae6d2bc6fe26a173134538cea67175b77).

| Item | December 16 evidence | Later change |
| --- | --- | --- |
| Jamendo | The Pages build had an empty catalog variable. Frontend search and playlist code used a public development fallback. | PR #8 removed the built-in fallback. The [December 21 rebuild](https://github.com/MohamedNavith/Spotify-Craft/actions/runs/50773863393) used an application client ID through the repository variable. |
| Optional catalog API | The frontend read `NEXT_PUBLIC_API_URL`. The Pages workflow did not inject it. Local development used a loopback address. | [PR #10](https://github.com/MohamedNavith/Spotify-Craft/pull/10) wired the public URL. The historical audit found no evidence of a December 16 production API URL. |
| Apple discovery | Public search returned metadata and could supply promotional previews. | PR #8 made these entries metadata-only. An earlier album change removed duplicate fallback audio assigned to several recordings. |
| Legacy playback resolver | The December 16 frontend had a separate resolver. | PR #8 removed it. Current full-track coverage depends on supported providers. |
| Session and local storage | Existing browser data used legacy storage keys. | PR #8 moved several keys to account-scoped storage. A legacy copy may still exist in the original browser profile. |

## Deployment configuration

| Repository variable | Frontend environment variable |
| --- | --- |
| `JAMENDO_CLIENT_ID` | `NEXT_PUBLIC_JAMENDO_CLIENT_ID` |
| `API_URL` | `NEXT_PUBLIC_API_URL` |
| `SUPABASE_URL` | `NEXT_PUBLIC_SUPABASE_URL` |
| `SUPABASE_ANON_KEY` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |

See the [Pages workflow](../.github/workflows/deploy.yml) for the current mapping. Git history tracks workflow references and template entries. Actual repository settings and local environment values require separate evidence.

The audit identified local JWT, database, storage and bot configuration names. No dated private snapshot establishes their December 16 values. Use the issuing provider or the project's private configuration to recover or replace credentials. Keep server credentials out of public build variables and committed files.
