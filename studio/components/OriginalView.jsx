import React from "react";
import { useClient } from "sanity";
import { useEffect, useState } from "react";
export default function OriginalView({ document }) {
  const doc = document.displayed;
  const client = useClient({ apiVersion: "2026-12-01" });
  const [url, setUrl] = useState("");
  useEffect(() => {
    const ref = doc?.original?.asset?._ref;
    if (ref) client.getDocument(ref).then((x) => setUrl(x?.url || ""));
    else setUrl("");
  }, [doc?.original?.asset?._ref]);
  return (
    <div style={{ padding: 20, height: "100%" }}>
      <h2>Preserved original</h2>
      <p>
        Open this view beside the editable form using Sanity’s split pane
        controls. Check every question, subpart, mark and diagram against the
        source.
      </p>
      {url ? (
        <>
          <a href={url} target="_blank" rel="noreferrer">
            Open original in a separate tab
          </a>
          <iframe
            title="Original document for transcription review"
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
          No original PDF attached. This may be directly authored structured
          content.
        </p>
      )}
    </div>
  );
}
