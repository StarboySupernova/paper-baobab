Current setup, terminal names, clean printable correction and automatic hosted preview domains are documented in [the operation guide](docs/OPERATIONS.md).

# PAPER BAOBAB

> PDF worker update: extraction and page rendering now use project-local npm packages; no Homebrew or Poppler installation is required. See [the updated PDF setup](docs/NO-ADMIN-PDF.md).


A runnable Gatsby/React website, authenticated Sanity Studio, and a local background digitisation worker. Designed from the supplied Home.svg after rendering and inspection. The implementation preserves Gatsby and the `web/` / `studio/` structure while replacing the old branding and upgrading the old dependencies.

## Run the private review version

Use Node 24 and npm. The supported range is Node 22.13 or later, below 26.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Development defaults to **demo**: 14 original draft resources, six topic pages, readable equations, worked solutions and 14 downloadable draft PDFs. No Sanity account or paid service is needed to review this version.

The development launcher reads the root `.env` before choosing content. Mode precedence is an explicit shell value, then root `.env`, then `demo` when neither supplies a value. Startup prints the selected mode. With `CONTENT_MODE=production` in root `.env`, plain `npm run dev` reads only approved, published Sanity resources. To temporarily review bundled drafts, run `CONTENT_MODE=demo npm run dev`. Restart development after changing `.env`; the mode does not choose your hosting provider or enable paid OCR.

## Connect the real collection

1. Create a **new** Sanity project with a public `production` dataset. Do not reuse the supplied site's project or dataset.
2. Invite your  to that project. Only an authenticated, invited editor can write. On the Free plan, Administrator is the write-capable role; do not grant access to students. An administrator/API token can bypass Studio UI rules: these rules are an editorial workflow, not a security boundary against administrators.
3. Copy `.env.example` to `.env`; set `SANITY_PROJECT_ID` and `SANITY_DATASET`. Keep `CONTENT_MODE=demo` only for private review; use `production` for the student site. Public reads need no token.
4. Copy `studio/.env.example` to `studio/.env`; set its two `SANITY_STUDIO_*` values to the same project/dataset.
5. In Sanity Manage, allow http://localhost:3333 as a credentialed CORS origin. Add your final Studio origin when deploying it.
6. Run `npm run studio` and open http://localhost:3333. Sign in with the admin's invited Sanity account. Optionally deploy the editor with `npm run deploy -w studio` after choosing a Sanity Studio hostname.
7. For imports/worker only, create a write-capable token in Sanity Manage and set `SANITY_API_TOKEN` in the **local root** `.env`. Never set it in a `GATSBY_*` or `SANITY_STUDIO_*` variable. The static student site does not need it.
8. Run `npm run seed` to import the bundled resources as **drafts**, with their printable PDFs. The seed uses create-if-absent and does not overwrite an existing draft or publish educational content.
9. Correct, review, approve and publish resources in Studio, then rebuild the website. See [the editorial guide](docs/EDITORIAL.md).

## Build and deploy

```sh
CONTENT_MODE=production npm run build
```

The portable static website is `dist/`. Serve that directory with clean directory-index URLs; no application server is required for students. Without a configured CMS, production builds an empty collection and the source directory. It never silently falls back to educational drafts. A Vercel production build refuses `CONTENT_MODE=demo`.

For a private demo export, use `CONTENT_MODE=demo npm run build`. Keep that export private: it contains unreviewed materials.

Vercel: import this repository, keep the repository root, select **Other**, use `npm ci` for installation, `npm run build` for building, and `dist` as output. Set `CONTENT_MODE=production`, `SANITY_PROJECT_ID` and `SANITY_DATASET`. The combined build serves Studio at `/studio/`; it uses the current domain for previews. Set `SITE_URL` when the host does not supply a canonical production URL. `STUDIO_URL` is only needed for a separate Studio. No write token belongs in Vercel for this static implementation. Use a plan that permits your  project; see [deployment and costs](docs/DEPLOYMENT.md). Domain/DNS connection and Vercel account provisioning are not included in the private review deployment.

Publishing in Sanity does not update an already built static website. Rebuild manually, or create a Vercel deploy hook and configure a Sanity webhook for published resource/topic changes and deletions. Keep the hook URL secret; do not put it in browser variables. Unpublishing/removing a resource also requires rebuilding the static site. Treat urgent takedowns as a rebuild/deployment operation.

## Bulk upload and digitisation

Open **Bulk import & digitise** in Studio. Upload PDFs or structured JSON. The original PDF is preserved in Sanity and a processing job is queued. Supported batch: up to 20 files, 25 MB per file; PDF: up to 80 pages; JSON: up to 100 resources. Duplicate PDFs reuse the existing draft instead of silently replacing it.

PDF extraction and page rendering use the installed project-local `pdfjs-dist` and `@napi-rs/canvas` packages. No Homebrew, Poppler or administrator access is required. Check setup, then run:

```sh
node tools/check-pdf-setup.mjs
npm run worker
# Process the current queue once:
npm run worker -- --once
```

The worker runs locally or on a separately managed always-on machine. Static hosting does not run it. Job state lives in Sanity; closing the worker leaves queued jobs visible. Expired jobs can be resumed in Studio.

- **Free local text extraction:** reads an existing PDF text layer, suggests question boundaries/subparts/marks, metadata and topics; preserves original pages as image assets. It cannot reliably reconstruct mathematical layout and cannot OCR scans.
- **Optional math-aware scan extraction:** a real Mathpix v3/pdf adapter submits, polls, fetches MMD, normalises math delimiters and page markers, and preserves returned diagrams in Sanity. Configure `MATHPIX_APP_ID`, `MATHPIX_APP_KEY`, explicitly set `ALLOW_PAID_OCR=true` after cost approval, and approve the paid batch in Studio. No paid calls were made while building this project.
- **Structured import:** upload an array shaped like `content/drafts.json`. Fields are imported into new drafts; incoming approval/status values are discarded. Write Markdown/LaTeX directly in Studio when no file import is needed.

After extraction, correct the editable content alongside the **Original PDF** view. Every automated suggestion needs checking. A failed or missing integration shows a failed/blocked status with a retry path; it never reports invented OCR success. Raw output remains on the processing job. Mathpix processing IDs are persisted and retries resume rather than re-submit. An uncertain submission must be reconciled in the Mathpix console before submitting again.

More: [extraction setup and limits](docs/EXTRACTION.md).

## Checks and project layout

```sh
npm test
npm run build:studio
npm run build
```

`web/`: Gatsby pages, responsive styles, -side search, KaTeX readers. `studio/`: schemas, authenticated bulk tool, draft/review actions and original-PDF view. `shared/`: publication guard, extraction parser and Mathpix adapter. `tools/`: worker, draft importer, optional PDF generator. `content/`: original drafts, printable draft PDFs, topic/source/syllabus registers. `docs/`: launch, source and editorial details.

The included PDFs are already generated. Regenerating them is optional: install Python `reportlab`, `matplotlib`, `pillow`, then run `python tools/generate-draft-pdfs.py`. They carry a draft footer. After editing and reviewing content, replace/regenerate the printable asset before approving the final revision. Structured resources without an attached PDF offer the browser's **Save as PDF / print** control.

## Honest first-version limits

The private review website is functional without credentials. A live Sanity dataset, invited editor, live asset uploads and the authenticated workflow still require your project setup. The Studio build was checked with a placeholder project ID; live authenticated editing was not exercised. The Mathpix adapter was tested with mocked responses and guarded against paid calls; OCR quality on real  scans remains unmeasured. Representative self-authored text-PDF and image-only scan checks confirm the local path extracts text and does not invent text from a scan.

This is a starter mathematics collection, not a verified complete syllabus library. Topic matching/question segmentation use transparent heuristics and need correction. The example mini paper is not a full official examination-format paper. Source links are not a hosted collection of licensed past papers. Search runs in the browser over the current collection; a large future multi-subject library should introduce a separate search index and more selective build queries. Future restricted downloads need separate storage/authorisation: ordinary Sanity asset URLs are public, including assets attached to drafts.

No payments, membership system, download gate, or student registration is implemented.
