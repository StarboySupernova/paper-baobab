# Import the bundled original collection

Use Node 24 in the project root. No dependency change, paid OCR, Homebrew or administrator privilege is required. Keep the existing Sanity project ID, dataset and server-only write token in the local root `.env`; do not put the write token on Vercel. The importer uses that authenticated connection to inspect both drafts and published records.

First inspect the plan without uploading assets or writing any Sanity document:

```sh
npm run seed -- --dry-run
```

The plan lists NEW DRAFT, KEEP or BLOCKED for every selected resource. It recognises existing records by stable ID, URL slug, or the exact archived/student PDF fingerprint. The uploaded algebra exercise is retained even though its ID and title differ from the bundled original. No title-only or fuzzy matching is used.

To pilot one new original after inspecting its plan:

```sh
npm run seed -- --dry-run --only number-practice
npm run seed -- --only number-practice
```

To import the remaining bundled originals:

```sh
npm run seed
```

The command creates only missing drafts. It never patches an existing resource, reapproves a resource, replaces its uploaded source, or publishes. Repeating it retains records already imported. A failed import stops with the resource name and preserves earlier completed drafts; rerun after correcting the problem. Uploaded assets from an interrupted resource can remain in Sanity, but matching file content is deduplicated by the asset service.

## Clean editions and local edits

`content/drafts.json` remains your editable collection and is not rewritten. In memory, the importer changes only the recognised Paper Baobab legacy credit/instruction strings to the current wording. Third-party/custom credit and mathematical content are preserved. Every new resource is forced to Draft with an empty checklist and no carried-over approval or reviewer fields.

The importer requires the clean PDF in `content/printables/`, its immutable source snapshot in `sources.json`, and the matching SHA-256 entries in `manifest.json`. It checks the entire selected batch before uploading. If your local questions, instructions, title or classification differ from that printable, it reports BLOCKED and makes no CMS changes. It does not discard your changes, substitute the old PDF from `content/downloads/`, or silently attach a stale PDF.

The clean edition is attached as Student printable PDF and rendered into Student PDF page images using the project-local PDF.js engine. New structured originals need no old uploaded-source PDF and no OCR. Existing uploads keep their archived source unchanged. Missing topic/syllabus records also start as drafts, so seeding does not trigger publication webhooks.

## Review and publish

Open the hosted Studio's Drafts perspective, then **Original drafts**. Review the structured questions and **Student PDF**, check classification, source rights, syllabus claims and mathematics, and complete Admin review. Send for admin review, approve the checked revision and publish it. The already-configured Sanity/Vercel webhook rebuilds the public site after publication. The importer does not verify syllabus alignment or mathematical correctness.

This fix does not add a PDF editor, regenerate PDFs after subsequent Studio edits, host the extraction worker, or change the website's public-data projection.
