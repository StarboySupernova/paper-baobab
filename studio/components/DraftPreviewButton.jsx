import React, { useEffect, useRef, useState } from "react";
import { Button, useToast } from "@sanity/ui";
import { useClient } from "sanity";
import { normalizeWebsiteUrl } from "../../shared/published-link.mjs";
import {
  PREVIEW_READY,
  PREVIEW_CONTENT,
  PREVIEW_ACK,
  previewAssetIds,
  studentPreviewResource,
} from "../../shared/student-preview.mjs";

export default function DraftPreviewButton({
  document: doc,
  siteUrl,
  primary = false,
}) {
  const client = useClient({ apiVersion: "2026-12-01" });
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const cleanup = useRef(() => {});
  useEffect(() => () => cleanup.current(), []);
  async function preview() {
    cleanup.current();
    let popup;
    try {
      const base = normalizeWebsiteUrl(siteUrl);
      const targetOrigin = new URL(base).origin;
      const token = crypto.randomUUID();
      popup = window.open(
        base + "/preview/#token=" + encodeURIComponent(token),
        "_blank",
      );
      if (!popup)
        throw Error(
          "The preview window was blocked. Allow pop-ups for this Studio and try again.",
        );
      setBusy(true);
      let ready = false,
        payload;
      const send = () => {
        if (ready && payload && !popup.closed)
          popup.postMessage(payload, targetOrigin);
      };
      const listener = (event) => {
        if (
          event.origin !== targetOrigin ||
          event.source !== popup ||
          event.data?.token !== token
        )
          return;
        if (event.data.type === PREVIEW_READY) {
          ready = true;
          send();
        }
        if (event.data.type === PREVIEW_ACK) {
          cleanup.current();
          setBusy(false);
        }
      };
      window.addEventListener("message", listener);
      const timeout = setTimeout(() => {
        cleanup.current();
        setBusy(false);
        toast.push({
          status: "warning",
          title: "Preview has not connected",
          description:
            "Start the student website and check that root STUDIO_URL matches this Studio's address, then retry. Nothing was published.",
        });
      }, 30000);
      cleanup.current = () => {
        clearTimeout(timeout);
        window.removeEventListener("message", listener);
      };
      const ids = previewAssetIds(doc);
      const assets = ids.length
        ? await client.fetch("*[_id in $ids]{_id,_type,url,title,slug}", {
            ids,
          })
        : [];
      payload = {
        type: PREVIEW_CONTENT,
        token,
        resource: studentPreviewResource(doc, assets),
      };
      send();
    } catch (error) {
      cleanup.current();
      setBusy(false);
      if (popup && !popup.closed) popup.close();
      toast.push({
        status: "error",
        title: "Could not open draft preview",
        description: error.message,
      });
    }
  }
  return (
    <Button
      text={busy ? "Opening draft preview…" : "Preview unpublished changes ↗"}
      mode={primary ? "default" : "ghost"}
      tone="primary"
      onClick={preview}
      disabled={busy}
    />
  );
}
