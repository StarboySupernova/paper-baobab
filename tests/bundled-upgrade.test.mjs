import test from "node:test";
import assert from "node:assert/strict";
import {
  readFile,
  writeFile,
  mkdir,
  mkdtemp,
  rm,
  stat,
  readdir,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { digest } from "../shared/bundled-seed.mjs";
import {
  mathematicalDifferences,
  planDraftUpgrade,
} from "../shared/bundled-upgrade.mjs";
import {
  upgradeBundledDrafts,
  parseUpgradeArgs,
} from "../tools/upgrade-bundled-drafts.mjs";

const root = new URL("../", import.meta.url);
const sources = JSON.parse(
  await readFile(new URL("content/printables/sources.json", root), "utf8"),
);
const oldAlgebra = await readFile(
  new URL("content/downloads/algebra-practice.pdf", root),
);
const prepared = await Promise.all(
  sources.map(async (source) => {
    const pdf = await readFile(
      new URL("content/printables/" + source.slug + ".pdf", root),
    );
    const printableRef = "file-" + digest("sha1", pdf) + "-pdf";
    return {
      source,
      slug: source.slug,
      id: source._id.replace(/^drafts\./, ""),
      pdf,
      printableRef,
      fileRefs: [printableRef],
    };
  }),
);
function oldDraft(source) {
  const d = structuredClone(source);
  d._rev = "seeded-revision-" + source.slug;
  d.slug = { _type: "slug", current: source.slug };
  d.content = d.content.replace(
    "Marks for each question appear in square brackets.",
    "Suggested marks are provisional and await client checking.",
  );
  d.attribution =
    "Paper Baobab. AI-assisted original draft; awaiting admin review.";
  d.questions = d.questions.map((q) => ({
    ...q,
    _type: "question",
    sourceReference: "Paper Baobab original; AI-assisted draft",
  }));
  d.original = {
    _type: "file",
    asset: { _type: "reference", _ref: "file-" + "a".repeat(40) + "-pdf" },
  };
  d.pageImages = [
    {
      _type: "image",
      _key: "old-page",
      asset: { _ref: "image-" + "b".repeat(40) + "-920x1300-png" },
    },
  ];
  d.description = "Keep my edited description";
  d.title = "My edited title: " + d.title;
  d.year = 2027;
  d.topics = ["algebra", "geometry"];
  d.reviewState = "approved";
  d.checks = { mathematics: true };
  d.reviewSnapshot = "Old approval";
  d.reviewedBy = "Previous reviewer";
  d.reviewedAt = "2026-12-01";
  d.reviewNotes = "Keep this editor note";
  return d;
}
const publishedAlgebra = {
  _id: "pb-upload-" + digest("sha256", oldAlgebra).slice(0, 32),
  _type: "resource",
  _rev: "published-revision",
  title: "algebra practice",
  slug: { current: "published-algebra" },
  reviewState: "approved",
  printable: { asset: { _ref: prepared[0].printableRef } },
};
function fakeClient(initial = []) {
  const docs = new Map(initial.map((doc) => [doc._id, structuredClone(doc)]));
  const writes = [],
    uploads = [];
  const client = {
    docs,
    writes,
    uploads,
    async fetch(query, params) {
      assert.ok(params.ids.length);
      assert.ok(params.refs.length);
      return [...docs.values()].map((d) => structuredClone(d));
    },
    async getDocuments(ids) {
      return ids.map((id) =>
        docs.has(id) ? structuredClone(docs.get(id)) : null,
      );
    },
    assets: {
      async upload(type, bytes) {
        uploads.push({ type, bytes });
        return {
          _id:
            type +
            "-" +
            digest("sha1", bytes) +
            (type === "file" ? "-pdf" : "-920x1300-png"),
        };
      },
    },
    patch(id) {
      assert.ok(
        id.startsWith("drafts."),
        "published documents must never be patched",
      );
      let rev, values, unset;
      const patch = {
        ifRevisionId(value) {
          rev = value;
          return patch;
        },
        set(value) {
          values = value;
          return patch;
        },
        unset(value) {
          unset = value;
          return patch;
        },
        async commit() {
          const current = docs.get(id);
          if (!current || current._rev !== rev)
            throw Object.assign(Error("Revision conflict"), {
              statusCode: 409,
            });
          const next = {
            ...current,
            ...structuredClone(values),
            _rev: current._rev + "-upgraded",
          };
          for (const key of unset) delete next[key];
          docs.set(id, next);
          writes.push({ id, rev, values, unset });
          return next;
        },
      };
      return patch;
    },
  };
  return client;
}
async function withBackup(fn) {
  const folder = await mkdtemp(join(tmpdir(), "pb-upgrade-test-"));
  const backupDir = pathToFileURL(folder + "/backup/");
  try {
    return await fn(backupDir, folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

test("known legacy wording upgrades without losing metadata, review notes or source archives", async () => {
  const draft = oldDraft(sources[1]);
  assert.deepEqual(mathematicalDifferences(sources[1], draft), []);
  const before = JSON.stringify(draft);
  const [p] = planDraftUpgrade([prepared[1]], [draft]);
  assert.equal(p.status, "upgrade");
  assert.doesNotMatch(p.cleanFields.content, /client checking/);
  assert.equal(p.cleanFields.attribution, "Paper Baobab Original");
  assert.equal(JSON.stringify(draft), before);
});

test("question, solution, mark, subpart, diagram and instruction edits are explicit conflicts", () => {
  const base = oldDraft(sources[1]);
  const changes = [
    (d) => (d.questions[0].prompt += " Changed question"),
    (d) => (d.questions[0].solution += " Changed solution"),
    (d) => d.questions[0].marks++,
    (d) => d.questions[0].subparts.push({ label: "a", prompt: "New part" }),
    (d) =>
      (d.questions[0].diagrams = [{ asset: { _ref: "image-new-diagram" } }]),
    (d) => (d.content += "\nNew authored instruction"),
  ];
  for (const mutate of changes) {
    const d = structuredClone(base);
    mutate(d);
    const [p] = planDraftUpgrade([prepared[1]], [d]);
    assert.equal(p.status, "blocked");
    assert.match(p.message, /preserved/);
  }
});

test("classification changes and missing revisions block the existing draft", () => {
  for (const change of [
    { board: "Cambridge" },
    { rights: "unknown" },
    { origin: "past-paper" },
    { _rev: undefined },
  ]) {
    const [p] = planDraftUpgrade(
      [prepared[1]],
      [{ ...oldDraft(sources[1]), ...change }],
    );
    assert.equal(p.status, "blocked");
  }
});

test("a published matching algebra edition prevents upgrading the old duplicate draft", () => {
  const draft = oldDraft(sources[0]);
  const [p] = planDraftUpgrade([prepared[0]], [draft, publishedAlgebra]);
  assert.equal(p.status, "duplicate");
  assert.match(p.message, /already published/);
});

test("the full dry run finds 13 upgrades and retains the matching publication without writes or local backup", async () => {
  const client = fakeClient([...sources.map(oldDraft), publishedAlgebra]);
  await withBackup(async (backupDir, folder) => {
    const result = await upgradeBundledDrafts({
      client,
      backupDir,
      log() {},
      render() {
        throw Error("Dry run must not render");
      },
    });
    assert.equal(result.upgrade, 13);
    assert.equal(result.duplicate, 1);
    assert.equal(result.updated, 0);
    assert.equal(client.writes.length, 0);
    assert.equal(client.uploads.length, 0);
    assert.deepEqual(await readdir(folder), []);
  });
});

test("the real PDF upgrade saves a protected backup, clears approval and preserves all metadata and publications", async () => {
  const draft = oldDraft(sources[1]);
  const sameIdPublication = {
    ...structuredClone(draft),
    _id: draft._id.replace(/^drafts\./, ""),
    _rev: "publication-to-preserve",
  };
  const client = fakeClient([draft, sameIdPublication, publishedAlgebra]);
  await withBackup(async (backupDir) => {
    const result = await upgradeBundledDrafts({
      client,
      apply: true,
      only: ["number-practice"],
      backupDir,
      log() {},
    });
    assert.equal(result.updated, 1);
    const next = client.docs.get(draft._id);
    assert.equal(next.reviewState, "review");
    assert.deepEqual(next.checks, {});
    for (const key of [
      "title",
      "slug",
      "description",
      "year",
      "topics",
      "original",
      "pageImages",
      "reviewNotes",
    ])
      assert.deepEqual(next[key], draft[key]);
    for (const key of ["reviewedBy", "reviewedAt", "reviewSnapshot"])
      assert.equal(next[key], undefined);
    assert.equal(next.printable.asset._ref, prepared[1].printableRef);
    assert.ok(next.printablePages.length > 0);
    assert.doesNotMatch(JSON.stringify(next.questions), /AI-assisted/);
    assert.deepEqual(client.docs.get(sameIdPublication._id), sameIdPublication);
    assert.deepEqual(client.docs.get(publishedAlgebra._id), publishedAlgebra);
    const backup = JSON.parse(
      await readFile(new URL("sanity-before.json", backupDir), "utf8"),
    );
    assert.deepEqual(
      backup.documents.find((d) => d._id === draft._id),
      draft,
    );
    assert.equal(
      (await stat(new URL("sanity-before.json", backupDir))).mode & 0o777,
      0o600,
    );
    assert.ok(
      client.uploads
        .filter((u) => u.type === "image")
        .every((u) =>
          u.bytes
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
        ),
    );
    const uploadCount = client.uploads.length,
      writeCount = client.writes.length;
    const again = await upgradeBundledDrafts({
      client,
      apply: true,
      only: ["number-practice"],
      log() {},
    });
    assert.equal(again.updated, 0);
    assert.equal(client.uploads.length, uploadCount);
    assert.equal(client.writes.length, writeCount);
  });
});

test("one mathematical conflict prevents all selected draft updates and all uploads", async () => {
  const records = sources.map(oldDraft);
  records[2].questions[0].marks++;
  const client = fakeClient(records);
  const before = JSON.stringify([...client.docs]);
  await withBackup(async (backupDir, folder) => {
    await assert.rejects(
      upgradeBundledDrafts({ client, apply: true, backupDir, log() {} }),
      /No assets were uploaded/,
    );
    assert.equal(client.uploads.length, 0);
    assert.equal(client.writes.length, 0);
    assert.equal(JSON.stringify([...client.docs]), before);
    assert.deepEqual(await readdir(folder), []);
  });
});

test("a concurrent edit before processing stops before any upload", async () => {
  const client = fakeClient([oldDraft(sources[1])]);
  const get = client.getDocuments;
  client.getDocuments = async (ids) => {
    const d = client.docs.get(ids[0]);
    d._rev = "edited-since-plan";
    return get(ids);
  };
  await withBackup(async (backupDir) => {
    await assert.rejects(
      upgradeBundledDrafts({
        client,
        apply: true,
        only: ["number-practice"],
        backupDir,
        log() {},
      }),
      /changed after the plan/,
    );
    assert.equal(client.uploads.length, 0);
    assert.equal(client.writes.length, 0);
  });
});

test("revision checks preserve a mathematical edit made while page assets upload", async () => {
  const draft = oldDraft(sources[1]),
    client = fakeClient([draft, publishedAlgebra]);
  const upload = client.assets.upload;
  client.assets.upload = async (...args) => {
    const current = client.docs.get(draft._id);
    current._rev = "new-editor-revision";
    current.questions[0].prompt = "My new question";
    return upload(...args);
  };
  await withBackup(async (backupDir) => {
    await assert.rejects(
      upgradeBundledDrafts({
        client,
        apply: true,
        only: ["number-practice"],
        backupDir,
        log() {},
        render: async () => [Buffer.from("mock-page")],
      }),
      /Revision conflict/,
    );
    assert.equal(client.writes.length, 0);
    assert.equal(
      client.docs.get(draft._id).questions[0].prompt,
      "My new question",
    );
    assert.deepEqual(client.docs.get(publishedAlgebra._id), publishedAlgebra);
  });
});

test("asset failure preserves the draft and retry completes without touching publications", async () => {
  const draft = oldDraft(sources[1]),
    client = fakeClient([draft, publishedAlgebra]);
  const upload = client.assets.upload;
  let fail = true;
  client.assets.upload = async (...args) => {
    if (args[0] === "image" && fail) {
      fail = false;
      throw Error("Image service failed");
    }
    return upload(...args);
  };
  await withBackup(async (backupDir) => {
    const options = {
      client,
      apply: true,
      only: ["number-practice"],
      backupDir,
      log() {},
      render: async () => [Buffer.from("mock-page")],
    };
    await assert.rejects(upgradeBundledDrafts(options), /Image service failed/);
    assert.deepEqual(client.docs.get(draft._id), draft);
    const done = await upgradeBundledDrafts(options);
    assert.equal(done.updated, 1);
    assert.deepEqual(client.docs.get(publishedAlgebra._id), publishedAlgebra);
  });
});

test("published-only and missing resources are retained rather than receiving new duplicates", () => {
  const published = { ...oldDraft(sources[1]), _id: prepared[1].id };
  assert.equal(planDraftUpgrade([prepared[1]], [published])[0].status, "keep");
  assert.equal(planDraftUpgrade([prepared[1]], [])[0].status, "keep");
});

test("a backup error prevents every asset upload and draft patch", async () => {
  const client = fakeClient([oldDraft(sources[1])]);
  await withBackup(async (backupDir) => {
    await writeFile(new URL("../occupied-file", backupDir), "Do not overwrite");
    const occupied = new URL("../occupied-file/", backupDir);
    await assert.rejects(
      upgradeBundledDrafts({
        client,
        apply: true,
        only: ["number-practice"],
        backupDir: occupied,
        log() {},
      }),
    );
    assert.equal(client.uploads.length, 0);
    assert.equal(client.writes.length, 0);
  });
});

test("a damaged clean PDF is rejected before reading CMS records or creating a backup", async () => {
  const folder = await mkdtemp(join(tmpdir(), "pb-upgrade-invalid-"));
  const fixtureRoot = pathToFileURL(folder + "/");
  try {
    await mkdir(new URL("content/printables/", fixtureRoot), {
      recursive: true,
    });
    await writeFile(
      new URL("content/printables/sources.json", fixtureRoot),
      JSON.stringify(sources),
    );
    await writeFile(
      new URL("content/printables/manifest.json", fixtureRoot),
      await readFile(new URL("content/printables/manifest.json", root)),
    );
    await writeFile(
      new URL("content/printables/number-practice.pdf", fixtureRoot),
      "%PDF-changed",
    );
    const client = fakeClient();
    let fetched = false;
    client.fetch = async () => {
      fetched = true;
      throw Error("Must not reach the API");
    };
    await assert.rejects(
      upgradeBundledDrafts({
        client,
        root: fixtureRoot,
        only: ["number-practice"],
        apply: true,
        log() {},
      }),
      /manifest does not match/,
    );
    assert.equal(fetched, false);
    assert.equal(client.uploads.length, 0);
    assert.equal(client.writes.length, 0);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("CLI defaults to a dry run and requires an explicit apply flag for mutations", () => {
  assert.deepEqual(parseUpgradeArgs([]), { apply: false, only: [] });
  assert.deepEqual(parseUpgradeArgs(["--apply", "--only", "number-practice"]), {
    apply: true,
    only: ["number-practice"],
  });
  for (const args of [
    ["--apply", "--dry-run"],
    ["--only"],
    ["--only", ","],
    ["--force"],
    ["--publish"],
  ])
    assert.throws(() => parseUpgradeArgs(args));
});

test("legacy description wording is corrected without re-rendering or re-uploading an already clean PDF", async () => {
  const source = sources[1],
    doc = structuredClone(source);
  doc._rev = "wording-revision";
  doc.slug = { current: source.slug };
  doc.description =
    "Original skills practice; alignment awaits client review. Keep my note.";
  doc.printable = {
    _type: "file",
    asset: { _type: "reference", _ref: prepared[1].printableRef },
  };
  doc.printablePages = [
    {
      _type: "image",
      _key: "keep-page",
      asset: {
        _type: "reference",
        _ref: "image-" + "b".repeat(40) + "-920x1300-png",
      },
    },
  ];
  doc.reviewNotes = "Keep this admin note";
  doc.reviewSnapshot = "old";
  const client = fakeClient([doc]);
  const [plan] = planDraftUpgrade([prepared[1]], [doc]);
  assert.equal(plan.status, "upgrade");
  assert.equal(plan.needsAssets, false);
  await withBackup(async (backupDir) => {
    await upgradeBundledDrafts({
      client,
      only: ["number-practice"],
      apply: true,
      backupDir,
      log() {},
      render() {
        throw Error("Existing clean assets must be reused");
      },
    });
  });
  const next = client.docs.get(doc._id);
  assert.equal(
    next.description,
    "Original skills practice; alignment awaits admin review. Keep my note.",
  );
  assert.deepEqual(next.printable, doc.printable);
  assert.deepEqual(next.printablePages, doc.printablePages);
  assert.deepEqual(next.questions, doc.questions);
  assert.equal(next.reviewNotes, doc.reviewNotes);
  assert.equal(next.reviewSnapshot, undefined);
  assert.deepEqual(next.checks, {});
  assert.equal(next.reviewState, "review");
  assert.equal(client.uploads.length, 0);
  assert.equal(client.writes.length, 1);
  assert.equal(planDraftUpgrade([prepared[1]], [next])[0].status, "keep");
});
