# Validation record

- Gatsby production build: passed without CMS credentials; empty collection and source directory are intentional.
- Production exclusion check: zero bundled educational detail pages and no draft download directory. No fallback to demo data.
- Gatsby private demo build: passed; 14 resources, six topic routes, search/filter pages and reading pages generated.
- Sanity Studio production bundle: passed using the documented placeholder project ID. Live sign-in, actual CORS configuration, invited-account access, asset uploads and publishing still require the client's new project.
- Automated checks: 15 passing tests cover exact-revision approval, invalidated approvals after edits, required checklist items, rights constraints, combined search/filters, source/question/subpart/mark/page retention, uncertain extraction, Mathpix delimiter normalisation, cost approval gates, submission/resume/error behavior and mini-paper mark totals.
- Browser: desktop homepage, resource navigation, search and equation rendering checked. Responsive CSS is implemented; a true phone viewport was not available through the supplied browser controls, so phone/touch visual QA remains a launch check.
- Printable files: 14 PDFs generated with a draft footer; representative page rendered and visually inspected. Formula generation reported no fallback expressions.
- Free extraction: self-authored text-layer fixture produced 97 non-whitespace characters; an image-only scan of the same page produced zero, as expected. No fabricated OCR output.
- Mathpix: real API adapter provided, response/error/retry paths tested with mocks. No paid requests or live scan-accuracy assessment were performed.

Before a public student launch, connect Sanity, test a complete upload/correct/approve/publish/rebuild cycle with the client's account, check actual representative scans, check phone downloads and touch navigation, approve the initial content and choose eligible hosting. The private review edition deliberately does not satisfy those human approval/credential steps on the client's behalf.
