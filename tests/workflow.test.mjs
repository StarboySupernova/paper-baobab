import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  snapshot,
  canPublish,
  checks,
  filterResources,
} from "../shared/review.mjs";
import {
  structureText,
  suggestMetadata,
  normalizeMathpix,
} from "../shared/extract.mjs";
const drafts = JSON.parse(
  await readFile(new URL("../content/drafts.json", import.meta.url)),
);
const approve = (doc) => ({
  ...doc,
  reviewState: "approved",
  checks: Object.fromEntries(checks.map((k) => [k, true])),
  reviewedBy: "Test reviewer",
  reviewSnapshot: snapshot(doc),
});
test("the entire bundled educational collection is excluded by the production guard", () => {
  assert.equal(drafts.length, 14);
  assert.equal(drafts.filter(canPublish).length, 0);
  assert.ok(drafts.every((r) => r.origin === "original" && r.rights === "own"));
});
test("approval applies to an exact content revision; changing a subpart, asset, metadata or solution invalidates it", () => {
  const doc = approve({
    ...drafts[0],
    questions: [
      {
        number: "1",
        prompt: "Solve x+1=2",
        marks: 2,
        subparts: [{ label: "a", prompt: "Show working" }],
        solution: "x=1",
      },
    ],
  });
  assert.equal(canPublish(doc), true);
  for (const changed of [
    { title: "New title" },
    { questions: [{ ...doc.questions[0], solution: "x=2" }] },
    {
      questions: [
        {
          ...doc.questions[0],
          subparts: [{ label: "a", prompt: "Altered question" }],
        },
      ],
    },
    { original: { asset: { _ref: "file-changed-pdf" } } },
    { attribution: "Different source" },
    { relatedSlug: "other-paper" },
  ])
    assert.equal(canPublish({ ...doc, ...changed }), false);
});
test("every human review check is required, even with a copied approval snapshot", () => {
  const doc = approve(drafts[0]);
  for (const check of checks)
    assert.equal(
      canPublish({ ...doc, checks: { ...doc.checks, [check]: false } }),
      false,
    );
});
test("unknown rights and unlicensed hosted copies cannot be published", () => {
  assert.equal(canPublish(approve({ ...drafts[0], rights: "unknown" })), false);
  assert.equal(
    canPublish(
      approve({
        ...drafts[0],
        rights: "ccby",
        sourceUrl: "https://example.com",
      }),
    ),
    false,
  );
  const link = {
    ...drafts[0],
    rights: "link-only",
    externalOnly: true,
    sourceUrl: "https://example.com",
    content: "",
    questions: [],
  };
  assert.equal(canPublish(approve(link)), true);
  assert.equal(
    canPublish(
      approve({ ...link, original: { asset: { _ref: "file-test-pdf" } } }),
    ),
    false,
  );
});
test("question extraction keeps source references, page order, parts and provisional marks", () => {
  const result = structureText(
    "Mathematics\n1 Solve x+2=5. [2]\n2 Find x.\n(a) 2x=8. [1]\n(b) 3x=9. [1]\f\n3 Find the mean. [3]",
    "test-original.pdf",
  );
  assert.equal(result.questions.length, 3);
  assert.equal(result.questions[1].subparts.length, 2);
  assert.equal(result.questions[1].marks, 2);
  assert.equal(result.questions[2].sourcePage, 2);
  assert.equal(result.questions[0].sourceReference, "test-original.pdf");
  assert.ok(result.warnings.length);
});
test("uncertain boundaries preserve the full extraction for manual correction", () => {
  const text = "Section A\nSolve this expression without numbered questions.";
  const result = structureText(text);
  assert.equal(result.content, text);
  assert.equal(result.questions.length, 0);
  assert.ok(result.warnings.some((w) => w.includes("No reliable")));
});
test("metadata remains a suggestion without invented syllabus alignment", () => {
  const meta = suggestMetadata(
    "ZIMSEC November 2024 Paper 2.pdf",
    "Find the area of a triangle",
  );
  assert.equal(meta.board, "ZIMSEC");
  assert.equal(meta.year, 2024);
  assert.equal(meta.syllabus, "Mapping pending");
  assert.ok(meta.topics.includes("geometry"));
});
test("combined board, qualification, topic and search filters return the correct original", () => {
  const result = filterResources(drafts, {
    board: "Cambridge",
    qualification: "IGCSE",
    topic: "algebra",
    q: "practice",
  });
  assert.deepEqual(
    result.map((r) => r.slug),
    ["igcse-algebra-practice"],
  );
  assert.equal(filterResources(drafts, { year: "2020" }).length, 0);
});
test("the mini paper total equals its declared marks", () => {
  const paper = drafts.find(
    (r) => r.slug === "o-level-mathematics-practice-01",
  );
  assert.equal(
    paper.questions.reduce((s, q) => s + q.marks, 0),
    23,
  );
});

test("Mathpix delimiters and page markers normalize for the reader without losing pagination", () => {
  const text = normalizeMathpix(String.raw`1 Solve \(x^2=4\). [2]
\pagebreak
2 Calculate \[2+2\]. [1]`);
  assert.ok(text.includes("$x^2=4$"));
  assert.ok(text.includes("$$2+2$$"));
  assert.equal(structureText(text).questions[1].sourcePage, 2);
});
