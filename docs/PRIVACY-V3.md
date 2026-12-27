PAPER-BAOBAB Privacy v3 for Sanity Free

This update keeps your existing public production dataset and your existing project/Studio IDs. It does not require Growth, a private dataset, SANITY_BUILD_READ_TOKEN, a new service, or new npm dependencies. It applies to the source export you supplied after v2. It adds a content-only public approval marker and moves publication review history into draft documents, which Sanity excludes from unauthenticated requests.

Sanity's documented rule is that neither drafts nor versions are served to unauthenticated requests. See https://www.sanity.io/docs/content-lake/drafts. The Free plan has public datasets and Administrator/Viewer roles. This design protects history from anonymous readers. Authorized project members can still read drafts according to their permissions. The content hash detects changes to reviewed public content. It is not a signature or an independent authorization service. Administrators and privileged API tokens can still bypass Studio actions. The audit detects accidentally published history and known public editorial fields.

1. Stop the worker and development servers. Save your work. Extract the ZIP in /Volumes/Macintosh_HD/Users/user278132/Projects so PB-Privacy-v3 sits beside PAPER-BAOBAB.
2. From PAPER-BAOBAB run the local compatibility check, installer and tests

    node ../PB-Privacy-v3/apply.mjs --check
    node ../PB-Privacy-v3/apply.mjs --apply
    npm test
    npm run build

The installer uses Node built-ins, checks affected files and required helpers against the supplied source, tests a temporary staged copy, and preserves original bytes in the sibling PAPER-BAOBAB.privacy-v3-backup directory. It does not contact or change Sanity. Version mismatches stop installation before project writes. Do not force a mismatch. Existing PDF fixtures and dependencies are needed for the full suite and build. The bundled MIT-licensed @noble/hashes modules perform the same content calculation in browsers and Node without adding an npm dependency.

The build now clears generated web/public and web/.cache output before Gatsby runs, preventing old draft or removed pages from surviving packaging. Keep hand-authored static assets in Gatsby's web/static source directory.

3. Review the changed files and use COMMIT-COMMAND.txt to commit/push on main and deploy the separate hosted Studio. The Vercel Git integration rebuilds both the website and its /studio/. Wait until the v3 Vercel production deployment is Ready and the hosted Studio deployment succeeds. Reload both editors and close old editor tabs. Both v3 Studios must be deployed before the remote cleanup so old editors do not publish the legacy format again. V3 can read legacy and cleaned public records during this transition.
4. From PAPER-BAOBAB run the migration dry run

    npm run privacy:migrate -- --check

It uses the existing local SANITY_PROJECT_ID, SANITY_DATASET and server-only SANITY_API_TOKEN. It prints counts and any resource IDs requiring review, without printing reviewer values or notes. Check mode changes no files or remote documents. Use a token authorized for the required documents. Do not upload your .env or tokens to chat. In the live anonymous sample during preparation, both of the two published resources were eligible for cleanup.
5. Once the dry run has no blockers and both v3 deployments are ready, perform the cleanup

    npm run privacy:migrate -- --apply
    npm run audit:public
    npm run build

Apply creates a private 0600 NDJSON backup in the parent Projects directory, outside the repository, before any remote mutation. Keep it private and do not commit or share it. All selected resources are validated before cleanup begins. Each resource update and its private history record commit in one transaction with the original revision guard. Existing resource drafts are not changed. Student content, asset references and slugs are retained. A conflict stops further cleanup. Records already completed stay clean, and rerunning the check skips them. Unapproved legacy publications are blocked rather than silently approved. Concurrent writes can require a new dry run. Lost acknowledgements are checked against the committed public and private records before treating the attempt as a failure.

After success, the anonymous audit should report zero drafts, zero jobs and zero editorial records. A nonzero audit exit requires investigation. This audit checks known workflow fields and records, not every possible personal detail someone could type into educational content. Historical copies, old exports, retained deployments and previously cached responses cannot be retracted by this update. Sanity CDN PDF/image URLs remain public when known. Keep confidential files out of public CDN storage.

For future resources, approve the saved draft as before. Both Publish controls now call the same transaction helper. The helper requires a complete approved draft, writes only the selected student-content fields to the published resource, saves reviewer details and the full source document in authenticated draft history, and removes the resource draft atomically. The form shows recent publication reviewers and notes to administrators. History records are excluded from Studio navigation and have no Publish action. Each publication adds one draft history record that counts toward your dataset document quota. New edits copied from a public record require fresh review despite inheriting the public marker. Rebuild/deploy the static website after changing published content, as before.

You can restart the worker with npm run worker after installation. It continues to produce review drafts. It does not need to run for site visitors, migration or normal publication.

Before remote migration, local rollback is available from PAPER-BAOBAB

    node ../PB-Privacy-v3/apply.mjs --rollback

It checks integrity, protects later local edits and restores original files, including after a partial local installation. After the remote cleanup, keep v3 deployed because v2 does not recognize the new public approval format. Local rollback does not restore remote documents. A coordinated remote rollback using the private backup would also re-expose the old metadata and requires separate review. Do not deploy v2 over cleaned data.

Account MFA, authentication throttling, infrastructure upload caps, stronger permission separation and private asset delivery remain separate controls. No project role, dataset visibility, paid feature, educational publication or deployment is changed automatically by the local installer. Remote cleanup is performed only by the explicit --apply migration command.
