# admin editing and publication

1. Open Studio with the invited administrator's account. Your client is the collection administrator responsible for mathematical review.
   Edits save automatically; **Approve this revision** records human review and is separate from saving. The **Review readiness** panel at the top of **Edit & review** lists missing metadata, rights information and review confirmations. It updates as you edit. A description edit by itself does not complete those checks.
   The review panel is visible only to project Administrators in Studio. Approval and resource publication actions require that role; other invited users cannot edit the review checklist through this Studio. Students browse the separate public website and receive no editing access.
2. Create a resource directly, import structured JSON, or bulk-upload PDFs. Uploads and AI-assisted materials begin as drafts; uploaded files remain public assets by URL.
3. For PDFs, run the extraction worker and wait for **needs-review**. Open the resource's **Edit & review** form and **Uploaded source** view; use **Student PDF** for the clean downloadable edition. Sanity split panes or a separate original-PDF tab allow side-by-side correction.
4. Correct text, mathematical notation, question/subpart boundaries, marks and page references. Every question belongs to its parent document; `sourcePaper` can point to a complete paper when questions are copied into a topic exercise. Preserve original numbering and source attribution.
5. Confirm exam board, qualification, subject, precise syllabus version, year/session/component and topic slugs. Do not call a resource aligned until the relevant syllabus has been checked. Classify origin as genuine past paper, official specimen, or Paper Baobab original.
   Select the full year from the year dropdown, or leave it unspecified for an undated exercise. Existing invalid values such as `-4` are shown for correction; they are not silently changed or assigned an invented year. For the supplied algebra topic exercise, use **Topic questions** and **Paper Baobab original** rather than labelling it a genuine past examination.
6. Confirm rights: owned original, exact CC BY edition, written permission, or external link only. Licensed resources require the source URL and licence/permission URL. Link-only entries must not contain republished questions, body text or PDF assets. Use **Marking guide** for independent suggested marking and **Marking scheme** only when the official source and rights support it.
7. Open the **Admin review** field group and complete every checklist item: mathematics, syllabus/level, wording, diagrams, marking, difficulty, balance and rights. For an inapplicable item, confirm its non-applicability rather than leaving it unchecked. Write review notes where needed.
8. For a draft, choose **Send for admin review**. This changes its workflow state and adds it to **Awaiting admin review**; it does not send an email, assign another user, approve or publish it. Successful extraction already places a resource in this queue, so it does not need sending again. The request action is disabled when already awaiting review. **Approve this revision** becomes the primary action in this stage and remains disabled until the review checks, origin and source rights permit approval. Approval records the signed-in reviewer's identity and an exact canonical snapshot of all relevant content and source fields. Success and failure messages make each operation visible. Approval is not inferred from generated content or an imported flag.
9. Choose **Publish**. The normal Sanity publish action and validation are preserved, but publication is disabled until approval is current. Changing a reviewed question, diagram, file, metadata, attribution or related paper invalidates that approval; review and approve again.
10. Rebuild/redeploy the student website. The build uses Sanity's published perspective and independently validates the same approval snapshot. A published item with stale/missing approval or unsupported rights is omitted.
    **Preview student page** opens the normal published route. **Preview unpublished changes** opens the saved draft in the same reader before publication, clearly labelled as private. See [reader and preview setup](READER-UX.md).
    After publication, **Preview student page** appears above the form and in the document action menu. It uses the actual published version's slug, including while a newer draft is being edited. Approved drafts alone do not get a published link. The link points to the configured website; it does not rebuild or deploy it, so a new page can return 404 until the website refreshes its content.

The Studio link's public base address is `SANITY_STUDIO_SITE_URL` in `studio/.env`. The shared-origin `/studio/` build automatically uses the current domain. A separately hosted Studio reads Website settings or this variable and refuses a localhost fallback on a production domain. See [operations](OPERATIONS.md). This variable is public and contains no token. Start the local live collection with `CONTENT_MODE=production npm run dev`; restart it after publication to refresh the statically created resource pages.

This is a single-admin editorial workflow. It does not require paid Sanity tasks, releases or custom roles. An administrator or write-capable API token remains trusted; use only the admin's invited account and keep tokens out of public code.

The admin wording identifies the reviewer in this workflow; it does not add a separate permissions system. Requesting review only updates a draft and clears its previous approval fields. It never edits an existing published version directly. An approved revision proceeds to the normal Publish action; editing that revision invalidates its approval and requires a new review. Existing `reviewState` values and dataset records need no migration.

The explicit administrator checks apply to this Studio interface. Content Lake access is still controlled by Sanity project permissions. Keep write-capable membership and API tokens limited to trusted maintainers; a write-capable API client can bypass Studio UI rules. These changes do not provision a server-side review endpoint or custom dataset roles.

Example structured question:

```json
{
 "title":"Linear equations practice",
 "slug":"linear-equations-practice",
 "kind":"Topic questions",
 "origin":"original",
 "board":"ZIMSEC",
 "qualification":"O Level",
 "subject":"Mathematics",
 "syllabus":"Mapping pending",
 "topics":["algebra"],
 "rights":"own",
 "attribution":"Paper Baobab original draft; awaiting review.",
 "content":"## Try these first\n\nShow your working.",
 "questions":[{
  "number":"1",
  "prompt":"Solve $2x+3=11$.",
  "marks":2,
  "sourceReference":"Paper Baobab original",
  "subparts":[],
  "solution":"Subtract $3$: $2x=8$. Divide by $2$: $x=4$."
 }]
}
```

Upload an array containing such objects. Approval, publication state and reviewer identity in an input file are discarded. Sanity requires array item keys; the importers add them automatically.

Published status and pending drafts are separate. The review panel identifies when the displayed revision is already published. Any mathematical or printable-file correction creates a new revision for review, without changing the current student publication.
