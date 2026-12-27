Free-plan clarification from Privacy v3

Private datasets require a Sanity plan that includes them. On Free, follow docs/PRIVACY-V3.md. SANITY_BUILD_READ_TOKEN support remains optional. Publication review metadata is protected through authenticated draft records, without a private dataset.

PAPER-BAOBAB Security & Reliability v2

This update applies after Security v1. It was built from the uploaded source export plus v1. The installer checks affected files and required helpers before writing, keeps original bytes in a sibling backup, and refuses to overwrite local edits. Node 22.13 through 25 and the project's existing installed dependencies are required. No additional runtime dependencies are added.

1. Stop every old worker, including workers on other machines. Stop development servers. Save your changes and keep a separate project backup.
2. Extract this ZIP in /Volumes/Macintosh_HD/Users/user278132/Projects. The extracted folder must sit alongside PAPER-BAOBAB.
3. In Terminal run

    cd "/Volumes/Macintosh_HD/Users/user278132/Projects/PAPER-BAOBAB"
    node ../PB-Security-v2/apply.mjs --check
    node ../PB-Security-v2/apply.mjs --apply
    npm test
    npm run build
    npm run worker:check
    npm run audit:public

A failed command must be investigated before deployment. The --check command runs security tests in a temporary staged copy. --apply repeats tests after installation. No remote data or configuration is modified by either command. worker:check queries the queue without claiming jobs. It proves read connectivity only. audit:public makes anonymous, read-only aggregate queries and never prints document contents or credentials. Its nonzero exit signals exposed workflow data or an incomplete audit.

The live audit during preparation found zero anonymous drafts, zero jobs and two published resource records with editorial fields accessible through Content Lake. The website output now includes only fields used by students. Protect the direct API separately using a private dataset. This package adds optional SANITY_BUILD_READ_TOKEN support for server-side published-content reads. Before switching the production dataset to private, create a dedicated read-only token in Sanity Manage and add SANITY_BUILD_READ_TOKEN to your local .env and Vercel Production environment. Give it no write permissions. Add the same token to any other environment that builds the site. Never use a GATSBY_ or SANITY_STUDIO_ prefix for it. Never paste the token into chat, commits or terminal logs. Test an authenticated build and asset loading in staging first. Then change dataset visibility through Sanity Manage, rebuild, and rerun audit:public. Existing published content is not deleted by changing visibility. Sanity CDN asset URLs can remain public even with a private dataset. Confidential unpublished PDFs need private storage and an authorized delivery service.

Set SITE_URL=https://paper-baobab.vercel.app in local deployment configuration if that remains your canonical website origin, then run npm run check:production. Use your custom production origin if applicable. The check verifies project/dataset consistency, production content mode, HTTPS origin, public environment variable names and the existing hosted Studio app ID. It cannot verify remote roles, MFA, account/IP throttling, CORS or provider upload limits.

After tests and build pass, review the changed files using git diff, commit using the supplied commit command file, then push your production branch. Vercel's connected deployment builds the website and /studio/. Deploy the hosted Studio separately with

    npm run deploy:studio -- --site-url https://paper-baobab.vercel.app

Restart one worker with npm run worker after deployment. Keep its terminal running while extraction is needed. A worker processes one child task at a time. The child has a 512 MiB V8 heap limit and a 12-minute deadline. The lease lasts 15 minutes to leave time for termination and status recording. SIGINT and SIGTERM stop the active task and preserve a manual recovery path. Expired leases become failed or blocked jobs during later polling. New retries are manual, retain paid provider IDs and use revision checks. A paid submission whose outcome is unknown stays blocked until an administrator reconciles its provider ID with Mathpix. Do not erase submissionState to force another charge. Legacy processing jobs without a valid lease require manual investigation after stopping all workers.

Draft completion and job completion use one transaction with both revision checks. An editor's concurrent changes prevent the transaction. Previously published content is left in place. Lost completion acknowledgements are checked against saved status before marking failure. Assets uploaded before a failure can remain in Sanity storage. Automatic deletion could remove shared assets, so any storage cleanup requires a separate usage review.

PDF render requests are capped at 2000 pixels and page geometry and text complexity are validated. Imported external diagrams must have supported PNG/JPEG dimensions within 6000 pixels per side and 25 megapixels. Previously configured file, batch, page-count and response byte limits remain. The child deadline bounds stalled processing. V8 heap limits do not cap all native PDF/image memory. Use an OS/container memory quota for an unattended production worker, and retain human review for malformed documents and extraction accuracy. Larger or slower legitimate documents may require splitting or manual import.

Production preview headers now explicitly cover /preview and /preview/. Check the live response after Vercel finishes. Refresh both the Vercel Studio and https://paperbaobab.sanity.studio/ after deployment. The hosted Studio still uses the existing deployment app ID. Neither deploying Studio nor running this installer publishes educational drafts.

Rollback before further editing by running from PAPER-BAOBAB

    node ../PB-Security-v2/apply.mjs --rollback

The backup is PAPER-BAOBAB.security-v2-backup alongside the project. Rollback checks file integrity and protects later edits. It also supports a mix of original and updated files after interrupted installation. The restored backup is retained with a timestamp. Rebuild and redeploy after rollback if v2 had already gone live. External dataset visibility and credentials require their own configuration rollback.

Remaining release checks require access to Sanity and hosting administration. Verify editor versus publisher roles through direct API permissions, administrator MFA, authentication throttling by account/IP, exact credentialed CORS origins, provider upload caps and truly private asset delivery if needed. The Studio's Administrator checks are interface controls. They do not replace Content Lake permissions. No SQL backend, login server or webhook receiver was introduced. Future webhooks must verify their provider signatures and reject duplicate events. OCR output remains untrusted, and publication requires human approval.

Validation and limitations are recorded in VALIDATION.md. Automated tests cover specific failures and concurrency behavior. They cannot establish that every edge case or external service setting is covered.
