import React, { useEffect, useState } from "react";
import { previewOrigins } from "../../../shared/site-url.mjs";
import { Link } from "gatsby";
import { Layout, HeadTags } from "../components/UI";
import PaperReader from "../components/PaperReader";
import {
  PREVIEW_READY,
  PREVIEW_ACK,
  validPreviewMessage,
} from "../../../shared/student-preview.mjs";

export default function Preview({ pageContext: p }) {
  const [resource, setResource] = useState(null);
  const [status, setStatus] = useState("Waiting for the collection editor…");
  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get(
      "token",
    );
    const opener = window.opener;
    const origins = previewOrigins(p.studioUrl, window.location.origin);
    if (!opener || !token) {
      setStatus(
        "Open a draft preview from the authenticated collection editor.",
      );
      return;
    }
    const receive = (event) => {
      if (
        !origins.includes(event.origin) ||
        !validPreviewMessage(event, {
          opener,
          studioOrigin: event.origin,
          token,
        })
      )
        return;
      window.removeEventListener("message", receive);
      window.history.replaceState(window.history.state, "", window.location.pathname);
      setResource(event.data.resource);
      clearTimeout(timer);
      opener.postMessage({ type: PREVIEW_ACK, token }, event.origin);
    };
    window.addEventListener("message", receive);
    for (const origin of origins)
      opener.postMessage({ type: PREVIEW_READY, token }, origin);
    const timer = setTimeout(
      () => {
        window.removeEventListener("message", receive);
        window.history.replaceState(window.history.state, "", window.location.pathname);
        setStatus(
          "The editor has not connected. Check STUDIO_URL, return to Studio and try preview again.",
        );
      },
      30000,
    );
    return () => {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
    };
  }, [p.studioUrl]);
  return (
    <Layout>
      <div className="student-preview-banner">
        PRIVATE DRAFT PREVIEW · Not published · Changes here do not save or
        publish content.
      </div>
      {resource ? (
        <PaperReader resource={resource} resources={p.resources} />
      ) : (
        <div className="container preview-waiting">
          <h1>Student preview</h1>
          <p role="status">{status}</p>
          <Link to="/resources/">Return to the library</Link>
        </div>
      )}
    </Layout>
  );
}
export const Head = () => <HeadTags title="Private student preview" demo />;
