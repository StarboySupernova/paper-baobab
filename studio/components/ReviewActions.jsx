import { useClient, useCurrentUser } from "sanity";
import { canPublish, checks, snapshot } from "../../shared/review.mjs";
export function RequestReview(props) {
  const client = useClient({ apiVersion: "2026-12-01" });
  const doc = props.draft || props.published;
  return {
    label: "Send for client review",
    disabled: !doc,
    onHandle: async () => {
      await client
        .patch(doc._id)
        .ifRevisionId(doc._rev)
        .set({ reviewState: "review" })
        .unset(["reviewSnapshot", "reviewedBy", "reviewedAt"])
        .commit();
      props.onComplete();
    },
  };
}
export function Approve(props) {
  const client = useClient({ apiVersion: "2026-12-01" });
  const user = useCurrentUser();
  const doc = props.draft;
  const ready =
    doc &&
    doc.reviewState === "review" &&
    checks.every((k) => doc.checks?.[k]) &&
    ["own", "ccby", "permission", "link-only"].includes(doc.rights);
  return {
    label: "Approve this revision",
    disabled: !ready,
    title: ready
      ? "Record the signed-in client’s approval"
      : "Complete every review check, confirm rights and send for review first.",
    onHandle: async () => {
      await client
        .patch(doc._id)
        .ifRevisionId(doc._rev)
        .set({
          reviewState: "approved",
          reviewSnapshot: snapshot(doc),
          reviewedBy: user?.name || user?.email || user?.id,
          reviewedAt: new Date().toISOString(),
        })
        .commit();
      props.onComplete();
    },
  };
}
export function guardedPublish(Original) {
  return function GuardedPublish(props) {
    const action = Original(props);
    if (!action) return action;
    const valid = canPublish(props.draft || props.published);
    return {
      ...action,
      disabled: action.disabled || !valid,
      title: valid
        ? action.title
        : "Client approval is missing or this content changed after approval. Review and approve this revision.",
    };
  };
}
export function RetryJob(props) {
  const client = useClient({ apiVersion: "2026-12-01" });
  const doc = props.draft || props.published;
  const expired =
    doc?.status === "processing" &&
    (!doc.leaseUntil || new Date(doc.leaseUntil) < new Date());
  return {
    label: "Retry / resume extraction",
    disabled: !doc || (!["failed", "blocked"].includes(doc.status) && !expired),
    onHandle: async () => {
      await client
        .patch(doc._id)
        .ifRevisionId(doc._rev)
        .set({
          status: "queued",
          message:
            "Queued for retry. Existing provider ID is retained to avoid duplicate OCR billing.",
        })
        .commit();
      props.onComplete();
    },
  };
}
