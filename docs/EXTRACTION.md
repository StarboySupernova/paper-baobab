# Extraction configuration and operation

## Free text-PDF path

Install Poppler on the machine running the worker, not on the static website. On macOS: `brew install poppler` if Homebrew is available. On Debian/Ubuntu: install `poppler-utils`. If your computer cannot install it, run the worker on another machine with Poppler, or import manually corrected structured JSON.

The worker validates the PDF signature, limits files to 25 MB and 80 pages, preserves the original, renders pages at a maximum 1300 px, and uploads page images to Sanity. It extracts the existing text layer with `pdftotext -layout`. Sequential numbered questions, lettered subparts and bracketed marks become suggested fields. Topics and filename metadata are heuristics, never verified claims. No dependable sequence means the whole text is retained for manual structuring.

Equations in a text layer may lose superscripts, fractions, symbols and layout. This path is not mathematical OCR. Image-only scans fail with an actionable message. The original pages remain the reference for figures and transcription.

## Mathpix integration (optional, paid, off by default)

Set the local worker environment after obtaining approval:

```dotenv
ALLOW_PAID_OCR=true
MATHPIX_APP_ID=your-api-app-id
MATHPIX_APP_KEY=your-private-api-key
```

Also approve the paid batch in Studio. Both gates are required. Choose Mathpix before uploading, or choose it and tick approval before using **Retry with selected method** on a previously failed local job. Existing OCR provider IDs are retained; resuming does not re-submit a completed/pending job.

The adapter calls `POST https://api.mathpix.com/v3/pdf`, persists `pdf_id`, polls `GET /v3/pdf/{id}`, then downloads `/v3/pdf/{id}.mmd`. It normalises supported math delimiters/page breaks. Diagram crop images are copied into Sanity; original rendered pages provide a fallback. Other image hosts require manual preservation. Raw provider output is retained in the job before editorial correction.

Provider status errors, missing credentials, timeouts and unreadable PDFs remain visible as failures/blocks. An uncertain paid submission stops further submission until the provider console is reconciled. A trusted operator can recover a known provider ID with the Sanity API; the public browser never receives provider keys. A worker crash leaves a lease; after expiry, the Studio retry control becomes available. Use one worker by default; revision-based claims prevent two workers claiming the same queued job.

The worker deliberately refuses to overwrite an approved draft and uses revision guards to avoid overwriting concurrent editor changes. If someone edits while extraction runs, the write fails and needs manual reconciliation. Re-running extraction on an unapproved resource will replace its extracted content: finish extraction before manual correction, or preserve a separate copy.

Costs checked 1 December 2026: the Mathpix `v3/pdf` route lists USD $0.005/page up to its first volume tier, and a USD $19.99 first-key setup fee. 1,000 pages at that tier is about $5 usage, plus setup/taxes as applicable. Confirm the provider's current terms and set usage caps before enabling. This integration does not use its separate Files API price tier. No paid OCR or AI generation API is activated by installation.

Official documentation and rates:
- https://docs.mathpix.com/reference/post-v3-pdf
- https://mathpix.com/pricing/api

## Verification boundary

Self-authored representative fixtures were checked locally: a five-line text PDF yielded 97 non-whitespace characters; a rasterised image-only version yielded zero. The question parser retained numbering, parts, provisional marks and page references on representative plain text. Paid gates, provider errors, normal submission and retry/resume were tested using mocked responses. A live paid request, real Sanity uploads and client scan accuracy were not tested without credentials and approval.

Before production digitisation, test a clean digital exam PDF, a typical scan, a poor/rotated scan, and pages with fractions, graphs and diagrams. Compare every output to the original and measure errors. No extraction accuracy percentage is promised.
