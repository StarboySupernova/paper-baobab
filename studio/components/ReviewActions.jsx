import {publishPrivateReview} from "../../shared/private-publication.mjs";
import { retryAllowed, retryExtraction, uncertainPaid } from "../../shared/extraction-session.mjs";
import { getTranscriptionIssues } from "../../shared/reader.mjs";
import { useWebsiteUrl } from "./useWebsiteUrl.js";
import {
  focusAdminReview,
  getReviewProgress,
} from "../../shared/review-workflow.mjs";
import { useRef, useState } from "react";
import { useToast } from "@sanity/ui";
import { useClient, useCurrentUser } from "sanity";
import { canPublish } from "../../shared/review.mjs";
import { isAdministrator } from "../../shared/studio-access.mjs";
import { getPublishedResourceUrl } from "../../shared/published-link.mjs";
import {
  requestAdminReview,
  approveAdminReview,
  canApproveAdminReview,
  getAdminReviewIssues,
} from "../../shared/admin-review.mjs";
function reviewError(error) {
  return error.statusCode === 409
    ? "This draft changed while saving. Wait for edits to finish syncing, then try again."
    : error.message ||
        "The request failed. Check your connection and editing permissions, then retry.";
}
export function RequestReview(props) {
  const client = useClient({ apiVersion: "2026-12-01" });
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const doc = props.draft;
  if (!doc || canPublish(doc)) return null;
  const awaiting = doc.reviewState === "review";
  if (awaiting) return null;
  const syncing = props.transactionSyncLock?.enabled;
  return {
    label: busy ? "Sending for admin review…" : "Send for admin review",
    disabled: busy || Boolean(syncing),
    title: syncing
      ? "Wait for your edits to finish saving."
      : "Move this draft to Awaiting admin review. This updates the queue; it does not send an email.",
    onHandle: async () => {
      if (awaiting || syncing || pending.current) return;
      pending.current = true;
      setBusy(true);
      try {
        await requestAdminReview(client, doc);
        toast.push({
          status: "success",
          title: "Sent for admin review",
          description:
            "The draft is in Awaiting admin review. An administrator can check and approve it in Studio.",
        });
      } catch (error) {
        toast.push({
          status: "error",
          title: "Could not send for review",
          description: reviewError(error),
        });
      } finally {
        pending.current = false;
        setBusy(false);
        props.onComplete?.();
      }
    },
  };
}
export function Approve(props) {
  const client = useClient({ apiVersion: "2026-12-01" });
  const user = useCurrentUser();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const doc = props.draft;
  if (!doc || doc.reviewState !== "review") return null;
  const reviewer = user?.name || user?.email || user?.id;
  const admin = isAdministrator(user);
  const ready = admin && canApproveAdminReview(doc, reviewer);
  const issues = getAdminReviewIssues(doc);
  const syncing = props.transactionSyncLock?.enabled;
  return {
    label: busy
      ? "Recording approval…"
      : ready
        ? "Approve this revision"
        : getReviewProgress(doc).reviewLabel,
    disabled: !admin || busy || Boolean(syncing),
    title: !admin
      ? "Only a project Administrator can approve this revision."
      : syncing
        ? "Wait for your edits to finish saving."
        : ready
          ? "Record the signed-in administrator’s approval. Publication is a separate step."
          : issues.length
            ? issues[0].group +
              ": " +
              issues[0].message +
              " See Review and publish at the top of this form."
            : "Sign in as the reviewer before recording approval.",
    onHandle: async () => {
      if (!admin || syncing || pending.current) return;
      if (!ready) {
        const opened = focusAdminReview(doc._id);
        toast.push({
          status: "info",
          title: opened ? "Continue admin review" : "Open Edit & review",
          description: opened
            ? "Complete the visible checklist and resolve any listed issues before approval."
            : "Open Edit & review to see the checklist and remaining issues.",
        });
        props.onComplete?.();
        return;
      }
      pending.current = true;
      setBusy(true);
      try {
        await approveAdminReview(client, doc, reviewer);
        toast.push({
          status: "success",
          title: "Revision approved",
          description:
            "Admin approval has been recorded. Choose Publish when this resource is ready to go live.",
        });
      } catch (error) {
        toast.push({
          status: "error",
          title: "Could not record approval",
          description: reviewError(error),
        });
      } finally {
        pending.current = false;
        setBusy(false);
        props.onComplete?.();
      }
    },
  };
}
export function guardedPublish(Original) {
  return function GuardedPublish(props) {
    const user = useCurrentUser();
    const client = useClient({apiVersion:"2026-12-01"});
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    const action = Original(props);
    if (!action) return action;
    const doc = props.draft;
    const ready = isAdministrator(user) && doc && !props.transactionSyncLock?.enabled &&
      !getTranscriptionIssues(doc).length && canPublish(doc);
    return {
      ...action,
      label: busy ? "Publishing…" : action.label,
      disabled: action.disabled || !ready || busy,
      title: ready ? "Publish student content and retain review details in authenticated draft history." : "An administrator must approve the saved draft before publication.",
      onHandle: async () => {
        if (!ready || action.disabled || pending.current) return;
        pending.current = true;
        setBusy(true);
        try {
          await publishPrivateReview(client.withConfig({perspective:"raw",useCdn:false,maxRetries:0}), doc, props.published);
          toast.push({status:"success",title:"Resource published",description:"Rebuild the student website to make the revision visible."});
        } catch (error) {
          toast.push({status:"error",title:"Publication did not complete",description:error.statusCode === 409 ? "The draft or publication changed. Reload before retrying." : "Check the saved publication, validation and permissions before retrying."});
        } finally {pending.current=false;setBusy(false);props.onComplete?.();}
      },
    };
  };
}
export function OpenPublishedResource(props) {
  const websiteUrl = useWebsiteUrl();
  const user = useCurrentUser();
  if (!isAdministrator(user) || !websiteUrl) return null;
  let url;
  try {
    url = getPublishedResourceUrl(props.published, websiteUrl);
  } catch {
    return null;
  }
  if (!url) return null;
  return {
    label: "Preview student page",
    title:
      "Open the published website URL in a new tab. Rebuild the website after publication.",
    onHandle: () => {
      window.open(url, "_blank", "noopener,noreferrer");
      props.onComplete?.();
    },
  };
}
export function RetryJob(props) {
  const client = useClient({ apiVersion: "2026-12-01" });
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const doc = props.draft || props.published;
  return {
    label: busy ? "Queueing extraction…" : "Retry / resume extraction",
    disabled: busy || !retryAllowed(doc),
    title: doc && uncertainPaid(doc)
      ? "Reconcile the paid submission in Mathpix before retrying. An administrator must record the verified provider ID."
      : "Retry a failed job or a job whose processing lease has expired.",
    onHandle: async () => {
      if (pending.current || !retryAllowed(doc)) return;
      pending.current = true;
      setBusy(true);
      try { await retryExtraction(client, doc); }
      catch (error) {
        toast.push({status:"error", title:"Could not queue extraction",
          description: error.statusCode === 409 ? "Job changed. Reload its saved status before retrying." : "Check the saved job, connection and permissions."});
      } finally {
        pending.current = false;
        setBusy(false);
        props.onComplete?.();
      }
    },
  };
}
