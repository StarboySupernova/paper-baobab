# Admin review editor and deployment

The student website and Sanity Content Lake are shared, but editor code has separate deployments. Git pushes update the Vercel website/editor. They do not update an older Sanity-hosted editor opened through the Sanity Dashboard. Both can read the same latest draft while showing different controls.

Use the website's `/studio/` address as the primary editor. For this deployment it is https://paperbaobab.vercel.app/studio/. A separately hosted editor can be kept current with:

```sh
npm run deploy:studio -- --site-url https://paperbaobab.vercel.app --check
npm run deploy:studio -- --site-url https://paperbaobab.vercel.app
```

The second command uses the configured Studio app ID in `studio/sanity.cli.js` and the operator's Sanity CLI login, then builds and deploys that editor. It does not publish educational resources. The wrapper forwards the public project/dataset/website settings, builds the separate editor at `/`, and removes worker/OCR credentials from its child environment. `--build-only` tests the build without deploying. No new app ID, paid OCR service, global npm update or framework upgrade is required.

## Review workflow

Each resource starts with a Review and publish panel. It shows Draft, Admin review, Approved or Published, the next action, inline failures/success, and the full eight-item checklist while the resource is awaiting review.

- Send for admin review queues a saved draft and reveals the checklist.
- A resource already awaiting review says so and offers Review checklist. It does not offer another submission action or silently resubmit.
- Each confirmation updates through Sanity's normal form patches and autosave.
- Missing metadata, source rights or transcription issues are listed with controls that open the relevant fields.
- Approve this revision becomes available after the human checks, metadata, validation and signed-in administrator permit it.
- Approval does not publish. The next action is Publish approved resource, with saving, validation and approval guards and visible operation feedback.
- Publishing uses Sanity's operation API. Confirmation appears only when its success event is received. The student website still updates after the configured deployment finishes.
- Published view offers Edit draft. An existing publication stays available while changes are prepared.

Admin review is the product terminology everywhere in this workflow. Existing owned drafts with old description/instruction wording offer Update admin review wording; that saves a corrected draft and requires fresh review. The upgrade command can also normalize old description wording in matching bundled drafts. When their clean PDFs are already installed, it keeps those assets rather than rendering and uploading them again:

```sh
npm run upgrade:drafts -- --dry-run
npm run upgrade:drafts -- --apply
```

The stored original upload remains an archive. This update does not rewrite third-party source PDFs or declare mathematical/syllabus verification automatically.
