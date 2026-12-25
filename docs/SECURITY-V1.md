# PAPER-BAOBAB security update v1

Use Node 22.13 through 25. Stop the worker and development servers. Save your work and keep a separate project backup. Extract the ZIP in Projects alongside PAPER-BAOBAB. From PAPER-BAOBAB run

    node ../PB-Security/apply.mjs --check
    node ../PB-Security/apply.mjs --apply
    npm run test:security
    npm test
    npm run build

The installer uses Node built-ins. The full suite and build require your usual dependencies, original PDFs and build configuration. No deployment or CMS mutations are performed by the installer. It compares target files against the supplied export, ignoring CRLF and trailing file whitespace. If any differ, stop and merge against the current project. Never force a mismatch. The installer retains originals in the sibling PAPER-BAOBAB.security-v1-backup directory. Keep the extracted installer and backup together with the project until verified.

To undo before further editing, stop processes and run from PAPER-BAOBAB

    node ../PB-Security/apply.mjs --rollback

Rollback checks installed files and preserves the previous backup under a timestamped name. Rebuild after rollback. Neither operation modifies remote configuration or already deployed files.

## Scope and release checklist

* BulkImport checks 20 files, 25 MiB each and 100 MiB total. Direct uploads still go to Sanity. Confirm provider request caps or implement a restricted upload gateway and remove direct upload rights before relying on pre-ingress enforcement.
* Worker downloads are counted while streaming. PDFs allow 25 MiB, diagrams 10 MiB each and 100 MiB combined with at most 40 unique URLs. Mathpix responses allow 2 MiB each. These are transfer limits. Decoded PDF/image memory and total job duration still need operational limits.
* Jobs must follow the shipped BulkImport convention drafts.job-ID, reference the same original as drafts.ID and use local or mathpix. Review older queued jobs for compatibility. Errors shown to editors are less detailed to avoid leaking credentials. Reconcile paid jobs with the provider before retrying.
* Extracted text has length and basic markup checks. Keep human approval, safe rendering and restricted worker permissions. This cannot guarantee prompt or HTML safety.
* Verify anonymous published-only access, editor, reviewer, publisher and worker rights separately in Sanity staging. Confirm private asset access, MFA, account and IP throttling, exact CORS origins and credential rotation. Job consistency checks cannot enforce user permissions.
* Check preview handoff within 30 seconds, token cleanup and no-store/noindex headers on Vercel. Reopen expired previews from Studio. Mirror headers on other hosts. Keep analytics off private routes and omit URLs from events.
* npm run build removes three named worker credentials from child environments and scans packaged text assets for configured values and selected markers. npm run check:assets repeats the scan against dist. Keep secrets out of web and studio environment files. Review possible matches privately. The scan is limited to known patterns and values.
* Keep GROQ values parameterized. No SQL or webhook receiver was added. Require provider signature verification and event deduplication before enabling future webhooks.
* Run npm test and npm run build in CI before release. Verify a local PDF import, editorial approval, preview, publication and student reader in staging. No production sign-off is implied.
