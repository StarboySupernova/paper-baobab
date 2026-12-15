import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  questionText,
  questionMarks,
  readerStats,
  getTranscriptionIssues,
} from "../shared/reader.mjs";
import { structureText } from "../shared/extract.mjs";
import { getAdminReviewIssues } from "../shared/admin-review.mjs";
import { originalContentRepair } from "../shared/restore-original.mjs";
import {
  studentPreviewResource,
  previewAssetIds,
  validPreviewMessage,
  PREVIEW_CONTENT,
} from "../shared/student-preview.mjs";

test("marks are recognised at either end without removing mathematical notation", () => {
  assert.deepEqual(questionText("[2 marks] Solve $3x+7=22$."), {
    text: "Solve $3x+7=22$.",
    marks: 2,
  });
  assert.deepEqual(questionText("Factorise $x^2-4$. [3]"), {
    text: "Factorise $x^2-4$.",
    marks: 3,
  });
  assert.equal(questionMarks({ prompt: "[2 marks] Solve ." }), 2);
  assert.equal(questionMarks({ marks: 4, prompt: "[2 marks] Solve ." }), 4);
  assert.equal(
    questionMarks({ subparts: [{ marks: 2 }, { prompt: "Calculate. [3]" }] }),
    5,
  );
});
test("reader totals distinguish known marks and actual solutions", () => {
  assert.deepEqual(
    readerStats([
      { marks: 2, solution: "Working" },
      { marks: 3, subparts: [{ solution: "Working" }] },
    ]),
    { count: 2, marks: 5, completeMarks: true, solutions: 2 },
  );
  assert.equal(
    readerStats([{ prompt: "A question with no mark allocation" }])
      .completeMarks,
    false,
  );
});
test("obvious missing expressions are flagged for correction instead of being treated as valid maths", () => {
  const doc = {
    questions: [
      { number: "1", prompt: "[2 marks] Solve ." },
      { number: "2", prompt: "Factorise and hence solve ." },
      { number: "3", prompt: "Solve the simultaneous equations and ." },
    ],
  };
  assert.equal(getTranscriptionIssues(doc).length, 3);
  assert.ok(
    getAdminReviewIssues(doc).some((issue) =>
      issue.code.startsWith("transcription:"),
    ),
  );
  assert.equal(
    getTranscriptionIssues({ questions: [{ prompt: "Solve $x+1=2$." }] })
      .length,
    0,
  );
});
test("PDF question structuring preserves the new mark labels and reports text-layer losses", () => {
  const result = structureText(
    "Mathematics\nQuestion 1 [2 marks] Solve .\nQuestion 2 Factorise $x^2-4$. [3 marks]",
    "fixture.pdf",
  );
  assert.equal(result.questions[0].marks, 2);
  assert.equal(result.questions[1].marks, 3);
  assert.ok(
    result.warnings.some((warning) =>
      warning.includes("missing a mathematical expression"),
    ),
  );
});
test("restoring the supplied original returns exact mathematical content as an unapproved draft repair", async () => {
  const all = JSON.parse(
    await readFile(
      new URL("../content/printables/sources.json", import.meta.url),
    ),
  );
  const source = all.find((resource) => resource.slug === "algebra-practice");
  const target = {
    _id: "pb-upload-fixture",
    origin: "original",
    title: "admin's edited title",
    description: "admin's edited description",
  };
  const before = structuredClone(target);
  const repair = originalContentRepair(source, target);
  assert.deepEqual(target, before);
  assert.equal(repair.questions.length, 4);
  assert.match(repair.questions[0].prompt, /\$3x\+7=22\$/);
  assert.ok(repair.questions.every((question) => question.solution));
  assert.equal(repair.reviewState, "review");
  assert.deepEqual(repair.checks, {});
  assert.equal(repair.reviewedBy, undefined);
  assert.equal(repair.title, undefined);
  assert.equal(getTranscriptionIssues(repair).length, 0);
});
test("student preview projects content and assets without exporting approval snapshots, notes or tokens", () => {
  const doc = {
    title: "Draft",
    slug: { current: "draft" },
    content: "Question text",
    reviewNotes: "PRIVATE NOTE",
    reviewSnapshot: "PRIVATE SNAPSHOT",
    SANITY_API_TOKEN: "PRIVATE TOKEN",
    original: { asset: { _ref: "file-1" } },
    pageImages: [{ asset: { _ref: "image-1" } }],
    questions: [
      {
        number: "1",
        prompt: "Solve $x=2$.",
        diagrams: [{ asset: { _ref: "image-1" }, alt: "Diagram" }],
      },
    ],
  };
  const assets = [
    { _id: "file-1", url: "https://cdn.sanity.io/files/test.pdf" },
    { _id: "image-1", url: "https://cdn.sanity.io/images/test.png" },
  ];
  const resource = studentPreviewResource(doc, assets);
  const text = JSON.stringify(resource);
  assert.deepEqual(previewAssetIds(doc), ["file-1", "image-1"]);
  assert.equal(resource.originalUrl, assets[0].url);
  assert.equal(resource.questions[0].diagrams[0].url, assets[1].url);
  assert.ok(!text.includes("PRIVATE"));
});
test("draft preview accepts only the correct opener, Studio origin and one-time token", () => {
  const opener = {};
  const options = {
    opener,
    studioOrigin: "http://localhost:3333",
    token: "one-time-token",
  };
  const event = {
    source: opener,
    origin: options.studioOrigin,
    data: {
      type: PREVIEW_CONTENT,
      token: options.token,
      resource: { title: "Draft", questions: [] },
    },
  };
  assert.equal(validPreviewMessage(event, options), true);
  assert.equal(validPreviewMessage({ ...event, source: {} }, options), false);
  assert.equal(
    validPreviewMessage(
      { ...event, origin: "https://untrusted.example" },
      options,
    ),
    false,
  );
  assert.equal(
    validPreviewMessage(
      { ...event, data: { ...event.data, token: "wrong-token" } },
      options,
    ),
    false,
  );
  assert.equal(validPreviewMessage(event, { ...options, opener: null }), false);
  const cyclic = { title: "Cyclic", questions: [] };
  cyclic.self = cyclic;
  assert.equal(
    validPreviewMessage(
      { ...event, data: { ...event.data, resource: cyclic } },
      options,
    ),
    false,
  );
});
