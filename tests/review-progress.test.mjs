import test from "node:test";
import assert from "node:assert/strict";
import { checks } from "../shared/review.mjs";
import {
  getReviewProgress,
  getReviewWorkflow,
} from "../shared/review-workflow.mjs";

const draft = () => ({
  _id: "drafts.progress-fixture",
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
  reviewState: "review",
  checks: {},
  questions: [
    { number: "1", prompt: "Solve $x+1=2$.", marks: 1, solution: "$x=1$." },
  ],
});

test("review buttons count down each outstanding check and count back up when a confirmation is removed", () => {
  const doc = draft();
  for (let checked = 0; checked < checks.length; checked++) {
    const progress = getReviewProgress(doc);
    assert.equal(progress.remaining, checks.length - checked);
    assert.equal(
      progress.reviewLabel,
      `Reviewing checklist · ${checks.length - checked} remaining`,
    );
    assert.equal(getReviewWorkflow(doc).reviewLabel, progress.reviewLabel);
    doc.checks[checks[checked]] = true;
  }
  assert.equal(getReviewProgress(doc).reviewLabel, "Checklist complete");
  doc.checks.rights = false;
  assert.equal(
    getReviewProgress(doc).reviewLabel,
    "Reviewing checklist · 1 remaining",
  );
  const reloaded = JSON.parse(JSON.stringify(doc));
  assert.deepEqual(getReviewProgress(reloaded), getReviewProgress(doc));
  assert.equal(
    getReviewWorkflow(reloaded, { administrator: true }).canApprove,
    false,
  );
});
test("the count uses the eight actual boolean confirmations, ignoring unrelated or incomplete values", () => {
  const progress = getReviewProgress({
    checks: { mathematics: true, wording: false, rights: "true", extra: true },
  });
  assert.deepEqual(progress, {
    checked: 1,
    total: 8,
    remaining: 7,
    reviewLabel: "Reviewing checklist · 7 remaining",
  });
  assert.equal(getReviewProgress().remaining, 8);
});
test("zero remaining offers approval only when metadata, permissions and validation also permit it", () => {
  const doc = draft();
  doc.checks = Object.fromEntries(checks.map((k) => [k, true]));
  assert.equal(
    getReviewWorkflow(doc, { administrator: true }).canApprove,
    true,
  );
  for (const options of [
    { administrator: false },
    { administrator: true, syncing: true },
    { administrator: true, validating: true },
    {
      administrator: true,
      validationErrors: [{ message: "Choose a valid topic", path: ["topics"] }],
    },
  ]) {
    const model = getReviewWorkflow(doc, options);
    assert.equal(model.remaining, 0);
    assert.equal(model.reviewLabel, "Checklist complete");
    assert.equal(model.canApprove, false);
  }
  const missing = getReviewWorkflow(
    { ...doc, title: "" },
    { administrator: true },
  );
  assert.equal(missing.remaining, 0);
  assert.equal(missing.canApprove, false);
  assert.match(missing.next, /Resolve the listed issues/);
});
