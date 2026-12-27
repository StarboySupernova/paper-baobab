import React, { useEffect, useRef, useState } from "react";
import { Stack } from "@sanity/ui";
import {
  useFormValue,
  useCurrentUser,
  useEditState,
  useClient,
  useSyncState,
  useValidationStatus,
  useDocumentOperation,
  useSetPerspective,
  usePerspective,
  set,
  setIfMissing,
  unset,
} from "sanity";
import { isAdministrator } from "../../shared/studio-access.mjs";
import { getReviewWorkflow } from "../../shared/review-workflow.mjs";
import {
  requestAdminReview,
  approveAdminReview,
} from "../../shared/admin-review.mjs";
import { adminReviewCopy } from "../../shared/labels.mjs";
import PublishedResourceLink from "./PublishedResourceLink.jsx";
import {publishPrivateReview} from "../../shared/private-publication.mjs";
import ReviewHistory from "./ReviewHistory.jsx";
import ReviewWorkflow from "./ReviewWorkflow.jsx";

const errorMessage = (error) =>
  error?.statusCode === 409
    ? "The draft changed while saving. Wait for saving to finish, then retry."
    : error?.message ||
      "The action failed. Check your connection and editing permissions, then retry.";
const groups = {
  Metadata: "metadata",
  "Original & rights": "source",
  "Structured content": "content",
  "Admin review": "review",
};

function ResourceReviewPanel({ input }) {
  const doc = useFormValue([]);
  const id = doc?._id?.replace(/^drafts\./, "") || "pending";
  const client = useClient({ apiVersion: "2026-12-01" });
  const user = useCurrentUser();
  const administrator = isAdministrator(user);
  const { draft, published } = useEditState(id, "resource");
  const { isSyncing } = useSyncState(id, "resource");
  const { isValidating, validation = [] } = useValidationStatus(
    draft?._id || doc?._id || id,
    "resource",
  );
  const { publish } = useDocumentOperation(id, "resource");
  const setPerspective = useSetPerspective();
  const perspective = usePerspective();
  const [busy, setBusy] = useState("");
  const [feedback, setFeedback] = useState(null);
  const pending = useRef(false);
  const release = doc?._id?.startsWith("versions.");
  const readOnly = Boolean(input.readOnly || release);
  const model = getReviewWorkflow(doc, {
    published,
    administrator,
    readOnly,
    syncing: isSyncing,
    validating: isValidating,
    validationErrors: validation.filter((m) => m.level === "error"),
    publishDisabled: Boolean(publish.disabled),
  });
  useEffect(() => {
    setFeedback(null);
    setBusy("");
    pending.current = false;
  }, [id]);

  async function run(action) {
    if (pending.current) return;
    pending.current = true;
    setBusy(action);
    setFeedback({
      message:
        action === "approve"
          ? "Recording admin approval…"
          : "Sending for admin review…",
    });
    try {
      if (isSyncing || !draft?._rev)
        throw Error("Wait for this draft to finish saving before continuing.");
      if (action === "request") {
        const changed = await requestAdminReview(client, draft);
        setFeedback({
          stage: 1,
          message: changed
            ? "Sent for admin review. Complete the checklist below, then approve this revision."
            : "Already awaiting admin review. Continue with the checklist below.",
        });
      } else {
        if (!model.canApprove)
          throw Error(
            "Complete the checklist and resolve the listed issues before approval.",
          );
        await approveAdminReview(
          client,
          draft,
          user?.name || user?.email || user?.id,
        );
        setFeedback({
          stage: 2,
          message:
            "Admin approval recorded. Publish this approved revision when ready.",
        });
      }
    } catch (error) {
      setFeedback({ error: true, message: errorMessage(error) });
    } finally {
      pending.current = false;
      setBusy("");
    }
  }
  async function publishApproved() {
    if (pending.current) return;
    if (!model.canPublish || !administrator || isSyncing || !draft?._rev) {
      setFeedback({error:true,message:"Publication is blocked. Approve the saved draft and resolve the listed issues first."});
      return;
    }
    pending.current=true;
    setBusy("publish");
    setFeedback({message:"Publishing the approved revision…"});
    try {
      await publishPrivateReview(client.withConfig({perspective:"raw",useCdn:false,maxRetries:0}),draft,published);
      setFeedback({stage:3,message:"Published successfully. Rebuild the student website to make the revision visible."});
    } catch (error) {
      setFeedback({error:true,message:error?.statusCode===409 ? "The draft or publication changed. Reload before retrying." : "Publication could not be confirmed. Check the saved publication and permissions before retrying."});
    } finally {pending.current=false;setBusy("");}
  }
  function check(key, value) {
    if (!model.checksEditable || pending.current) return;
    input.onChange([setIfMissing({}, ["checks"]), set(value, ["checks", key])]);
    setFeedback({
      stage: 1,
      message: "Review confirmation updated. Changes save automatically.",
    });
  }
  const legacyCopy =
    !readOnly &&
    administrator &&
    doc?._id?.startsWith("drafts.") &&
    doc.origin === "original" &&
    doc.rights === "own" &&
    ["description", "attribution", "content"].some(
      (field) => adminReviewCopy(doc[field]) !== doc[field],
    );
  function normalizeCopy() {
    if (!legacyCopy || pending.current || isSyncing) return;
    const changes = ["description", "attribution", "content"]
      .filter((field) => adminReviewCopy(doc[field]) !== doc[field])
      .map((field) => set(adminReviewCopy(doc[field]), [field]));
    input.onChange([
      ...changes,
      set({}, ["checks"]),
      set("review", ["reviewState"]),
      unset(["reviewSnapshot"]),
      unset(["reviewedBy"]),
      unset(["reviewedAt"]),
    ]);
    setFeedback({
      stage: 1,
      message:
        "Updated to admin review wording. Check this revision before approving it.",
    });
  }
  function editDraft() {
    setPerspective("drafts");
    input.onFieldGroupSelect?.("metadata");
    input.onPathFocus?.(["title"]);
    setFeedback({
      message:
        "Editing the draft. Changes save automatically and require admin approval before publication.",
    });
  }
  const onEdit =
    perspective.selectedPerspectiveName === "published" ||
    (!doc?._id?.startsWith("drafts.") && !readOnly)
      ? editDraft
      : null;
  if (release) return null;
  return (
    <Stack space={4}>
      <ReviewWorkflow
        key={id}
        model={model}
        documentId={doc?._id}
        administrator={administrator}
        busy={busy || (isSyncing ? "save" : "")}
        feedback={
          feedback?.stage == null || feedback.stage === model.stage
            ? feedback
            : null
        }
        onRequest={() => run("request")}
        onApprove={() => run("approve")}
        onPublish={publishApproved}
        onCheck={check}
        onEdit={onEdit}
        legacyCopy={legacyCopy}
        onNormalize={normalizeCopy}
        onGroup={(issue) => {
          input.onFieldGroupSelect?.(groups[issue.group] || "metadata");
          const path =
            issue.path ||
            (issue.code.startsWith("transcription:")
              ? ["questions"]
              : /^[a-zA-Z]+$/.test(issue.code)
                ? [issue.code]
                : null);
          if (path) input.onPathFocus?.(path);
        }}
      />
      {doc?._id && <PublishedResourceLink documentId={doc._id} />}
      {administrator && <ReviewHistory documentId={id} revision={published?._rev} />}
    </Stack>
  );
}
export default function ResourceFormInput(props) {
  if (props.id !== "root" || props.schemaType?.name !== "resource")
    return props.renderDefault(props);
  return (
    <Stack space={4}>
      <ResourceReviewPanel input={props} />
      {props.renderDefault(props)}
    </Stack>
  );
}
