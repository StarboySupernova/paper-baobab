import React, { useEffect, useState } from "react";
import { useClient } from "sanity";
function PdfView({ document, printable = false }) {
  const doc = document.displayed;
  const client = useClient({ apiVersion: "2026-12-01" });
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const ref = printable
    ? doc?.printable?.asset?._ref
    : doc?.original?.asset?._ref;
  useEffect(() => {
    let active = true;
    setUrl("");
    setError("");
    if (ref)
      client
        .getDocument(ref)
        .then((asset) => {
          if (active) setUrl(asset?.url || "");
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [ref, client]);
  return (
    <div style={{ padding: 20, height: "100%" }}>
      <h2>
        {printable ? "Student printable PDF" : "Preserved uploaded source"}
      </h2>
      <p>
        {printable
          ? "This is the student download for this revision. Preview unpublished changes to review the website too. Approval and publication are separate."
          : "This is the exact uploaded file. Its old wording remains for provenance. The clean student edition is available in Student PDF; compare questions against this source."}
      </p>
      {error && <p role="alert">Could not load PDF: {error}</p>}
      {url ? (
        <>
          <a href={url} target="_blank" rel="noreferrer">
            Open {printable ? "student PDF" : "uploaded source"} in a separate
            tab ↗
          </a>
          <iframe
            title={printable ? "Student printable PDF" : "Uploaded source PDF"}
            src={url}
            style={{
              width: "100%",
              height: "75vh",
              border: "1px solid #ddd",
              marginTop: 20,
            }}
          />
        </>
      ) : (
        <p>
          {ref
            ? "Loading PDF…"
            : printable
              ? "No separate student PDF attached yet. Use Print on the student preview or attach a reviewed printable edition."
              : "No uploaded source attached."}
        </p>
      )}
    </div>
  );
}
export default function OriginalView(props) {
  return <PdfView {...props} />;
}
export function PrintableView(props) {
  return <PdfView {...props} printable />;
}
