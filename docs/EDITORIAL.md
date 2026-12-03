# Client editing and publication

1. Open Studio with the invited client's account.
2. Create a resource directly, import structured JSON, or bulk-upload PDFs. Uploads and AI-assisted materials begin as drafts; uploaded files remain public assets by URL.
3. For PDFs, run the extraction worker and wait for **needs-review**. Open the resource's **Edit & review** form and **Original PDF** view. Sanity split panes or a separate original-PDF tab allow side-by-side correction.
4. Correct text, mathematical notation, question/subpart boundaries, marks and page references. Every question belongs to its parent document; `sourcePaper` can point to a complete paper when questions are copied into a topic exercise. Preserve original numbering and source attribution.
5. Confirm exam board, qualification, subject, precise syllabus version, year/session/component and topic slugs. Do not call a resource aligned until the relevant syllabus has been checked. Classify origin as genuine past paper, official specimen, or Paper Baobab original.
6. Confirm rights: owned original, exact CC BY edition, written permission, or external link only. Licensed resources require the source URL and licence/permission URL. Link-only entries must not contain republished questions, body text or PDF assets. Use **Marking guide** for independent suggested marking and **Marking scheme** only when the official source and rights support it.
7. Complete every client review checkbox: mathematics, syllabus/level, wording, diagrams, marking, difficulty, balance and rights. For an inapplicable item, confirm its non-applicability rather than leaving it unchecked. Write review notes where needed.
8. Choose **Send for client review**, then **Approve this revision**. This records the signed-in reviewer's identity and an exact canonical snapshot of all relevant content and source fields. Approval is not inferred from generated content or an imported flag.
9. Choose **Publish**. The normal Sanity publish action and validation are preserved, but publication is disabled until approval is current. Changing a reviewed question, diagram, file, metadata, attribution or related paper invalidates that approval; review and approve again.
10. Rebuild/redeploy the student website. The build uses Sanity's published perspective and independently validates the same approval snapshot. A published item with stale/missing approval or unsupported rights is omitted.

This is a single-client editorial workflow. It does not require paid Sanity tasks, releases or custom roles. An administrator or write-capable API token remains trusted; use only the client's invited account and keep tokens out of public code.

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
