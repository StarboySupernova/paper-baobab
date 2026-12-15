import React from "react";
import { Card, Stack, Text } from "@sanity/ui";
import { useFormValue, useCurrentUser, useEditState } from "sanity";
import { isAdministrator } from "../../shared/studio-access.mjs";
import PublishedResourceLink from "./PublishedResourceLink.jsx";
import { getAdminReviewIssues } from "../../shared/admin-review.mjs";
import { canPublish, checks, snapshot } from "../../shared/review.mjs";

export function ReviewReadiness({ document: doc, isPublished = false }) {
  const issues = getAdminReviewIssues(doc);
  const approved = canPublish(doc);
  const checkIssues = issues.filter((issue) => issue.code.startsWith("check:"));
  const otherIssues = issues.filter(
    (issue) => !issue.code.startsWith("check:"),
  );
  const checked = checks.filter((key) => doc?.checks?.[key] === true).length;
  const contentWarnings = approved
    ? issues.filter((issue) => issue.code.startsWith("transcription:"))
    : [];
  const stale = doc?.reviewState === "approved" && !approved;
  return (
    <Card
      padding={4}
      radius={2}
      border
      tone={approved && !contentWarnings.length ? "positive" : "caution"}
    >
      <Stack space={3}>
        <Text weight="semibold">Review readiness</Text>
        <Text size={1}>
          Edits save automatically. Approval records the administrator’s review
          of this revision.
        </Text>
        <Text size={1} weight="semibold" aria-live="polite">
          {contentWarnings.length
            ? "Publication and approval are recorded, but transcription gaps were detected. Prepare a corrected draft; the current publication is retained."
            : approved
              ? isPublished
                ? "Published and approved. The student website updates after a rebuild."
                : "This draft is approved. Publish it when ready to replace the student version."
              : stale
                ? "This revision changed after approval. Send it for admin review again."
                : issues.length
                  ? issues.length + " items remain before approval."
                  : doc?.reviewState === "review"
                    ? "Ready for admin approval."
                    : "Checks complete. Send this draft for admin review."}
        </Text>
        {contentWarnings.length > 0 && (
          <ul>
            {contentWarnings.map((issue) => (
              <li key={issue.code}>{issue.message}</li>
            ))}
          </ul>
        )}
        {!approved && otherIssues.length > 0 && (
          <ul style={{ margin: 0, paddingInlineStart: 20 }}>
            {otherIssues.map((issue) => (
              <li key={issue.code} style={{ marginBlock: 6 }}>
                <Text as="span" size={1}>
                  <strong>{issue.group}:</strong> {issue.message}
                </Text>
              </li>
            ))}
          </ul>
        )}
        <Text size={1}>
          {checked} of {checks.length} review checks confirmed.
        </Text>
        {!approved && checkIssues.length > 0 && (
          <details>
            <summary style={{ cursor: "pointer" }}>
              {checkIssues.length} confirmations needed in Admin review
            </summary>
            <ul style={{ paddingInlineStart: 20 }}>
              {checkIssues.map((issue) => (
                <li key={issue.code} style={{ marginBlock: 6 }}>
                  <Text as="span" size={1}>
                    {issue.message}
                  </Text>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Stack>
    </Card>
  );
}

function ResourceReviewPanel() {
  const doc = useFormValue([]);
  const user = useCurrentUser();
  const { published } = useEditState(
    doc?._id?.replace(/^drafts\./, "") || "pending",
    "resource",
  );
  const isPublished = Boolean(
    published && canPublish(published) && snapshot(doc) === snapshot(published),
  );
  if (!isAdministrator(user)) return null;
  return (
    <Stack space={4}>
      {doc?._id && !doc._id.startsWith("versions.") && (
        <PublishedResourceLink documentId={doc._id} />
      )}
      <ReviewReadiness document={doc} isPublished={isPublished} />
    </Stack>
  );
}

export default function ResourceFormInput(props) {
  if (props.id !== "root" || props.schemaType?.name !== "resource")
    return props.renderDefault(props);
  return (
    <Stack space={4}>
      <ResourceReviewPanel />
      {props.renderDefault(props)}
    </Stack>
  );
}
