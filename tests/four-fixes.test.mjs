import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { checks, snapshot, canPublish } from "../shared/review.mjs";
import { getAdminReviewIssues, canApproveAdminReview, requestAdminReview } from "../shared/admin-review.mjs";
import { getReviewProgress } from "../shared/review-workflow.mjs";
import { hasRepublishedContent, studentReadingResource } from "../shared/resource-rights.mjs";
import { studentPreviewResource } from "../shared/student-preview.mjs";
import { isAdministrator } from "../shared/studio-access.mjs";
import { mergeTopics } from "../shared/topics.mjs";
import { planStructuredImport, importStructuredResources } from "../shared/structured-import.mjs";

const confirmed = () => Object.fromEntries(checks.map((key) => [key, true]));
const resource = (overrides = {}) => ({
  _id: "drafts.four-fixes", _rev: "one", title: "Equation practice",
  slug: { current: "equation-practice" }, kind: "Topic questions", origin: "original",
  board: "ZIMSEC", qualification: "O Level", subject: "Mathematics", syllabus: "Mapping pending",
  rights: "own", attribution: "Paper Baobab Original", reviewState: "review", checks: confirmed(),
  ...overrides,
});
const link = (overrides = {}) => resource({
  rights: "link-only", externalOnly: true, sourceUrl: "https://example.com/paper", ...overrides,
});
const approve = (doc) => ({ ...doc, reviewState: "approved", reviewedBy: "Admin", reviewSnapshot: snapshot(doc) });

// Execute the real schema's custom validation with Sanity's declaration helpers
// stubbed. This suite needs neither a Sanity installation nor CMS credentials.
function schemaValidation() {
  const source = readFileSync(new URL("../studio/schemas/index.js", import.meta.url), "utf8")
    .replace(/^import\s[\s\S]*?;\r?\n/gm, "")
    .replace("export const schemaTypes", "const schemaTypes");
  const types = vm.runInNewContext(source + "\nschemaTypes", {
    defineType: (value) => value, defineField: (value) => value,
    YearInput: () => {}, isAdministrator, hasRepublishedContent,
  });
  return types.find((type) => type.name === "resource").validation({ custom: (validate) => validate });
}

test("link-only page images are rejected by schema, approval and static-publication guards", () => {
  const validate = schemaValidation();
  for (const field of ["pageImages", "printablePages"]) {
    const doc = link({ [field]: [{ asset: { _ref: "image-preserved" } }] });
    assert.match(validate(doc), /page images/);
    assert.ok(getAdminReviewIssues(doc).some((issue) => issue.code === "linkOnlyContent"));
    assert.equal(canApproveAdminReview(doc, "Admin"), false);
    assert.equal(canPublish(approve(doc)), false);
  }
  assert.equal(validate(link()), true);
  assert.equal(canApproveAdminReview(link(), "Admin"), true);
  assert.equal(canPublish(approve(link())), true);
});

test("link-only restrictions retain all existing PDF, text and question checks", () => {
  for (const fields of [
    { original: { asset: { _ref: "file-original" } } },
    { printable: { asset: { _ref: "file-clean" } } },
    { content: "Copied text" }, { questions: [{ number: "1", prompt: "Read this" }] },
    { pageImageUrls: ["https://example.com/page.png"] },
  ]) assert.equal(canPublish(approve(link(fields))), false);
  const owned = resource({ pageImages: [{ asset: { _ref: "image-owned" } }] });
  assert.equal(canPublish(approve(owned)), true);
});

test("link-only reader and private preview expose the source link without hosted pages or questions", () => {
  const doc = link({
    externalOnly: false, content: "Copied text", questions: [{ number: "1", prompt: "Copied question" }],
    original: { asset: { _ref: "file-source" } }, originalUrl: "https://example.com/source.pdf",
    pageImages: [{ asset: { _ref: "image-source" } }], pageImageUrls: ["https://example.com/page.png"],
    extractedIntroduction: "Uncorrected source text",
  });
  const before = structuredClone(doc);
  const reading = studentReadingResource(doc);
  assert.equal(reading.externalOnly, true);
  assert.equal(reading.sourceUrl, doc.sourceUrl);
  assert.equal(hasRepublishedContent(reading), false);
  assert.equal(reading.extractedIntroduction, undefined);
  const preview = studentPreviewResource(doc, [
    { _id: "file-source", url: doc.originalUrl }, { _id: "image-source", url: doc.pageImageUrls[0] },
  ]);
  assert.equal(preview.externalOnly, true);
  assert.equal(preview.originalUrl, undefined);
  assert.deepEqual(preview.questions, []);
  assert.deepEqual(preview.pageImageUrls, []);
  assert.equal(preview.content, undefined);
  assert.deepEqual(doc, before);
});

test("published topic edits replace bundled text while retaining decorative styling", () => {
  const bundled = [{ slug: "algebra", title: "Old title", description: "Old text", color: "coral", formula: "x²" }];
  const before = structuredClone(bundled);
  const result = mergeTopics(bundled, [{ slug: "algebra", title: "CMS title", description: "CMS text" }]);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0], { ...bundled[0], title: "CMS title", description: "CMS text" });
  assert.deepEqual(bundled, before);
});

test("cleared CMS topic descriptions stay cleared and new topics join bundled fallbacks", () => {
  const bundled = [{ slug: "algebra", title: "Algebra", description: "Old text" }];
  const result = mergeTopics(bundled, [
    { slug: "algebra", title: "New title", description: null },
    { slug: "vectors", title: "Vectors", description: "New subject" },
  ]);
  assert.equal(result[0].description, "");
  assert.equal(result[1].slug, "vectors");
  assert.equal(result[1].color, "violet");
  assert.deepEqual(mergeTopics(bundled), bundled);
});

test("the real Gatsby page builder uses published topic edits and excludes invalid link-only pages", async () => {
  const require = createRequire(import.meta.url);
  const Module = require("node:module"), realFs = require("node:fs");
  const filename = fileURLToPath(new URL("../web/gatsby-node.js", import.meta.url));
  const oldLoad = Module._load, cached = require.cache[filename];
  const prior = { CONTENT_MODE: process.env.CONTENT_MODE, SANITY_PROJECT_ID: process.env.SANITY_PROJECT_ID };
  const invalid = approve(link({ slug: { current: "invalid-link" }, pageImages: [{ asset: { _ref: "image-source" } }] }));
  const clean = approve(link({ slug: { current: "source-link" }, extractedIntroduction: "Private working text" }));
  const pages = [];
  try {
    process.env.CONTENT_MODE = "production";
    process.env.SANITY_PROJECT_ID = "offline-test";
    delete require.cache[filename];
    Module._load = function (name, ...args) {
      if (name === "fs") return { ...realFs, rmSync() {}, mkdirSync() {}, copyFileSync() { throw Error("No demo PDF copies expected"); } };
      if (name === "@sanity/client") return { createClient: () => ({
        fetch: async (query) => query.includes('_type=="topic"')
          ? [{ slug: "algebra", title: "Published algebra title", description: "Published description" }]
          : [invalid, clean],
      }) };
      return oldLoad.call(this, name, ...args);
    };
    await require(filename).createPages({ actions: { createPage: (page) => pages.push(page) }, reporter: { warn() {} } });
  } finally {
    Module._load = oldLoad;
    delete require.cache[filename];
    if (cached) require.cache[filename] = cached;
    for (const [key, value] of Object.entries(prior)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
  assert.equal(pages.find((page) => page.path === "/topics/algebra/").context.topic.title, "Published algebra title");
  assert.equal(pages.some((page) => page.path === "/resources/invalid-link/"), false);
  assert.equal(pages.find((page) => page.path === "/resources/source-link/").context.resource.extractedIntroduction, undefined);
});

function reviewStore(initial) {
  let doc = structuredClone(initial), calls = 0;
  return {
    get document() { return doc; }, get calls() { return calls; },
    patch(id) {
      calls++;
      const patch = {
        ifRevisionId(rev) { assert.equal(rev, doc._rev); return patch; },
        set(values) { doc = { ...doc, ...values }; return patch; },
        unset(keys) { for (const key of keys) delete doc[key]; return patch; },
        async commit() { assert.equal(id, doc._id); return doc; },
      };
      return patch;
    },
  };
}

test("requesting a new review after an approved revision changes resets all eight confirmations", async () => {
  const changed = { ...approve(resource()), description: "Changed after approval" };
  const before = structuredClone(changed);
  assert.equal(canPublish(changed), false);
  const client = reviewStore(changed);
  assert.equal(await requestAdminReview(client, changed), true);
  assert.equal(getReviewProgress(client.document).remaining, 8);
  assert.equal(canApproveAdminReview(client.document, "Admin"), false);
  for (const field of ["reviewSnapshot", "reviewedBy", "reviewedAt"]) assert.equal(client.document[field], undefined);
  assert.equal(client.document.description, changed.description);
  assert.deepEqual(changed, before);
});

test("resuming an already queued review preserves saved checklist progress without writing", async () => {
  const doc = resource({ checks: { mathematics: true, wording: true, diagrams: true } });
  const client = reviewStore(doc);
  assert.equal(await requestAdminReview(client, doc), false);
  assert.equal(client.calls, 0);
  assert.equal(getReviewProgress(client.document).remaining, 5);
});

const row = (slug, extra = {}) => ({ title: "Practice " + slug, kind: "Topic questions", ...(slug ? { slug } : {}), ...extra });
function importStore(initial = []) {
  const documents = new Map(initial.map((doc) => [doc._id, structuredClone(doc)]));
  let fetches = 0, commits = 0, failure = "";
  return {
    documents,
    get fetches() { return fetches; }, get commits() { return commits; },
    set failure(value) { failure = value; },
    withConfig() { return this; },
    async fetch(query) {
      if (query.includes('importJob')) return [];
      fetches++;
      return [...documents.values()].map((doc) => ({ _id: doc._id, slug: doc.slug }));
    },
    transaction() {
      const pending = [];
      const transaction = {
        createIfNotExists(doc) { pending.push(doc); return transaction; },
        async commit() {
          commits++;
          const fail = failure; failure = "";
          if (fail === "before") throw Error("Batch rejected");
          for (const doc of pending) if (!documents.has(doc._id)) documents.set(doc._id, structuredClone(doc));
          if (fail === "after") throw Error("Response lost after commit");
        },
      };
      return transaction;
    },
  };
}

test("an invalid later JSON record causes no reads, writes or partial first record", async () => {
  const client = importStore();
  await assert.rejects(importStructuredResources(client, [row("first"), { kind: "Topic questions" }]), /Resource 2/);
  assert.equal(client.fetches, 0);
  assert.equal(client.commits, 0);
  assert.equal(client.documents.size, 0);
});

test("valid JSON resources commit together as unapproved drafts and repeated imports retain them", async () => {
  const client = importStore();
  const rows = [row("first", { reviewState: "approved", checks: confirmed(), reviewedBy: "Injected", reviewSnapshot: "Injected" }), row("second")];
  assert.deepEqual(await importStructuredResources(client, rows), { imported: 2, retained: 0 });
  assert.equal(client.commits, 1);
  for (const doc of client.documents.values()) {
    assert.ok(doc._id.startsWith("drafts."));
    assert.equal(doc.reviewState, "draft");
    assert.deepEqual(doc.checks, {});
    assert.equal(doc.reviewedBy, undefined);
    assert.equal(doc.reviewSnapshot, undefined);
  }
  assert.deepEqual(await importStructuredResources(client, rows), { imported: 0, retained: 2 });
  assert.equal(client.commits, 1);
  assert.equal(client.documents.size, 2);
});

test("a failed atomic commit leaves no partial batch and can be retried", async () => {
  const client = importStore(); client.failure = "before";
  const rows = [row("first"), row("second")];
  await assert.rejects(importStructuredResources(client, rows), /Batch rejected/);
  assert.equal(client.documents.size, 0);
  assert.deepEqual(await importStructuredResources(client, rows), { imported: 2, retained: 0 });
  assert.equal(client.documents.size, 2);
});

test("a lost response after commit can be retried without creating duplicates or overwriting edits", async () => {
  const client = importStore(); client.failure = "after";
  const rows = [row("first"), row("second")];
  await assert.rejects(importStructuredResources(client, rows), /Response lost/);
  const existing = [...client.documents.values()][0];
  existing.title = "Administrator's later edit";
  assert.deepEqual(await importStructuredResources(client, rows), { imported: 0, retained: 2 });
  assert.equal(client.documents.size, 2);
  assert.equal(client.documents.get(existing._id).title, "Administrator's later edit");
});

test("legacy drafts and published documents with matching slugs are retained", async () => {
  const legacy = [{ _id: "drafts.old-random-id", slug: { current: "first" }, title: "Keep my edit" },
    { _id: "published-id", slug: { current: "second" }, title: "Published" }];
  const client = importStore(legacy);
  assert.deepEqual(await importStructuredResources(client, [row("first"), row("second"), row("third")]), { imported: 1, retained: 2 });
  assert.equal(client.documents.size, 3);
  assert.equal(client.documents.get("drafts.old-random-id").title, "Keep my edit");
});

test("JSON without slugs has repeatable identities even when object keys are reordered", async () => {
  const a = { title: "Practice", kind: "Topic questions", questions: [{ number: "1", prompt: "Solve $x=2$.", subparts: [{ label: "a", prompt: "Show working" }] }] };
  const b = { questions: [{ subparts: [{ prompt: "Show working", label: "a" }], prompt: "Solve $x=2$.", number: "1" }], kind: "Topic questions", title: "Practice" };
  const [left] = await planStructuredImport([a]), [right] = await planStructuredImport([b]);
  assert.equal(left._id, right._id);
  const client = importStore();
  await importStructuredResources(client, [a]);
  assert.deepEqual(await importStructuredResources(client, [b]), { imported: 0, retained: 1 });
});

test("duplicate slugs, invalid nested records and oversized batches fail before contacting Sanity", async () => {
  for (const rows of [
    [row("same"), row("same")], [row("bad/slug")], [row("bad", { questions: {} })],
    [row("bad", { questions: [null] })], [row("bad", { questions: [{ subparts: [null] }] })],
    Array.from({ length: 101 }, (_, index) => row("row-" + index)),
  ]) {
    const client = importStore();
    await assert.rejects(importStructuredResources(client, rows));
    assert.equal(client.fetches, 0);
    assert.equal(client.commits, 0);
  }
});

test("empty and wrapped JSON batches work without mutating the input", async () => {
  const client = importStore();
  assert.deepEqual(await importStructuredResources(client, []), { imported: 0, retained: 0 });
  assert.equal(client.fetches, 0);
  const input = { resources: [row("wrapped")] }, before = structuredClone(input);
  await importStructuredResources(client, input);
  assert.deepEqual(input, before);
});

import { checkBatch } from "../shared/security-policy.mjs";
test("the actual Studio JSON-upload handler delegates validation and atomic import", async () => {
  const source = readFileSync(new URL("../studio/components/BulkImport.jsx", import.meta.url), "utf8");
  const prefix = source.slice(0, source.indexOf("\n  return ("))
    .replace(/^import\s[\s\S]*?;\r?\n/gm, "")
    .replace("export default function BulkImport", "function BulkImport");
  const client = importStore();
  let delegations = 0;
  // Exercise the component's real event logic; its JSX view is outside this offline test.
  const component = new Function("checkBatch", "useClient", "useState", "useEffect", "importStructuredResources", "crypto",
    prefix + "\nreturn { upload }; }\nreturn BulkImport();")(
      checkBatch, () => client, (initial) => [initial, () => {}], () => {},
      async (...args) => { delegations++; return importStructuredResources(...args); }, globalThis.crypto,
    );
  const file = (rows) => ({ name: "resources.json", size: 100, text: async () => JSON.stringify(rows) });
  await component.upload([file([row("first"), { kind: "Topic questions" }])]);
  assert.equal(delegations, 1);
  assert.equal(client.documents.size, 0);
  await component.upload([file([row("first"), row("second")])]);
  await component.upload([file([row("first"), row("second")])]);
  assert.equal(client.documents.size, 2);
  assert.equal(client.commits, 1);
});
