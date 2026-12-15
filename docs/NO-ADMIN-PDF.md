# PDF processing without an administrator account

This update replaces the extraction worker's Poppler subprocesses with project-local `pdfjs-dist` and `@napi-rs/canvas` packages. npm installs the packages and the platform's prebuilt canvas binary in node_modules. There is no Homebrew/system-directory change. Use Node.js 24 (22.13+ is also supported).

Run from the project root:

```sh
node tools/check-pdf-setup.mjs
npm run worker
```

The worker retains the original Sanity asset and renders original pages up to 1300 px into Sanity image assets. Its free method reads existing PDF text and suggests structure for correction. Grouping lines by position is approximate; columns, superscripts, fractions and reading order require  checking. A textless scan is not OCRed; use optional Mathpix only after cost approval, or import manually transcribed structured JSON. The existing 25 MB/80-page limits, job status/retry logic, revision guards and review-before-publication workflow remain in effect.

Stop/restart the worker after applying the patch. Use the Studio retry control on jobs previously blocked by missing Poppler. Do not reupload the same PDF just to retry it. The worker runs independently of the frontend and may stay running in a separate Terminal tab. Existing website reading/downloads do not require it.

No .env file, token, project ID or paid-OCR approval is changed. If you have kept ALLOW_PAID_OCR=false, keep it false. Mathpix and Sanity integration still require your own credentials; no paid requests were made while testing this update.

The README and extraction guide now describe this project-local PDF setup. Poppler is no longer a requirement; existing installations are left untouched.

Verification: six new tests cover real PDF text, page numbering, rendered PNG output with visible content, image-only scans, page limits, invalid input and short-text errors. The 15 existing workflow tests also passed. A rendered page from the original geometry draft PDF was visually checked. Tests were run on Linux/Node 24; the apply command repeats the PDF tests on your computer, including loading the platform's canvas binary.

Packages and primary references:
- Mozilla PDF.js: https://mozilla.github.io/pdf.js/
- @napi-rs/canvas: https://github.com/Brooooooklyn/canvas

Source backup: .paper-baobab-backups/no-admin-pdf-<timestamp>/. Inspect `git diff` after applying; commit the worker, helper, tests, check script, dependency/lockfile changes, labels and docs. Backups and the installer folder are ignored.
