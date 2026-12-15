import { canPublish, checks, snapshot } from "./review.mjs";
import { isValidYear } from "./year.mjs";
import { getTranscriptionIssues } from "./reader.mjs";

export const reviewCheckLabels = {
  mathematics: "Mathematical correctness",
  syllabus: "Syllabus / level and alignment claims",
  wording: "Wording and transcription",
  diagrams: "Diagrams and labels",
  marking: "Marks and marking",
  difficulty: "Difficulty",
  balance: "Assessment balance",
  rights: "Source rights and attribution",
};
const present = (value) => typeof value === "string" && value.trim().length > 0;

// Shared by the visible form panel, the approval tooltip and the mutation guard.
export function getAdminReviewIssues(doc) {
  if (!doc) return [];
  const issues = [];
  const add = (code, group, message) => issues.push({ code, group, message });
  for (const [field, label] of [
    ["title", "Title"],
    ["kind", "Resource type"],
    ["board", "Exam board"],
    ["qualification", "Qualification"],
    ["subject", "Subject"],
    ["syllabus", "Syllabus version / code"],
  ]) {
    if (!present(doc[field])) add(field, "Metadata", "Complete " + label + ".");
  }
  const slug = typeof doc.slug === "string" ? doc.slug : doc.slug?.current;
  if (!present(slug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    add(
      "slug",
      "Metadata",
      "Generate a URL slug using lowercase words separated by hyphens.",
    );
  if (!["original", "specimen", "past-paper"].includes(doc.origin))
    add(
      "origin",
      "Metadata",
      "Choose Origin; Needs classification cannot be approved.",
    );
  if (!isValidYear(doc.year))
    add(
      "year",
      "Metadata",
      "Choose a four-digit Year between 1900 and 2100, or clear it for undated material.",
    );
  if (!["own", "ccby", "permission", "link-only"].includes(doc.rights))
    add(
      "rights",
      "Original & rights",
      "Confirm Republication rights; Unknown cannot be approved.",
    );
  if (!present(doc.attribution))
    add(
      "attribution",
      "Original & rights",
      "Complete Attribution & changes made.",
    );
  if (["ccby", "permission"].includes(doc.rights)) {
    if (!present(doc.sourceUrl))
      add("sourceUrl", "Original & rights", "Provide the exact Source URL.");
    if (!present(doc.licenseUrl))
      add(
        "licenseUrl",
        "Original & rights",
        "Provide the Licence / permission record URL.",
      );
  }
  if (doc.rights === "link-only") {
    if (!doc.externalOnly)
      add("externalOnly", "Original & rights", "Enable Link to source only.");
    if (
      doc.original ||
      doc.printable ||
      doc.printablePages?.length ||
      doc.content ||
      doc.questions?.length
    )
      add(
        "linkOnlyContent",
        "Original & rights",
        "Link-only resources must not contain an uploaded PDF or republished text/questions.",
      );
  }
  if (
    (doc.externalOnly || doc.rights === "link-only") &&
    !present(doc.sourceUrl) &&
    !issues.some((issue) => issue.code === "sourceUrl")
  )
    add(
      "sourceUrl",
      "Original & rights",
      "Provide a Source URL for the external resource.",
    );
  for (const key of checks) {
    if (doc.checks?.[key] !== true)
      add(
        "check:" + key,
        "Admin review",
        "Confirm " + reviewCheckLabels[key] + " after checking the resource.",
      );
  }
  for (const issue of getTranscriptionIssues(doc))
    add(
      "transcription:" + issue.index + ":" + (issue.part || "question"),
      "Structured content",
      "Question " +
        issue.question +
        (issue.part ? " (" + issue.part + ")" : "") +
        ": " +
        issue.message +
        " Correct it against the original before approval.",
    );
  return issues;
}

function requireDraft(doc) {
  if (!doc?._id?.startsWith("drafts."))
    throw Error(
      "Edit the resource to create a draft before requesting or recording admin review.",
    );
}

export async function requestAdminReview(client, doc) {
  requireDraft(doc);
  if (doc.reviewState === "review") return false;
  if (canPublish(doc))
    throw Error(
      "This revision is already approved. Edit the draft before requesting another review.",
    );
  await client
    .patch(doc._id)
    .ifRevisionId(doc._rev)
    .set({ reviewState: "review" })
    .unset(["reviewSnapshot", "reviewedBy", "reviewedAt"])
    .commit();
  return true;
}

export function canApproveAdminReview(doc, reviewer) {
  return Boolean(
    doc?._id?.startsWith("drafts.") &&
    doc.reviewState === "review" &&
    reviewer &&
    getAdminReviewIssues(doc).length === 0 &&
    canPublish({
      ...doc,
      reviewState: "approved",
      reviewedBy: reviewer,
      reviewSnapshot: snapshot(doc),
    }),
  );
}

export async function approveAdminReview(client, doc, reviewer) {
  requireDraft(doc);
  if (!canApproveAdminReview(doc, reviewer)) {
    const firstIssue = getAdminReviewIssues(doc)[0];
    throw Error(
      firstIssue
        ? firstIssue.group + ": " + firstIssue.message
        : "Send this draft for admin review and sign in before recording approval.",
    );
  }
  await client
    .patch(doc._id)
    .ifRevisionId(doc._rev)
    .set({
      reviewState: "approved",
      reviewSnapshot: snapshot(doc),
      reviewedBy: reviewer,
      reviewedAt: new Date().toISOString(),
    })
    .commit();
}
