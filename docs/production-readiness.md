# Release decision • HOLD

The owner merged PR #8 and Pages automatically published the web changes. Hold promotion and further releases until the outstanding acceptance gates close. Verify the hosted migration and account paths first. [Evidence](final-report.md) and [owner acceptance](release-checklist.md) are separate gates.

| Gate | Accountable party | Exit evidence |
|---|---|---|
| Candidate integrity | Engineering | Current SHA green in CI, clean diff and visual signoff. Verify staging base path, auth return, assets, links, update dialog and fallback |
| Identity and durability | Project owner | Authorized staging migration, real OTP, second device, concurrent edits, deletion and owner-denial evidence |
| Listening | Audio QA | No unintended interruptions over eight hours, real speaker/headphone output, recovery and measured source rights |
| Catalog and legal | Rights owner | Permission per provider and territory, artwork, lyrics, attribution, terms, retention and deletion process. Remove any unapproved source |
| Inclusive access | Design and QA | Keyboard, reader, mobile and zoom sign-off, performance targets, target device tests and independent feedback |
| Distribution | Repository owner | Explicit approval and a rollback rehearsal. No launch while any critical or high finding remains |

Before approval capture the previous artifact and backup, inventory the deployed ledger, verify application compatibility and review the optional Nest upgrade independently. After approval stage the additive schema first, then expose the compatible frontend to a small cohort. Stop at any leak, login loop, data loss, sustained failure or inaudible transition. Disable affected integrations and restore the last approved safe artifact or maintenance page. Preserve queued data and database backups. Use a reviewed forward migration for data fixes. Never roll a mandatory-auth incident back to unrestricted guest access. No rollback or deployment was performed here.
