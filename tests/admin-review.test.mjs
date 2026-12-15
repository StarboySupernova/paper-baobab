import test from "node:test";
import assert from "node:assert/strict";
import { requestAdminReview, approveAdminReview, canApproveAdminReview } from "../shared/admin-review.mjs";
import { canPublish, checks } from "../shared/review.mjs";

const draft = () => ({
  _id: "drafts.admin-review-fixture", _rev: "revision-1", title: "Original equation practice",
  slug: { current: "original-equation-practice" }, kind: "Topic questions", origin: "original",
  board: "ZIMSEC", qualification: "O Level", subject: "Mathematics", syllabus: "Mapping pending",
  rights: "own", attribution: "Paper Baobab original test fixture", reviewState: "draft", checks: {},
  questions: [{ number: "1", prompt: "Solve $x+1=2$.", marks: 1, solution: "$x=1$." }],
});
function store(initial, { conflict = false } = {}) {
  let document = structuredClone(initial), calls = 0;
  return {
    get document() { return document; }, get calls() { return calls; },
    patch(id) {
      calls++;
      let expected, values = {}, removals = [];
      const patch = {
        ifRevisionId(value) { expected = value; return patch; },
        set(value) { values = value; return patch; },
        unset(value) { removals = value; return patch; },
        async commit() {
          assert.equal(id, document._id);
          if (conflict || expected !== document._rev)
            throw Object.assign(Error("The draft changed"), { statusCode: 409 });
          document = { ...document, ...values, _rev: "revision-2" };
          for (const key of removals) delete document[key];
          return document;
        },
      };
      return patch;
    },
  };
}

test("requesting admin review moves only the draft to review and clears stale approval", async () => {
  const doc = { ...draft(), reviewSnapshot: "stale", reviewedBy: "Previous reviewer", reviewedAt: "old" };
  const client = store(doc);
  assert.equal(await requestAdminReview(client, doc), true);
  assert.equal(client.document.reviewState, "review");
  assert.equal(client.document.reviewSnapshot, undefined);
  assert.equal(client.document.reviewedBy, undefined);
  assert.equal(client.document.reviewedAt, undefined);
  assert.deepEqual(client.document.questions, doc.questions);
});
test("already queued review is a no-op, including resources placed there by extraction", async () => {
  const doc = { ...draft(), reviewState: "review" }; const client = store(doc);
  assert.equal(await requestAdminReview(client, doc), false);
  assert.equal(client.calls, 0);
});
test("review actions cannot mutate a published document directly", async () => {
  const doc = { ...draft(), _id: "published-fixture", reviewState: "review" }; const client = store(doc);
  await assert.rejects(() => requestAdminReview(client, doc), /create a draft/);
  await assert.rejects(() => approveAdminReview(client, doc, "Admin"), /create a draft/);
  assert.equal(client.calls, 0);
});
test("admin approval requires human checks, origin classification, source rights and reviewer identity", () => {
  const doc = { ...draft(), reviewState: "review", checks: Object.fromEntries(checks.map(k => [k, true])) };
  assert.equal(canApproveAdminReview(doc, "Admin"), true);
  for (const key of checks)
    assert.equal(canApproveAdminReview({ ...doc, checks: { ...doc.checks, [key]: false } }, "Admin"), false);
  assert.equal(canApproveAdminReview(doc, ""), false);
  assert.equal(canApproveAdminReview({ ...doc, origin: "unclassified" }, "Admin"), false);
  assert.equal(canApproveAdminReview({ ...doc, rights: "unknown" }, "Admin"), false);
  assert.equal(canApproveAdminReview({ ...doc, rights: "ccby", sourceUrl: "https://example.com/source" }, "Admin"), false);
});
test("approval records the exact revision and reviewer while subsequent content changes invalidate it", async () => {
  const doc = { ...draft(), reviewState: "review", checks: Object.fromEntries(checks.map(k => [k, true])) };
  const client = store(doc); await approveAdminReview(client, doc, "Collection admin");
  assert.equal(client.document.reviewState, "approved");
  assert.equal(client.document.reviewedBy, "Collection admin");
  assert.ok(!Number.isNaN(Date.parse(client.document.reviewedAt)));
  assert.equal(canPublish(client.document), true);
  assert.equal(canPublish({ ...client.document, title: "Changed after review" }), false);
  await assert.rejects(() => requestAdminReview(client, client.document), /already approved/);
});
test("a conflicting revision fails without changing the document or recording approval", async () => {
  const doc = { ...draft(), reviewState: "review", checks: Object.fromEntries(checks.map(k => [k, true])) };
  const client = store(doc, { conflict: true });
  await assert.rejects(() => approveAdminReview(client, doc, "Admin"), { statusCode: 409 });
  assert.deepEqual(client.document, doc);
  await assert.rejects(() => requestAdminReview(client, { ...doc, reviewState: "draft" }), { statusCode: 409 });
  assert.deepEqual(client.document, doc);
});
