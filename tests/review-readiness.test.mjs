import test from "node:test";
import assert from "node:assert/strict";
import { checks, canPublish, snapshot } from "../shared/review.mjs";
import { getAdminReviewIssues, canApproveAdminReview } from "../shared/admin-review.mjs";
import { isValidYear, yearChoices } from "../shared/year.mjs";

const ready = () => ({
  _id: "drafts.readiness-fixture", _rev: "revision-1", title: "Algebra exercise",
  slug: { current: "algebra-exercise" }, kind: "Topic questions", origin: "original",
  board: "ZIMSEC", qualification: "O Level", subject: "Mathematics", syllabus: "Mapping pending",
  attribution: "Paper Baobab original fixture", rights: "own", reviewState: "review",
  description: "Original topic questions", checks: Object.fromEntries(checks.map(key => [key, true])),
});

test("the screenshot's unresolved origin, invalid year and unchecked review are visible blockers", () => {
  const doc = { ...ready(), description: "Edited description", origin: "unclassified", year: -4, checks: {} };
  const issues = getAdminReviewIssues(doc);
  assert.ok(issues.some(issue => issue.code === "origin" && issue.group === "Metadata"));
  assert.ok(issues.some(issue => issue.code === "year" && /four-digit/.test(issue.message)));
  assert.equal(issues.filter(issue => issue.code.startsWith("check:")).length, 8);
  assert.equal(canApproveAdminReview(doc, "Admin"), false);
});
test("editing a description is allowed and does not invent checklist confirmations", () => {
  const doc = { ...ready(), description: "Updated description", checks: {} };
  assert.equal(canApproveAdminReview(doc, "Admin"), false);
  assert.deepEqual(doc.checks, {});
  const reviewed = { ...ready(), description: "Updated description" };
  assert.deepEqual(getAdminReviewIssues(reviewed), []);
  assert.equal(canApproveAdminReview(reviewed, "Admin"), true);
});
test("readiness identifies missing required metadata rather than only disabling approval", () => {
  for (const field of ["title", "kind", "board", "qualification", "subject", "syllabus", "slug"]) {
    const doc = { ...ready(), [field]: undefined };
    assert.ok(getAdminReviewIssues(doc).some(issue => issue.code === field), field);
    assert.equal(canApproveAdminReview(doc, "Admin"), false, field);
  }
});
test("readiness explains unknown rights, missing attribution and licensed-source requirements", () => {
  const doc = { ...ready(), rights: "ccby", attribution: "" };
  assert.deepEqual(getAdminReviewIssues(doc).map(issue => issue.code).sort(), ["attribution", "licenseUrl", "sourceUrl"]);
  assert.ok(getAdminReviewIssues({ ...ready(), rights: "unknown" }).some(issue => issue.code === "rights"));
});
test("link-only conflicts explain why approval is blocked", () => {
  const doc = { ...ready(), rights: "link-only", content: "Copied content" };
  const codes = getAdminReviewIssues(doc).map(issue => issue.code);
  assert.ok(codes.includes("externalOnly"));
  assert.ok(codes.includes("linkOnlyContent"));
  assert.ok(codes.includes("sourceUrl"));
});
test("optional years are blank or valid four-digit numbers, never spinner artefacts", () => {
  for (const value of [undefined, null, 1900, 2026, 2100]) assert.equal(isValidYear(value), true, String(value));
  for (const value of [-4, 0, 4, 26, 1899, 2101, 2026.5, "2026", NaN, Infinity])
    assert.equal(isValidYear(value), false, String(value));
});
test("the year menu covers the valid range, prioritises current years and has no duplicate values", () => {
  const choices = yearChoices(2026); const all = [...choices.past, ...choices.future];
  assert.deepEqual(choices.past.slice(0, 3), [2026, 2025, 2024]);
  assert.equal(choices.past.at(-1), 1900);
  assert.equal(choices.future[0], 2027);
  assert.equal(choices.future.at(-1), 2100);
  assert.equal(new Set(all).size, 201);
  assert.ok(all.every(year => isValidYear(year) && String(year).length === 4));
});
test("invalid years block approval and static publication while an undated resource remains valid", () => {
  for (const year of [-4, 26, 2026.5, "2026", 2101]) {
    const doc = { ...ready(), year };
    assert.equal(canApproveAdminReview(doc, "Admin"), false);
    assert.equal(canPublish({ ...doc, reviewState: "approved", reviewedBy: "Admin", reviewSnapshot: snapshot(doc) }), false);
  }
  const doc = ready();
  assert.equal(canApproveAdminReview(doc, "Admin"), true);
  assert.equal(canPublish({ ...doc, reviewState: "approved", reviewedBy: "Admin", reviewSnapshot: snapshot(doc) }), true);
});
