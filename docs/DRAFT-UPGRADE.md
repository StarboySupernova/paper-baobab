# Upgrade the existing bundled drafts

The earlier seed importer preserves existing records. This separate upgrade command prepares the clean edition for existing bundled drafts. It requires the installed Importer Fix, Node 24, the existing local root Sanity environment and the already supplied PDFs; no new dependency or paid OCR is used.

## Inspect first

```sh
npm run upgrade:drafts -- --dry-run
```

The default command without flags also performs a dry run. Its output contains:

- UPGRADE: an existing owned draft has the original mathematics, but needs clean labels, student PDF or page images.
- KEEP: the clean edition is already installed, or there is no existing draft to upgrade.
- DUPLICATE: the same paper is already published under another ID, such as the uploaded algebra exercise. This tool leaves that publication and the older duplicate draft alone. Continue maintaining the published copy; leave the old duplicate unpublished.
- BLOCKED: a saved question, solution, mark, instruction, diagram or classification differs. No selected draft is updated while any conflict remains. Retain those edits and prepare a matching revised PDF, or select an unaffected original with `--only`.

The dry run reads Sanity records but makes no uploads, document writes, approvals, publications or local backup files. It inspects authenticated drafts, so use the existing server-only token in local `.env`, never a browser or Vercel write token.

## Apply a checked plan

For a one-resource pilot:

```sh
npm run upgrade:drafts -- --dry-run --only number-practice
npm run upgrade:drafts -- --apply --only number-practice
```

For the complete conflict-free plan:

```sh
npm run upgrade:drafts -- --apply
```

Before uploading, the command saves the affected draft/publication records in a private local `.paper-baobab-backups/upgrade-drafts-<timestamp>/sanity-before.json`. Keep that folder out of Git. The backup contains editorial records, but no API token.

It verifies each clean PDF and immutable source against the supplied manifest, compares the draft's mathematical content against that source, and preserves titles, slugs, descriptions, year, topics, syllabus metadata, editor notes and uploaded-source assets. A locally edited title is retained; the attached supplied PDF keeps its original printed title. Classification must still match the identified original. Only known old Paper Baobab boilerplate is replaced; this is not an AI rewrite of the questions.

Each update is conditional on the exact saved draft revision. Concurrent edits stop that update rather than being overwritten. Errors identify the resource and backup; earlier completed draft upgrades are retained. Rerunning the command skips clean editions already attached. Assets uploaded before an interrupted update can remain in Sanity.

The updated drafts move to Awaiting admin review with previous approval cleared and all checklist confirmations reset. No published document, topic or syllabus record is modified. This tool does not delete the older duplicate algebra draft, publish a paper, regenerate PDFs from new mathematics or change the site's public-data projection.

## Finish in Studio

Open the hosted Studio's Drafts perspective, then Awaiting admin review. Inspect the questions, Preview unpublished changes and Student PDF. Complete the human review checklist, approve the checked revision and publish it. Publication triggers the existing Vercel deploy hook. Review and publication remain separate from this upgrade.
