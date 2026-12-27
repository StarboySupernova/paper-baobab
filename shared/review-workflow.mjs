import {hasPublicApproval, publicationSnapshot} from "./publication-content.mjs";
import { canPublish, checks, snapshot } from "./review.mjs";
import { getAdminReviewIssues, reviewCheckLabels } from "./admin-review.mjs";

export const workflowSteps = ["Draft", "Admin review", "Approved", "Published"];
export function getReviewProgress(doc) {
  const checked = checks.filter((key) => doc?.checks?.[key] === true).length;
  const total = checks.length;
  const remaining = total - checked;
  return {
    checked,
    total,
    remaining,
    reviewLabel: remaining
      ? `Reviewing checklist · ${remaining} remaining`
      : "Checklist complete",
  };
}
export function reviewPanelId(id) {
  return "pb-admin-review-" + String(id || "pending").replace(/^drafts\./, "");
}
export function focusAdminReview(id, dom = globalThis.document) {
  const panel = dom?.getElementById(reviewPanelId(id));
  if (!panel) return false;
  panel.scrollIntoView?.({ behavior: "smooth", block: "start" });
  const control =
    panel.querySelector(
      'input[type="checkbox"]:not(:checked):not(:disabled)',
    ) || panel;
  control.focus?.({ preventScroll: true });
  return true;
}

export function getReviewWorkflow(
  doc,
  {
    published,
    administrator = false,
    readOnly = false,
    syncing = false,
    validating = false,
    validationErrors = [],
    publishDisabled = false,
  } = {},
) {
  const publicDocument = hasPublicApproval(doc);
  const issues = publicDocument ? [] : getAdminReviewIssues(doc);
  const approved = canPublish(doc);
  const hasDraft = Boolean(doc?._id?.startsWith("drafts."));
  const publishedNow = Boolean(
    published &&
    canPublish(published) &&
    approved &&
    publicationSnapshot(doc) === publicationSnapshot(published),
  );
  const progress = getReviewProgress(publicDocument ? {checks:Object.fromEntries(checks.map(k=>[k,true]))} : doc);
  const { checked, total, remaining } = progress;
  const queued = doc?.reviewState === "review";
  const stale = doc?.reviewState === "approved" && !approved;
  const stage = publishedNow ? 3 : approved ? 2 : queued ? 1 : 0;
  const blockers = [
    ...issues,
    ...validationErrors.map((error, i) => ({
      code: "validation:" + i,
      group: "Validation",
      path: error.path,
      message: error.message || "Correct the highlighted validation error.",
    })),
  ];
  const busy = syncing || validating;
  let next;
  if (readOnly && hasDraft)
    next =
      "This draft is read-only. Editing and review actions require editing permissions.";
  else if (!hasDraft)
    next =
      "Open the draft to make changes. The published version stays visible to students until you publish a checked revision.";
  else if (syncing)
    next =
      "Saving your edits. Review actions become available when saving finishes.";
  else if (validating) next = "Checking the form for validation errors…";
  else if (approved && publishDisabled && stage !== 3 && !blockers.length)
    next =
      "Publishing is temporarily unavailable. Check your connection and any form validation, then retry.";
  else if (stage === 3)
    next =
      "This version is published. Edit the draft when you need to prepare changes for students.";
  else if (approved && blockers.length)
    next =
      "Resolve the listed issues before publishing. If you change the content, approve the revised draft again.";
  else if (approved && !blockers.length)
    next =
      "This revision is approved. Publish it to update the student website.";
  else if (queued && blockers.length)
    next =
      checked < total
        ? remaining === 1
          ? "One review check remains. Complete it and resolve any listed issues, then approve this revision."
          : `Complete the ${remaining} remaining review checks and resolve any listed issues, then approve this revision.`
        : "Resolve the listed issues, then approve this revision.";
  else if (queued)
    next =
      "All review checks are complete. Approve this revision, then publish it.";
  else if (stale)
    next =
      "This revision changed after approval. Send it for admin review again.";
  else
    next =
      "Send this draft for admin review, then check the content and complete the checklist below.";
  return {
    stage,
    stageLabel: workflowSteps[stage],
    next,
    ...progress,
    issues: blockers,
    checkItems: checks.map((key) => ({
      key,
      label: reviewCheckLabels[key],
      checked: doc?.checks?.[key] === true,
    })),
    canRequest: hasDraft && !readOnly && !approved && !queued && !busy,
    canApprove:
      administrator &&
      hasDraft &&
      !readOnly &&
      queued &&
      !busy &&
      !blockers.length,
    canPublish:
      administrator &&
      hasDraft &&
      !readOnly &&
      approved &&
      !busy &&
      !blockers.length &&
      !publishDisabled,
    checksEditable:
      administrator && hasDraft && !readOnly && !syncing && !approved,
    alreadyQueued: queued,
  };
}
