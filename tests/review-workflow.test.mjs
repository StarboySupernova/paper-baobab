import test from "node:test";
import assert from "node:assert/strict";
import {
  getReviewWorkflow,
  focusAdminReview,
  reviewPanelId,
} from "../shared/review-workflow.mjs";
import { checks, snapshot } from "../shared/review.mjs";
import { adminReviewCopy } from "../shared/labels.mjs";

const draft = () => ({
  _id: "drafts.review-flow",
  _rev: "one",
  title: "Equation practice",
  slug: { current: "equation-practice" },
  kind: "Topic questions",
  origin: "original",
  board: "ZIMSEC",
  qualification: "O Level",
  subject: "Mathematics",
  syllabus: "Mapping pending",
  rights: "own",
  attribution: "Paper Baobab Original",
  reviewState: "draft",
  checks: {},
  questions: [
    { number: "1", prompt: "Solve $x+1=2$.", marks: 1, solution: "$x=1$." },
  ],
});
const reviewed = () => ({
  ...draft(),
  reviewState: "review",
  checks: Object.fromEntries(checks.map((k) => [k, true])),
});
function approved() {
  const d = { ...reviewed(), reviewState: "approved", reviewedBy: "Admin" };
  d.reviewSnapshot = snapshot(d);
  return d;
}
const admin = { administrator: true };
test("the saved draft has one send action; an already queued draft leads directly to its eight review checks", () => {
  const a = getReviewWorkflow(draft(), admin);
  assert.equal(a.stageLabel, "Draft");
  assert.equal(a.canRequest, true);
  assert.equal(a.canApprove, false);
  const b = getReviewWorkflow({ ...draft(), reviewState: "review" }, admin);
  assert.equal(b.stageLabel, "Admin review");
  assert.equal(b.alreadyQueued, true);
  assert.equal(b.canRequest, false);
  assert.equal(b.checkItems.length, 8);
  assert.equal(b.checked, 0);
  assert.equal(b.checksEditable, true);
  assert.match(b.next, /8 remaining/);
  assert.equal(b.canApprove, false);
  const c = getReviewWorkflow(reviewed(), admin);
  assert.equal(c.canApprove, true);
  assert.equal(c.canPublish, false);
  assert.match(c.next, /Approve this revision, then publish/);
});
test("approval and publication are separate, and a changed approved revision requires fresh review", () => {
  const d = approved(),
    a = getReviewWorkflow(d, admin);
  assert.equal(a.stageLabel, "Approved");
  assert.equal(a.canApprove, false);
  assert.equal(a.canPublish, true);
  const pub = { ...d, _id: "review-flow" };
  assert.equal(
    getReviewWorkflow(d, { ...admin, published: pub }).stageLabel,
    "Published",
  );
  assert.equal(
    getReviewWorkflow(d, {
      ...admin,
      published: { ...pub, reviewState: "review" },
    }).stageLabel,
    "Approved",
  );
  const changed = getReviewWorkflow(
    { ...d, title: "Changed equation practice" },
    admin,
  );
  assert.equal(changed.canPublish, false);
  assert.equal(changed.canRequest, true);
  assert.match(changed.next, /changed after approval/);
});
test("saving, validation, read-only views and non-admin roles prevent mutation at the relevant step", () => {
  for (const options of [
    { syncing: true },
    { validating: true },
    { readOnly: true },
  ]) {
    assert.equal(
      getReviewWorkflow(draft(), { ...admin, ...options }).canRequest,
      false,
    );
    assert.equal(
      getReviewWorkflow(reviewed(), { ...admin, ...options }).canApprove,
      false,
    );
    assert.equal(
      getReviewWorkflow(approved(), { ...admin, ...options }).canPublish,
      false,
    );
  }
  assert.equal(getReviewWorkflow(reviewed()).canApprove, false);
  assert.equal(getReviewWorkflow(reviewed()).checksEditable, false);
  assert.equal(getReviewWorkflow(approved()).canPublish, false);
  assert.equal(
    getReviewWorkflow(approved(), { ...admin, publishDisabled: true })
      .canPublish,
    false,
  );
  const a = getReviewWorkflow(reviewed(), {
    ...admin,
    validationErrors: [{ message: "Select a valid topic", path: ["topics"] }],
  });
  assert.equal(a.canApprove, false);
  assert.match(a.next, /Resolve the listed issues/);
  assert.doesNotMatch(a.next, /0 remaining/);
  assert.deepEqual(a.issues[0].path, ["topics"]);
  const approvedWithErrors = getReviewWorkflow(approved(), {
    ...admin,
    validationErrors: [{ message: "Select a valid topic", path: ["topics"] }],
  });
  assert.equal(approvedWithErrors.canPublish, false);
  assert.match(
    approvedWithErrors.next,
    /Resolve the listed issues before publishing/,
  );
  assert.equal(
    getReviewWorkflow({ ...draft(), _id: "review-flow" }, admin).canRequest,
    false,
  );
});
test("the checklist shortcut focuses an unchecked control and safely handles another document view", () => {
  const calls = [];
  const panel = {
    scrollIntoView: (o) => calls.push(["scroll", o]),
    querySelector: (s) => ({ focus: (o) => calls.push(["focus", o, s]) }),
  };
  assert.equal(
    focusAdminReview("drafts.review-flow", {
      getElementById: (id) =>
        id === reviewPanelId("review-flow") ? panel : null,
    }),
    true,
  );
  assert.equal(calls.length, 2);
  assert.match(calls[1][2], /:not\(:checked\)/);
  assert.equal(
    focusAdminReview("missing", { getElementById: () => null }),
    false,
  );
});
test("terminology normalization preserves surrounding authored text and mathematical notation", () => {
  assert.equal(
    adminReviewCopy(
      "Keep $x^2+1$. Await CLIENT REVIEW; client approval and client checking.",
    ),
    "Keep $x^2+1$. Await admin review; admin approval and admin checking.",
  );
  assert.equal(
    adminReviewCopy("Client-side calculation $x=2$."),
    "Client-side calculation $x=2$.",
  );
  assert.equal(adminReviewCopy(undefined), undefined);
});
