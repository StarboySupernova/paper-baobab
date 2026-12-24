import React, { useEffect, useRef, useState } from "react";
import {
  Card,
  Stack,
  Text,
  Button,
  Flex,
  Checkbox,
  Badge,
  Heading,
} from "@sanity/ui";
import { workflowSteps, reviewPanelId } from "../../shared/review-workflow.mjs";

/** View and event callbacks are separate so the complete workflow can be exercised offline. */
export default function ReviewWorkflow({
  model,
  documentId,
  administrator,
  busy,
  feedback,
  onRequest,
  onApprove,
  onPublish,
  onCheck,
  onEdit,
  onGroup,
  onNormalize,
  legacyCopy,
}) {
  const panel = useRef(null);
  const [reviewing, setReviewing] = useState(false);
  useEffect(() => {
    if (model.alreadyQueued) setReviewing(true);
  }, [model.alreadyQueued]);
  function startReview() {
    setReviewing(true);
    panel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    panel.current
      ?.querySelector('input[type="checkbox"]:not(:checked):not(:disabled)')
      ?.focus({ preventScroll: true });
  }
  const actionDisabled = Boolean(busy);
  return (
    <Card
      padding={4}
      radius={2}
      border
      tone={model.stage >= 2 && !model.issues.length ? "positive" : "default"}
    >
      <Stack space={4}>
        <Flex align="center" justify="space-between" gap={3} wrap="wrap">
          <Heading as="h2" size={1}>
            Review and publish
          </Heading>
          <Badge tone={model.stage >= 2 ? "positive" : "primary"}>
            {model.stageLabel}
          </Badge>
        </Flex>
        <ol
          aria-label="Publication progress"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            listStyle: "none",
            padding: 0,
            margin: 0,
          }}
        >
          {workflowSteps.map((step, i) => (
            <li
              key={step}
              aria-current={i === model.stage ? "step" : undefined}
              style={{
                fontWeight: i === model.stage ? 700 : 400,
                opacity: i === model.stage ? 1 : 0.65,
              }}
            >
              {i + 1}. {step}
            </li>
          ))}
        </ol>
        <Text size={1}>{model.next}</Text>
        {feedback && (
          <Card
            padding={3}
            radius={2}
            tone={feedback.error ? "critical" : "positive"}
          >
            <div role={feedback.error ? "alert" : "status"}>
              <Text size={1}>{feedback.message}</Text>
            </div>
          </Card>
        )}
        {legacyCopy && (
          <Card padding={3} tone="caution" radius={2}>
            <Stack space={3}>
              <Text size={1}>
                This draft still contains older review wording. Use “admin
                review” consistently.
              </Text>
              <Button
                text="Update admin review wording"
                mode="ghost"
                onClick={onNormalize}
                disabled={actionDisabled}
              />
            </Stack>
          </Card>
        )}
        <Flex gap={3} wrap="wrap">
          {onEdit && (
            <Button
              text="Edit draft"
              onClick={onEdit}
              disabled={actionDisabled}
            />
          )}
          {!onEdit && !model.alreadyQueued && model.stage < 2 && (
            <Button
              text={
                busy === "request"
                  ? "Sending for admin review…"
                  : "Send for admin review"
              }
              onClick={onRequest}
              tone="primary"
              disabled={actionDisabled || !model.canRequest}
            />
          )}
          {!onEdit && model.alreadyQueued && !model.canApprove && (
            <Button
              text={model.reviewLabel}
              onClick={startReview}
              disabled={actionDisabled}
            />
          )}
          {!onEdit && (model.canApprove || busy === "approve") && (
            <Button
              text={
                busy === "approve"
                  ? "Recording approval…"
                  : "Approve this revision"
              }
              onClick={onApprove}
              tone="primary"
              disabled={actionDisabled || !model.canApprove}
            />
          )}
          {!onEdit && model.stage === 2 && !model.issues.length && (
            <Button
              text={
                busy === "publish" ? "Publishing…" : "Publish approved resource"
              }
              onClick={onPublish}
              tone="primary"
              disabled={actionDisabled || !model.canPublish}
            />
          )}
        </Flex>
        {!onEdit && model.alreadyQueued && (
          <Text size={1}>
            Already awaiting admin review. Continue with the checklist; no
            second submission is needed.
          </Text>
        )}
        {!onEdit && (reviewing || model.alreadyQueued) && (
          <section
            ref={panel}
            id={reviewPanelId(documentId)}
            tabIndex={-1}
            aria-label="Admin review checklist"
            style={{ scrollMarginTop: 24 }}
          >
            <Stack space={3}>
              <Heading as="h3" size={0}>
                <span aria-live="polite" aria-atomic="true">
                  Admin review checklist · {model.checked} of {model.total}{" "}
                  confirmed
                </span>
              </Heading>
              <Text size={1}>
                Confirm each item after checking this revision.
              </Text>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(min(100%, 230px), 1fr))",
                  gap: 12,
                }}
              >
                {model.checkItems.map((item) => (
                  <label
                    key={item.key}
                    style={{
                      display: "flex",
                      gap: 12,
                      alignItems: "center",
                      padding: 14,
                      border: "1px solid var(--card-border-color)",
                      borderRadius: 6,
                      cursor: model.checksEditable ? "pointer" : "default",
                    }}
                  >
                    <Checkbox
                      checked={item.checked}
                      disabled={!model.checksEditable || actionDisabled}
                      onChange={(event) =>
                        onCheck(item.key, event.currentTarget.checked)
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
              {!administrator && (
                <Text size={1}>
                  A project Administrator completes the review checklist and
                  approves publication.
                </Text>
              )}
            </Stack>
          </section>
        )}
        {!onEdit &&
          model.issues.filter((i) => !i.code.startsWith("check:")).length >
            0 && (
            <Stack space={3}>
              <Text weight="semibold" size={1}>
                Resolve before approval
              </Text>
              <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                {model.issues
                  .filter((i) => !i.code.startsWith("check:"))
                  .map((issue) => (
                    <li key={issue.code} style={{ marginBlock: 8 }}>
                      {issue.message}{" "}
                      <button
                        type="button"
                        onClick={() => onGroup(issue)}
                        style={{
                          color: "inherit",
                          textDecoration: "underline",
                          border: 0,
                          padding: "4px 8px",
                          background: "transparent",
                          cursor: "pointer",
                        }}
                      >
                        Open {issue.group}
                      </button>
                    </li>
                  ))}
              </ul>
            </Stack>
          )}
        <Text size={1}>
          Approval records the checked revision. Publishing is a separate
          action; the student website updates after deployment.
        </Text>
      </Stack>
    </Card>
  );
}
