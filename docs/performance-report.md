# Performance report • December 19, 2026

**Partially Verified.** Single lab samples on Linux, Chromium, fresh contexts, local HTTP server, Pages path, 1.6 seconds after DOM ready. Same measurement script and viewports. The baseline exposes the guest home. The candidate first loads authentication, with a public test configuration. They measure first visit cost, not an identical signed-in workload. ResourceTiming transfer totals exclude opaque responses and some document bytes. No production performance claim follows from these numbers.

| Metric | Main 74d7bbf | Candidate |
|---|---:|---:|
| Next first-load JS, home | 234 kB | 201 kB |
| Next first-load JS, login | 222 kB | 103 kB |
| 1440×900 local LCP | 1,548 ms | 1,064 ms |
| 393×852 local LCP | 1,600 ms | 940 ms |
| Desktop measured resource bytes | 3,565,601 | 1,139,917 |
| Mobile measured resource bytes | 2,725,450 | 929,447 |
| Desktop / mobile CLS | 0.011 / 0 | 0 / 0 |
| Lighthouse mobile performance | 41 | 91 |
| Lighthouse accessibility | 98 | 100 |
| Lighthouse simulated LCP | 9.74 s | 2.94 s |
| Lighthouse total blocking time | 2,691 ms | 215 ms |

Lighthouse 13.9.1, default mobile simulation, performance and accessibility categories, served at /Spotify-Craft/. Baseline warned that the host CPU was slower than expected. No baseline console errors in these paired samples. One failed remote request per baseline sample, zero on the candidate. The original broader sweep also encountered external catalog errors. The public site and local development server were inspected separately. Development compilation latency is excluded.

The player shell is deferred. Home no longer starts with repeated chart shelves, search cancels obsolete requests and playlists reveal 75 rows at a time. A responsive 91,274-byte image replaces the desktop 301,744-byte cover on small screens and the shell prioritizes the poster before Auth finishes. The intermediate candidate scored 77 with simulated LCP 5.33 s.

One serialized local Night Signals run measured 507 ms from Play to advancing browser time and 602 ms from Next to progress on the new track. These include automation overhead and are not acoustic readings. A local 500-track test reached the final row through six explicit expansions in 7.59 s. During parallel testing one entry sample reached 2,504 ms and Firefox reported a chunk load error. Isolated runs passed. Keep serialized checks and investigate resource pressure on real devices.

## Remaining budgets

Lighthouse performance ≥90, accessibility ≥95 and CLS ≤0.1 were achieved in the final lab run. The simulated LCP still exceeds 2.5 s. Verify compression and caching on staging and measure cold and warm visits over constrained connections. INP ≤200 ms requires interaction and field evidence. Blocking time is a separate metric. No real-user percentiles, eight-hour resource profile or battery results were collected. CI enforces local LCP and CLS plus errors, paths and accessibility. Run Lighthouse separately and review at least five samples before release.
