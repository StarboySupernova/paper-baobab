import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { getTranscriptionIssues } from "../shared/reader.mjs";
import { structureText } from "../shared/extract.mjs";
import {
  resolveWebsiteUrl,
  buildWebsiteUrl,
  previewOrigins,
} from "../shared/site-url.mjs";
import {
  assertRepairCanMerge,
  originalContentRepair,
  sourceSignature,
} from "../shared/restore-original.mjs";
import { snapshot, canPublish, checks } from "../shared/review.mjs";
import { studentPreviewResource } from "../shared/student-preview.mjs";
const all = JSON.parse(
  await readFile(
    new URL("../content/printables/sources.json", import.meta.url),
  ),
);
const source = all.find((r) => r.slug === "algebra-practice");

test("question 4 missing measurements and appended solutions are correction blockers", () => {
  const resource = {
    questions: [
      {
        number: "4",
        prompt:
          "A rectangle has width cm and length cm. Its area is . Find its dimensions. DRAFT - AWAITING admin review | Not an official examination paper 1 PAPER BAOBAB / ORIGINAL COLLECTION Suggested worked solutions Question 1 Subtract : (M1).",
      },
    ],
  };
  assert.equal(getTranscriptionIssues(resource).length, 1);
  assert.equal(getTranscriptionIssues(source).length, 0);
});
test("a separate solutions page cannot be appended to the final question", () => {
  const result = structureText(
    "Question 1 [2 marks] Solve $x=2$.\nDRAFT - AWAITING admin review | Not an official examination paper 1\n\f\nPAPER BAOBAB / ORIGINAL COLLECTION\nSuggested worked solutions\nQuestion 1 Subtract $2$.",
    "fixture.pdf",
  );
  assert.equal(result.questions.length, 1);
  assert.equal(result.questions[0].prompt, "Solve $x=2$.");
  assert.ok(
    result.warnings.some((w) => w.includes("separate worked-solutions")),
  );
});
test("hosted Studio uses the current website domain, including custom domains and preview deployments", () => {
  for (const origin of [
    "https://paper-baobab.vercel.app",
    "https://paperbaobab.co.zw",
    "https://review-123.vercel.app",
  ])
    assert.equal(
      resolveWebsiteUrl({
        location: {
          origin,
          hostname: new URL(origin).hostname,
          pathname: "/studio/structure",
        },
        configuredUrl: "http://localhost:3000",
      }),
      origin,
    );
});
test("separately hosted Studio requires a website address and never falls back to localhost", () => {
  const location = {
    origin: "https://editor.sanity.studio",
    hostname: "editor.sanity.studio",
    pathname: "/structure",
  };
  assert.equal(
    resolveWebsiteUrl({ location, configuredUrl: "http://localhost:3000" }),
    null,
  );
  assert.equal(
    resolveWebsiteUrl({
      location,
      configuredUrl: "http://localhost:3000",
      registeredUrl: "https://paperbaobab.co.za",
    }),
    "https://paperbaobab.co.za",
  );
  assert.equal(
    resolveWebsiteUrl({
      location: {
        origin: "http://localhost:3333",
        hostname: "localhost",
        pathname: "/structure",
      },
    }),
    "http://localhost:3000",
  );
});
test("hosting metadata supports Vercel custom domains while private previews accept the configured or shared origin", () => {
  assert.equal(
    buildWebsiteUrl({
      VERCEL: "1",
      SITE_URL: "http://localhost:3000",
      VERCEL_PROJECT_PRODUCTION_URL: "paperbaobab.co.za",
    }),
    "https://paperbaobab.co.za",
  );
  assert.deepEqual(
    previewOrigins("https://editor.sanity.studio", "https://paperbaobab.co.za"),
    ["https://paperbaobab.co.za", "https://editor.sanity.studio"],
  );
});
test("repair permits metadata-only draft edits but protects different mathematical edits", () => {
  const published = {
    _id: "pb-upload-fixture",
    origin: "original",
    content: "Old intro",
    questions: [{ number: "1", prompt: "Solve ." }],
  };
  const draft = {
    ...published,
    _id: "drafts.pb-upload-fixture",
    title: "My edited title",
    year: 2026,
    description: "My edited description",
    topics: ["algebra", "geometry"],
  };
  const before = structuredClone(draft);
  assert.doesNotThrow(() => assertRepairCanMerge({ draft, published, source }));
  const repair = originalContentRepair(source, draft);
  assert.deepEqual(draft, before);
  assert.equal(repair.title, undefined);
  assert.equal(repair.description, undefined);
  assert.equal(repair.reviewState, "review");
  assert.deepEqual(repair.checks, {});
  assert.ok(repair.questions.every((q) => q.solution));
  assert.throws(
    () =>
      assertRepairCanMerge({
        draft: {
          ...draft,
          questions: [{ number: "1", prompt: "Solve $x=10$." }],
        },
        published,
        source,
      }),
    /different question text/,
  );
});
test("a clean PDF and its page images are covered by approval and projected into private previews", () => {
  const r = {
    ...source,
    _id: "resource",
    slug: { current: source.slug },
    reviewState: "approved",
    reviewedBy: "Admin",
    checks: Object.fromEntries(checks.map((k) => [k, true])),
  };
  r.reviewSnapshot = snapshot(r);
  assert.equal(canPublish(r), true);
  r.printable = {
    _type: "file",
    asset: { _type: "reference", _ref: "file-clean" },
  };
  r.printablePages = [{ asset: { _ref: "image-clean" } }];
  assert.equal(canPublish(r), false);
  r.reviewSnapshot = snapshot(r);
  assert.equal(canPublish(r), true);
  const preview = studentPreviewResource(r, [
    { _id: "file-clean", url: "https://cdn.sanity.io/clean.pdf" },
    { _id: "image-clean", url: "https://cdn.sanity.io/clean.png" },
  ]);
  assert.equal(preview.printableUrl, "https://cdn.sanity.io/clean.pdf");
  assert.deepEqual(preview.printablePageUrls, [
    "https://cdn.sanity.io/clean.png",
  ]);
  r.printable.asset._ref = "file-changed";
  assert.equal(canPublish(r), false);
});
test("all supplied clean PDFs match the structured originals and their binary manifest", async () => {
  const manifest = JSON.parse(
    await readFile(
      new URL("../content/printables/manifest.json", import.meta.url),
    ),
  );
  for (const r of all) {
    const hash = (value) => createHash("sha256").update(value).digest("hex");
    const pdf = await readFile(
      new URL("../content/printables/" + r.slug + ".pdf", import.meta.url),
    );
    assert.ok(pdf.subarray(0, 5).equals(Buffer.from("%PDF-")));
    assert.equal(hash(pdf), manifest[r.slug].pdfSha256);
    assert.equal(hash(sourceSignature(r)), manifest[r.slug].sourceSha256);
    assertCleanPrintableContent(r);
  }
});


// Match the content covered by the printable source/manifest. Descriptions and
// internal review metadata are not printed in the supplied student PDFs.
function assertCleanPrintableContent(resource) {
  const { title, board, qualification, subject, content, attribution, questions } = resource;
  assert.doesNotMatch(
    JSON.stringify({ title, board, qualification, subject, content, attribution, questions }),
    /AI-assisted|(?:client|admin) review/i,
    "The student printable content must not contain legacy draft/review labels.",
  );
}

test("printable checks allow internal review metadata but reject legacy wording in student content", () => {
  const resource = {
    ...source,
    description: "Original skills practice; suitability awaits admin review.",
    reviewNotes: "Awaiting admin review.",
  };
  assertCleanPrintableContent(resource);
  for (const phrase of ["AI-assisted", "client review", "admin review"]) {
    assert.throws(() => assertCleanPrintableContent({ ...resource, content: phrase }), { code: "ERR_ASSERTION" });
    assert.throws(() => assertCleanPrintableContent({ ...resource, attribution: phrase }), { code: "ERR_ASSERTION" });
    assert.throws(() => assertCleanPrintableContent({
      ...resource,
      questions: [{ ...resource.questions[0], prompt: phrase }],
    }), { code: "ERR_ASSERTION" });
  }
});
