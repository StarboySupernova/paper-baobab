# Paper Baobab: website, Studio and document correction

Use the names **Website**, **Studio** and **Worker** for the terminal windows. The launchers set those terminal titles when the terminal supports it. A shell prompt means that command has finished; a running development server keeps its window occupied. The macOS zsh notice does not affect the project.

## What changed

The old installer stopped before writing files when it encountered a changed UI.js. The current export nevertheless includes the reader and preview components. This update is based on that current export and accepts the known previous versions of changed source files. It validates destinations, merges unrelated code edits when they do not overlap the update, and reports all unresolved conflicts before writing. It backs up changed files and never edits environment files, the local content/drafts.json collection, or published documents.

The book reader is HTML/CSS. It does not rewrite an uploaded PDF. The source PDF still contains equations as image fragments and its old footer; free text extraction lost some equations and appended the solution page to question 4. The new checks flag missing measurements and appended sections. The extractor no longer appends a separately headed worked-solutions section to the last question. It retains the complete raw text in the processing job for manual correction.

## Install the publication update

Stop Website, Studio and a running Worker with Control+C. Download the update ZIP to the Projects folder. From any terminal:

```sh
cd "/Volumes/Macintosh_HD/Users/user278132/Projects/PAPER-BAOBAB" &&
if [ -f "../PAPER-BAOBAB-Update.zip" ]; then
  unzip -o "../PAPER-BAOBAB-Update.zip" -d .
elif [ ! -f "PAPER-BAOBAB-Update/apply.mjs" ]; then
  cp -R "../PAPER-BAOBAB-Update" .
fi &&
node PAPER-BAOBAB-Update/apply.mjs &&
npm test
```

No dependency changes, sudo, Homebrew or paid OCR are required. Backups are stored under `.paper-baobab-backups/publication-<timestamp>/`. If the installer cannot recognise a changed source file, it stops before writing. Keep the output; do not force old files over your edits.

## Repair the uploaded algebra original

From an available terminal in the project root:

```sh
npm run repair:algebra
```

This needs the existing local root Sanity project ID, dataset and server-only write token used by the worker. The helper verifies the exact original PDF and the clean printable's manifest. It saves the current draft and published document locally before changing a draft. Metadata-only draft edits are preserved automatically: title, description, year, topics and other classification fields stay as they are. Different unpublished mathematical text or instructions cause it to stop for comparison. It does not discard the draft or bypass a revision conflict.

It restores the four original structured questions and solutions from the matching, bundled `content/printables/sources.json` snapshot, uses “Paper Baobab Original” for owned-source attribution, attaches the regenerated clean student PDF, and creates page images with the existing project-local PDF engine. The preserved upload remains in `original` and `pageImages`; the new edition uses `printable` and `printablePages`. It does not invoke OCR or invent missing mathematics. The helper does not support importing separate diagram assets for other originals.

The correction starts as a review draft with previous approval cleared. Your existing publication remains unchanged while you check it. In Studio, open **Awaiting admin review → algebra practice**, then **Preview unpublished changes** and **Student PDF**. Confirm the correction and the existing metadata, approve this revision, and publish. Restart Website to load the new published version. The new questions and student PDF are covered by the approval snapshot. Re-running the repair after it is installed leaves review/publication state alone.

The student edition contains no AI-assisted label or “awaiting client review” footer. Approval state is represented by the Studio workflow and draft-preview banner, rather than permanently printed into a PDF. The archived upload remains available in Studio's **Uploaded source** view, with its original bytes and old wording. Students download the clean edition after publication. Other uploaded documents keep their original download until a separate printable is attached.

## Run locally

**Website** window:

```sh
cd "/Volumes/Macintosh_HD/Users/user278132/Projects/PAPER-BAOBAB" &&
CONTENT_MODE=production npm run dev
```

**Studio** window:

```sh
cd "/Volumes/Macintosh_HD/Users/user278132/Projects/PAPER-BAOBAB" &&
npm run studio
```

**Worker** window, only while processing uploads:

```sh
cd "/Volumes/Macintosh_HD/Users/user278132/Projects/PAPER-BAOBAB" &&
npm run worker
```

Website is http://localhost:3000; Studio is http://localhost:3333. Keep those two servers running while using private draft previews. Allow Studio's pop-up if Safari asks. You can stop the Worker when no extraction is needed; browsing and previewing do not depend on it. Website reads published Sanity content when it starts, so restart it after publishing. A nonfatal webpack cache warning does not mean the site failed to compile; clear the Gatsby cache only if stale output persists.

## Hosting and domain detection

`npm run build` now builds Gatsby and Sanity Studio, then packages the website into `dist/` and Studio into `dist/studio/`. The Studio bundle loads only on its own route. On Vercel, retain Other / repository root / npm ci / npm run build / dist. The included rewrite sends deep Studio routes to its index while real asset files remain served normally.

Open **https://your-current-domain/studio/** after deploying. In that configuration preview links use the browser's actual origin. A custom .co.za, .co.zw, .com, another TLD, a Vercel preview domain, or another static host works without guessing DNS names or keeping a localhost setting. The private preview handshake supports this shared origin as well as a configured separate Studio origin. Vercel's production-domain variable supplies build metadata when available; SITE_URL can explicitly set a canonical address. Localhost values are not used as a fallback by a separately hosted production Studio.

Add the deployed origin to the Sanity project's API CORS origins with credentials enabled so invited editors can sign in and edit. This is still an authenticated editor: publishing the Studio files does not grant anonymous write access. No write token is needed on Vercel. Keep worker/repair credentials local or on a separately managed worker server.

If you continue using a separately hosted Studio, such as a sanity.studio address, open **Website settings**, enter the complete HTTPS student website address, and publish that settings document. The preview controls update from this record. SANITY_STUDIO_SITE_URL is also supported. A separately hosted app cannot infer an unrelated website domain from its own URL. For private cross-origin previews, set frontend STUDIO_URL to the separate Studio's full origin and rebuild the website. A shared-origin /studio/ deployment needs neither address override.

On another static host, serve existing `/studio/static/*` files normally and send missing `/studio/*` paths to `/studio/index.html`. Configure an equivalent rewrite in that host. Development servers and the long-running extraction worker are not deployment commands for static hosting. Sanity publication still requires rebuilding/redeploying Gatsby; this update does not install an automatic build webhook.

## Clean printable sources and validation

Fourteen clean PDFs are bundled under `content/printables/`. The matching structured snapshot is stored beside them as `sources.json`. This is separate from your editable local `content/drafts.json`, which the installer leaves byte-for-byte unchanged. Their SHA-256 values and structured-source fingerprints are recorded in `manifest.json`. The preserved upload files in `content/downloads/` are not overwritten, so the exact upload IDs remain stable. Demo builds only offer a prebuilt PDF when its fingerprint matches that local draft; edited drafts can still use Save / print. Production builds exclude all unapproved bundled resources and downloads.

Optional regeneration uses `python tools/generate-draft-pdfs.py` with ReportLab, matplotlib and Pillow. Those Python packages are needed only to regenerate changed source files; installing this update and running the algebra correction needs only the existing npm packages. Formulas in these PDFs remain rendered images, so use the supplied structured content directly rather than scanning the regenerated files back into the CMS.

Validation includes 60 automated tests, combined website/Studio builds, draft-preview messaging across separate and shared origins, responsive reader checks, downloads, and PDF wording/bounds checks. Mathematical correctness, syllabus mapping and the corrected publication still require administrator review. Live authenticated Sanity writes, live hosting and Safari/physical-device checks must be performed in your configured account; no paid service was activated.
