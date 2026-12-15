import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { restoreBundledOriginal } from "../tools/restore-bundled-original.mjs";
import { assertRepairCanMerge } from "../shared/restore-original.mjs";
import { canPublish } from "../shared/review.mjs";
const actualState = JSON.parse(
  await readFile(
    new URL("./fixtures/algebra-repair-state.json", import.meta.url),
  ),
);
const source = JSON.parse(
  await readFile(
    new URL("../content/printables/sources.json", import.meta.url),
  ),
).find((r) => r.slug === "algebra-practice");
const originalBytes = await readFile(
  new URL("../content/downloads/algebra-practice.pdf", import.meta.url),
);
const sha1 = (bytes) => createHash("sha1").update(bytes).digest("hex");
function fakeSanity(state, { conflict = false } = {}) {
  let draft = structuredClone(state.draft);
  const published = structuredClone(state.published);
  const assets = new Map([
    [
      draft.original.asset._ref,
      { _id: draft.original.asset._ref, sha1hash: sha1(originalBytes) },
    ],
  ]);
  const uploads = [];
  let commits = 0;
  const client = {
    getDocuments: async () => [
      structuredClone(draft),
      structuredClone(published),
    ],
    getDocument: async (id) => structuredClone(assets.get(id)),
    assets: {
      upload: async (type, bytes) => {
        assert.ok(Buffer.isBuffer(bytes));
        assert.ok(
          type === "file"
            ? bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))
            : bytes.subarray(1, 4).toString() === "PNG",
        );
        const asset = {
          _id: type + "-" + sha1(bytes) + (type === "file" ? "-pdf" : "-png"),
          sha1hash: sha1(bytes),
        };
        assets.set(asset._id, asset);
        uploads.push(type);
        return asset;
      },
    },
    patch: (id) => {
      assert.equal(id, draft._id);
      let revision,
        values,
        unset = [];
      const patch = {
        ifRevisionId: (r) => ((revision = r), patch),
        set: (v) => ((values = structuredClone(v)), patch),
        unset: (keys) => ((unset = keys), patch),
        commit: async () => {
          assert.equal(revision, draft._rev);
          if (conflict) {
            const error = Error("Revision conflict: draft changed");
            error.statusCode = 409;
            throw error;
          }
          draft = { ...draft, ...values, _rev: "next-revision" };
          for (const key of unset) delete draft[key];
          commits++;
          return structuredClone(draft);
        },
      };
      return patch;
    },
    create: async () =>
      assert.fail("The existing draft must be retained and revision-patched"),
  };
  return {
    client,
    uploads,
    get draft() {
      return draft;
    },
    published,
    get commits() {
      return commits;
    },
  };
}
async function tempBackup(t) {
  const dir = await mkdtemp(path.join(tmpdir(), "paper-baobab-resume-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return pathToFileURL(dir + path.sep);
}

test("the exact failing draft has original maths and only recognised legacy instruction wording", () => {
  assert.equal(actualState.draft.reviewState, "approved");
  assert.equal(actualState.draft.questions.length, 4);
  assert.equal(
    assertRepairCanMerge({ ...actualState, source }),
    "original-mathematics",
  );
});
test("a real mathematical or instruction edit still receives a precise protected-field error", () => {
  const math = structuredClone(actualState.draft);
  math.questions[0].prompt = "Solve $x+1=999$.";
  assert.throws(
    () => assertRepairCanMerge({ ...actualState, draft: math, source }),
    /Question 1: prompt/,
  );
  const wording = structuredClone(actualState.draft);
  wording.content += "\n\nAnswer only the first question.";
  assert.throws(
    () => assertRepairCanMerge({ ...actualState, draft: wording, source }),
    /Reading content \/ instructions/,
  );
});
test("the complete repair handles the failing state, renders both PDF pages and queues only the draft", async (t) => {
  const api = fakeSanity(actualState);
  const beforePublished = structuredClone(api.published);
  const beforeDraft = structuredClone(api.draft);
  const logs = [];
  const backupDir = await tempBackup(t);
  await restoreBundledOriginal({
    slug: "algebra-practice",
    client: api.client,
    backupDir,
    log: (message) => logs.push(message),
  });
  assert.deepEqual(api.uploads, ["file", "image", "image"]);
  assert.equal(api.commits, 1);
  assert.equal(api.draft.reviewState, "review");
  assert.deepEqual(api.draft.checks, {});
  assert.equal(api.draft.reviewedBy, undefined);
  assert.equal(api.draft.reviewSnapshot, undefined);
  assert.equal(canPublish(api.draft), false);
  assert.deepEqual(api.published, beforePublished);
  assert.deepEqual(api.draft.original, beforeDraft.original);
  for (const field of [
    "title",
    "slug",
    "description",
    "year",
    "topics",
    "reviewNotes",
  ])
    assert.deepEqual(api.draft[field], beforeDraft[field]);
  assert.ok(api.draft.questions.every((q) => q.solution));
  assert.deepEqual(
    api.draft.questions.map((q) => q.prompt),
    source.questions.map((q) => q.prompt),
  );
  assert.equal(api.draft.printablePages.length, 2);
  assert.ok(api.draft.printable.asset._ref);
  assert.ok(!/client checking|AI-assisted/.test(api.draft.content));
  assert.ok(
    logs.some((message) =>
      message.includes("already contains the original mathematics"),
    ),
  );
  assert.ok(logs.some((message) => message.startsWith("Restored 4")));
  const saved = JSON.parse(
    await readFile(new URL("sanity-before.json", backupDir)),
  );
  assert.deepEqual(saved.draft, beforeDraft);
  assert.deepEqual(saved.published, beforePublished);
  // A retry must not upload again or erase any new review state.
  const approved = api.draft;
  approved.reviewState = "approved";
  approved.checks = { mathematics: true };
  approved.reviewedBy = "Current reviewer";
  const repeatBefore = structuredClone(approved);
  await restoreBundledOriginal({
    slug: "algebra-practice",
    client: api.client,
    backupDir,
    log: () => {},
  });
  assert.equal(api.commits, 1);
  assert.deepEqual(api.uploads, ["file", "image", "image"]);
  assert.deepEqual(api.draft, repeatBefore);
});
test("a real draft maths change prevents every asset upload and document mutation", async (t) => {
  const state = structuredClone(actualState);
  state.draft.questions[0].marks = 99;
  const api = fakeSanity(state);
  const before = structuredClone(api.draft);
  await assert.rejects(
    restoreBundledOriginal({
      slug: "algebra-practice",
      client: api.client,
      backupDir: await tempBackup(t),
      log: () => {},
    }),
    /Question 1: marks/,
  );
  assert.equal(api.commits, 0);
  assert.deepEqual(api.uploads, []);
  assert.deepEqual(api.draft, before);
});
test("a concurrent revision change cannot overwrite the draft or published resource", async (t) => {
  const api = fakeSanity(actualState, { conflict: true });
  const before = structuredClone(api.draft);
  const published = structuredClone(api.published);
  await assert.rejects(
    restoreBundledOriginal({
      slug: "algebra-practice",
      client: api.client,
      backupDir: await tempBackup(t),
      log: () => {},
    }),
    /Revision conflict/,
  );
  assert.equal(api.commits, 0);
  assert.deepEqual(api.draft, before);
  assert.deepEqual(api.published, published);
});
