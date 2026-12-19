# Unreleased web candidate • 19 December 2026

Base 74d7bbf, after published v4.0.0. No version tag created.

- Integrated login, registration, email verification and recovery into the first visit. Added remote session validation, responsive entry art and route preservation.
- Introduced Night Signals, a compact listening home, account-specific history and settings, explicit catalog availability, queue editing and incremental playlist rendering.
- Reworked source selection, quality copy, effects headroom, mute handling, video permissions, stale search cancellation and failed stream recovery.
- Added a forward-only playlist conflict fix and scoped preference store. Preserved previous migration history.
- Updated web and optional API dependencies. Added temporary PostgreSQL checks, browser personas, isolated authentication fixtures, hidden audio and EQ measurements, capture scripts and CI artifacts.
- Compatibility changes include mandatory cloud login for the web shell, no unmanaged full-track resolver, and Nest 11 for the optional backend. Verify all three before rollout. Legacy device copies are not silently imported.
