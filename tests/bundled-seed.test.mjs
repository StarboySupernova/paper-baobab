import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import {
  digest,
  normalizeBundledOriginal,
  findExistingResource,
  planBundledImport,
  makeResourceDraft,
} from "../shared/bundled-seed.mjs";
import { sourceSignature } from "../shared/restore-original.mjs";
import { seedBundledContent, parseSeedArgs } from "../tools/seed.mjs";

const root = new URL("../", import.meta.url);
const readJson = async (name) =>
  JSON.parse(await readFile(new URL(name, root), "utf8"));
const sources = await readJson("content/printables/sources.json");
const manifest = await readJson("content/printables/manifest.json");
// Exercise known legacy fixtures, rather than requiring the user's editable collection to stay unchanged.
const drafts = sources.map((source) => {
  const row = structuredClone(source);
  row.attribution =
    "Paper Baobab. AI-assisted original draft; awaiting admin review.";
  row.content = row.content.replace(
    "Marks for each question appear in square brackets.",
    "Suggested marks are provisional and await  checking.",
  );
  if (row.slug === "o-level-mathematics-practice-01")
    row.content += "\n\nAI-assisted draft awaiting admin review.";
  for (const question of row.questions)
    question.sourceReference = "Paper Baobab original; AI-assisted draft";
  return row;
});
const archived = await readFile(
  new URL("content/downloads/algebra-practice.pdf", root),
);
const pdfs = new Map(
  await Promise.all(
    drafts.map(async (r) => [
      r.slug,
      await readFile(new URL("content/printables/" + r.slug + ".pdf", root)),
    ]),
  ),
);
const liveAlgebra = {
  _id: "pb-upload-" + digest("sha256", archived).slice(0, 32),
  _type: "resource",
  title: "algebra practice",
  slug: { current: "pb-upload-custom-algebra" },
  reviewState: "approved",
  reviewedBy: "Existing administrator",
  reviewNotes: "Retain this review",
  description: "Existing edited description",
  questions: [{ prompt: "An administrator's saved content" }],
  original: { asset: { _ref: "file-" + digest("sha1", archived) + "-pdf" } },
};

const fixturePath = await mkdtemp(join(tmpdir(), "pb-seed-fixture-"));
const fixtureRoot = pathToFileURL(fixturePath + "/");
after(async () => {
  await rm(fixturePath, { recursive: true, force: true });
});
await mkdir(new URL("content/printables/", fixtureRoot), { recursive: true });
await mkdir(new URL("content/downloads/", fixtureRoot), { recursive: true });
for (const [name, data] of [
  ["content/drafts.json", drafts],
  ["content/printables/sources.json", sources],
  ["content/printables/manifest.json", manifest],
  ["content/topics.json", await readJson("content/topics.json")],
  ["content/syllabuses.json", await readJson("content/syllabuses.json")],
])
  await writeFile(new URL(name, fixtureRoot), JSON.stringify(data));
for (const [slug, pdf] of pdfs)
  await writeFile(
    new URL("content/printables/" + slug + ".pdf", fixtureRoot),
    pdf,
  );
await writeFile(
  new URL("content/downloads/algebra-practice.pdf", fixtureRoot),
  archived,
);
const runSeed = (options) =>
  seedBundledContent({ root: fixtureRoot, ...options });

function fakeClient(initial = []) {
  const docs = new Map(initial.map((doc) => [doc._id, structuredClone(doc)]));
  const uploads = [],
    writes = [];
  const client = {
    docs,
    uploads,
    writes,
    async fetch(query) {
      assert.match(query, /versions/);
      return [...docs.values()].map((d) => structuredClone(d));
    },
    async getDocuments(ids) {
      return ids.map((id) =>
        docs.has(id) ? structuredClone(docs.get(id)) : null,
      );
    },
    async create(doc) {
      assert.ok(
        doc._id.startsWith("drafts."),
        "no published records may be created",
      );
      if (docs.has(doc._id))
        throw Object.assign(Error("Already exists"), { statusCode: 409 });
      writes.push(structuredClone(doc));
      docs.set(doc._id, structuredClone(doc));
      return doc;
    },
    async createIfNotExists(doc) {
      return docs.has(doc._id) ? docs.get(doc._id) : client.create(doc);
    },
    assets: {
      async upload(type, bytes, options) {
        assert.ok(Buffer.isBuffer(bytes));
        uploads.push({ type, bytes, options });
        return {
          _id:
            type +
            "-" +
            digest("sha1", bytes) +
            (type === "file" ? "-pdf" : "-920x1300-png"),
        };
      },
    },
  };
  return client;
}
function plan(overrides = {}) {
  return planBundledImport({
    drafts,
    sources,
    manifest,
    existing: [],
    loadPrintable: async (slug) => pdfs.get(slug),
    loadOriginal: async (slug) =>
      slug === "algebra-practice" ? archived : null,
    ...overrides,
  });
}

test("all 14 editable originals normalize to the exact clean PDF source without modifying local data", async () => {
  const before = JSON.stringify(drafts);
  const result = await plan();
  assert.equal(result.length, 14);
  assert.ok(
    result.every((r) => r.status === "create"),
    JSON.stringify(result.filter((r) => r.status !== "create")),
  );
  for (const item of result) {
    assert.equal(digest("sha256", item.pdf), manifest[item.slug].pdfSha256);
    assert.equal(
      digest("sha256", sourceSignature(item.resource)),
      manifest[item.slug].sourceSha256,
    );
    assert.doesNotMatch(
      item.resource.attribution,
      /AI-assisted|client review/i,
    );
    assert.ok(
      item.resource.questions.every(
        (q) => q.sourceReference === "Paper Baobab Original",
      ),
    );
  }
  assert.equal(JSON.stringify(drafts), before);
});

test("normalization retains meaningful custom credit and rejects third-party originals", () => {
  const custom = {
    ...drafts[0],
    attribution: "Paper Baobab Original. Diagram credited to the illustrator.",
  };
  const copy = normalizeBundledOriginal(custom);
  assert.equal(copy.attribution, custom.attribution);
  assert.throws(
    () => normalizeBundledOriginal({ ...custom, rights: "ccby" }),
    /owned/,
  );
  assert.throws(
    () => normalizeBundledOriginal({ ...custom, origin: "past-paper" }),
    /owned/,
  );
});

test("existing IDs, slugs and exact file fingerprints retain records across draft/published perspectives", async () => {
  const row = drafts[0];
  for (const existing of [
    { _id: row._id, _type: "resource" },
    { _id: row._id.replace("drafts.", ""), _type: "resource" },
    { _id: "different-id", _type: "resource", slug: { current: row.slug } },
    liveAlgebra,
    {
      _id: "different-upload",
      _type: "resource",
      printable: {
        asset: { _ref: "file-" + digest("sha1", pdfs.get(row.slug)) + "-pdf" },
      },
    },
  ]) {
    const result = await plan({ drafts: [row], existing: [existing] });
    assert.equal(result[0].status, "retain");
  }
  assert.equal(
    findExistingResource(
      [
        {
          _id: "versions.release." + row._id,
          _type: "resource",
          slug: row.slug,
        },
      ],
      row,
    ),
    null,
  );
  assert.equal(
    findExistingResource(
      [{ _id: "unrelated", _type: "resource", title: row.title }],
      row,
    ),
    null,
  );
});

test("a full dry run retains the uploaded algebra and performs zero rendering, asset uploads or document writes", async () => {
  const client = fakeClient([liveAlgebra]);
  const before = JSON.stringify([...client.docs]);
  const result = await runSeed({
    client,
    dryRun: true,
    log() {},
    renderPages() {
      throw Error("Dry runs cannot render");
    },
  });
  assert.equal(result.planned, 13);
  assert.equal(result.retained, 1);
  assert.equal(result.created, 0);
  assert.equal(client.uploads.length, 0);
  assert.equal(client.writes.length, 0);
  assert.equal(JSON.stringify([...client.docs]), before);
});

test("the full import renders real clean PDFs, creates only fresh drafts and is safe to repeat after editor changes", async () => {
  const client = fakeClient([liveAlgebra]);
  const before = structuredClone(client.docs.get(liveAlgebra._id));
  const result = await runSeed({ client, log() {} });
  assert.equal(result.created, 13);
  assert.equal(result.retained, 1);
  const newResources = client.writes.filter((d) => d._type === "resource");
  assert.equal(newResources.length, 13);
  for (const doc of newResources) {
    assert.equal(doc.reviewState, "draft");
    assert.deepEqual(doc.checks, {});
    for (const field of [
      "reviewedBy",
      "reviewedAt",
      "reviewSnapshot",
      "reviewNotes",
      "original",
    ])
      assert.equal(doc[field], undefined);
    assert.ok(doc.printablePages.length > 0);
    const upload = client.uploads.find(
      (u) =>
        u.type === "file" &&
        u.options.filename === doc.slug.current + "-student.pdf",
    );
    assert.equal(
      digest("sha256", upload.bytes),
      manifest[doc.slug.current].pdfSha256,
    );
    assert.equal(
      doc.printable.asset._ref,
      "file-" + digest("sha1", upload.bytes) + "-pdf",
    );
    assert.doesNotMatch(doc.attribution, /AI-assisted|client review/i);
    for (const q of doc.questions)
      assert.equal(q.sourcePaper._ref, doc._id.replace(/^drafts\./, ""));
  }
  assert.ok(
    client.uploads
      .filter((u) => u.type === "image")
      .every((u) =>
        u.bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
      ),
  );
  assert.ok(client.writes.every((d) => d._id.startsWith("drafts.")));
  assert.deepEqual(client.docs.get(liveAlgebra._id), before);
  client.docs.get("drafts.pb-number-practice").description =
    "An administrator's later edit";
  client.docs.get("drafts.pb-number-practice").questions[0].prompt =
    "An edited mathematical question";
  const saved = JSON.stringify([...client.docs]);
  const uploadCount = client.uploads.length,
    writeCount = client.writes.length;
  const again = await runSeed({ client, log() {} });
  assert.equal(again.created, 0);
  assert.equal(again.retained, 14);
  assert.equal(client.uploads.length, uploadCount);
  assert.equal(client.writes.length, writeCount);
  assert.equal(JSON.stringify([...client.docs]), saved);
});

test("different local mathematics or damaged/missing clean PDFs block preflight without being overwritten", async () => {
  const changed = structuredClone(drafts[0]);
  changed.questions[0].prompt = "Solve $3x+7=23$.";
  let result = await plan({ drafts: [changed] });
  assert.equal(result[0].status, "blocked");
  assert.match(result[0].message, /Local questions/);
  assert.equal(changed.questions[0].prompt, "Solve $3x+7=23$.");
  result = await plan({
    drafts: [drafts[0]],
    loadPrintable: async () => Buffer.from("%PDF-changed"),
  });
  assert.equal(result[0].status, "blocked");
  assert.match(result[0].message, /manifest/);
  result = await plan({
    drafts: [drafts[0]],
    loadPrintable: async () => {
      throw Error("Clean edition missing");
    },
  });
  assert.equal(result[0].status, "blocked");
  assert.match(result[0].message, /missing/);
  const wrongSource = structuredClone(sources);
  wrongSource[0].questions[0].marks = 99;
  result = await plan({ drafts: [drafts[0]], sources: wrongSource });
  assert.equal(result[0].status, "blocked");
  assert.match(result[0].message, /source snapshot/);
});

test("one invalid item prevents every CMS write across the selected batch", async () => {
  const temp = await mkdtemp(join(tmpdir(), "pb-seed-preflight-"));
  const tempRoot = pathToFileURL(temp + "/");
  const client = fakeClient();
  try {
    await mkdir(new URL("content/printables/", tempRoot), { recursive: true });
    const altered = structuredClone(drafts);
    altered[1].questions[0].marks = 99;
    for (const [name, data] of [
      ["content/drafts.json", altered],
      ["content/printables/sources.json", sources],
      ["content/printables/manifest.json", manifest],
      ["content/topics.json", []],
      ["content/syllabuses.json", []],
    ])
      await writeFile(new URL(name, tempRoot), JSON.stringify(data));
    for (const [slug, pdf] of pdfs)
      await writeFile(
        new URL("content/printables/" + slug + ".pdf", tempRoot),
        pdf,
      );
    const before = await readFile(
      new URL("content/drafts.json", tempRoot),
      "utf8",
    );
    await assert.rejects(
      runSeed({ client, root: tempRoot, log() {} }),
      /preflight failed/,
    );
    assert.equal(client.uploads.length, 0);
    assert.equal(client.writes.length, 0);
    assert.equal(
      await readFile(new URL("content/drafts.json", tempRoot), "utf8"),
      before,
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("an asset error cannot create a partial resource or report successful import; retry resumes", async () => {
  const client = fakeClient([liveAlgebra]);
  const upload = client.assets.upload;
  let fail = true;
  client.assets.upload = async (...args) => {
    if (args[0] === "image" && fail) {
      fail = false;
      throw Error("Asset service unavailable");
    }
    return upload(...args);
  };
  const options = {
    client,
    only: ["number-practice"],
    log() {},
    renderPages: async () => [Buffer.from("mock-image")],
  };
  await assert.rejects(
    runSeed(options),
    /Stopped at number-practice: Asset service unavailable/,
  );
  assert.ok(!client.docs.has("drafts.pb-number-practice"));
  const result = await runSeed(options);
  assert.equal(result.created, 1);
  assert.deepEqual(client.docs.get(liveAlgebra._id), liveAlgebra);
});

test("a concurrent creation is retained, including its different mathematics", async () => {
  const client = fakeClient();
  const create = client.create;
  client.create = async (doc) => {
    if (doc._type === "resource") {
      client.docs.set(doc._id, {
        ...doc,
        questions: [{ prompt: "Concurrent editor's question" }],
      });
      throw Object.assign(Error("Already exists"), { statusCode: 409 });
    }
    return create(doc);
  };
  const result = await runSeed({
    client,
    only: ["number-practice"],
    log() {},
    renderPages: async () => [Buffer.from("mock-image")],
  });
  assert.equal(result.created, 0);
  assert.equal(result.retained, 1);
  assert.equal(
    client.docs.get("drafts.pb-number-practice").questions[0].prompt,
    "Concurrent editor's question",
  );
});

test("carried approval and uploaded-source fields cannot enter a new seeded draft", () => {
  const poisoned = {
    ...normalizeBundledOriginal(drafts[0]),
    reviewState: "approved",
    reviewedBy: "Not actually reviewed",
    reviewedAt: "2026-12-15",
    reviewSnapshot: "snapshot",
    reviewNotes: "Internal",
    checks: { mathematics: true },
    original: { asset: { _ref: "file-old-pdf" } },
  };
  const doc = makeResourceDraft(
    poisoned,
    "pb-algebra-practice",
    { asset: { _ref: "file-clean-pdf" } },
    [],
  );
  assert.equal(doc.reviewState, "draft");
  assert.deepEqual(doc.checks, {});
  for (const field of [
    "reviewedBy",
    "reviewedAt",
    "reviewSnapshot",
    "reviewNotes",
    "original",
  ])
    assert.equal(doc[field], undefined);
});

test("CLI supports a read-only plan and selected-resource pilot, while rejecting unknown options and resources", async () => {
  assert.deepEqual(
    parseSeedArgs(["--dry-run", "--only", "number-practice,geometry-practice"]),
    { dryRun: true, only: ["number-practice", "geometry-practice"] },
  );
  assert.throws(() => parseSeedArgs(["--only"]), /incomplete/);
  assert.throws(() => parseSeedArgs(["--only", ","]), /non-empty/);
  assert.throws(() => parseSeedArgs(["--publish"]), /Unknown/);
  await assert.rejects(
    plan({ only: ["../../outside"] }),
    /Unknown bundled resource/,
  );
  const result = await plan({ only: ["number-practice"] });
  assert.equal(result.length, 1);
  assert.equal(result[0].slug, "number-practice");
});
