import React, { useEffect, useState } from "react";
import { useClient } from "sanity";
const codeStyle = {
  padding: 18,
  background: "#292333",
  borderRadius: 8,
  color: "#ede4ff",
  fontSize: 13,
  overflow: "auto",
};
export default function BulkImport() {
  const client = useClient({ apiVersion: "2026-12-01" }).withConfig({
    perspective: "raw",
    useCdn: false,
  });
  const [provider, setProvider] = useState("local");
  const [paid, setPaid] = useState(false);
  const [logs, setLogs] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const log = (m) => setLogs((v) => [...v, m]);
  async function refresh() {
    try {
      setJobs(
        await client.fetch(
          '*[_type=="importJob"]|order(_updatedAt desc)[0...40]{_id,filename,status,message,attempts,provider,providerId,leaseUntil,"resourceId":resource._ref}',
        ),
      );
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 5000);
    return () => clearInterval(id);
  }, []);
  async function upload(files) {
    setBusy(true);
    setError("");
    try {
      if (files.length > 20) throw Error("Upload at most 20 files at a time.");
      if (provider === "mathpix" && !paid)
        throw Error(
          "Approve paid OCR for this batch, or choose free local text extraction.",
        );
      for (const file of files) {
        try {
          if (file.size > 25 * 1024 * 1024)
            throw Error("File exceeds the 25 MB limit.");
          if (file.name.toLowerCase().endsWith(".json")) {
            const parsed = JSON.parse(await file.text());
            const docs = Array.isArray(parsed) ? parsed : parsed.resources;
            if (!Array.isArray(docs) || docs.length > 100)
              throw Error(
                "JSON must contain an array of at most 100 resource records.",
              );
            for (const row of docs) {
              if (!row.title || !row.kind)
                throw Error("Each JSON resource needs title and kind.");
              const allowed = [
                "title",
                "description",
                "kind",
                "origin",
                "board",
                "qualification",
                "subject",
                "syllabus",
                "year",
                "session",
                "component",
                "topics",
                "content",
                "questions",
                "rights",
                "sourceUrl",
                "licenseUrl",
                "attribution",
                "externalOnly",
              ];
              const doc = Object.fromEntries(
                allowed
                  .filter((k) => row[k] !== undefined)
                  .map((k) => [k, row[k]]),
              );
              const id = "pb-" + crypto.randomUUID();
              const questions = (row.questions || []).map((q, i) => ({
                ...q,
                _type: "question",
                _key: "q" + i,
                subparts: (q.subparts || []).map((s, j) => ({
                  ...s,
                  _type: "subpart",
                  _key: "s" + j,
                })),
              }));
              await client.create({
                ...doc,
                _id: "drafts." + id,
                _type: "resource",
                slug: {
                  _type: "slug",
                  current:
                    typeof row.slug === "string"
                      ? row.slug
                      : row.slug?.current || id,
                },
                reviewState: "draft",
                checks: {},
                questions,
              });
            }
            log(
              file.name +
                ": " +
                docs.length +
                " structured drafts imported. No OCR needed.",
            );
            continue;
          }
          if (!file.name.toLowerCase().endsWith(".pdf"))
            throw Error("Supported uploads: PDF or structured JSON.");
          log(file.name + ": preserving original…");
          const bytes = await file.arrayBuffer();
          const hash = [
            ...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
          ]
            .map((x) => x.toString(16).padStart(2, "0"))
            .join("");
          const id = "pb-upload-" + hash.slice(0, 32);
          const existing = (
            await client.getDocuments(["drafts." + id, id])
          ).some(Boolean);
          if (existing) {
            log(file.name + ": already imported; existing draft retained.");
            continue;
          }
          const asset = await client.assets.upload("file", file, {
            filename: file.name,
            contentType: "application/pdf",
          });
          const original = {
            _type: "file",
            asset: { _type: "reference", _ref: asset._id },
          };
          const resource = {
            _id: "drafts." + id,
            _type: "resource",
            title: file.name.replace(/\.pdf$/i, "").replace(/[_-]/g, " "),
            slug: { _type: "slug", current: id },
            original,
            origin: "unclassified",
            kind: "Past paper",
            subject: "Mathematics",
            reviewState: "draft",
            rights: "unknown",
            syllabus: "Mapping pending",
            checks: {},
            attribution:
              "Source and republication rights require verification.",
          };
          await client
            .transaction()
            .createIfNotExists(resource)
            .createIfNotExists({
              _id: "drafts.job-" + id,
              _type: "importJob",
              filename: file.name,
              resource: { _type: "reference", _ref: id, _weak: true },
              original,
              provider,
              status: "queued",
              paidApproved: provider === "mathpix" && paid,
              attempts: 0,
              message: "Original preserved. Waiting for the extraction worker.",
            })
            .commit();
          log(file.name + ": queued. Run the worker to process it.");
        } catch (e) {
          log(file.name + ": FAILED — " + e.message);
        }
      }
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function retry(job) {
    try {
      if (provider === "mathpix" && !paid)
        throw Error(
          "Tick the paid OCR approval before switching or resuming a Mathpix job.",
        );
      await client
        .patch(job._id)
        .set({
          status: "queued",
          provider,
          paidApproved: provider === "mathpix" && paid,
          message:
            "Queued to retry / resume with " +
            provider +
            ". Existing provider ID retained.",
        })
        .commit();
      await refresh();
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <div
      style={{
        padding: 32,
        maxWidth: 1100,
        margin: "auto",
        fontFamily: "inherit",
      }}
    >
      <h1>Bulk import & digitise</h1>
      <p>
        Preserve originals, extract into editable questions, then send for
        admin review. Uploading alone does not digitise a document. Nothing
        here publishes a resource.
      </p>
      <div
        style={{
          padding: 18,
          border: "1px solid #b694e8",
          borderRadius: 10,
          margin: "24px 0",
        }}
      >
        <strong>Asset visibility</strong>
        <p>
          Files uploaded to this public Sanity dataset are accessible to anyone
          with their asset URL, even while the resource is a draft. Upload only
          material you are authorised to store here.
        </p>
      </div>
      <label style={{ display: "block", marginBottom: 16 }}>
        Extraction method{" "}
        <select
          style={{ marginLeft: 12, padding: 10 }}
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
        >
          <option value="local">Free · text PDF (project-local worker)</option>
          <option value="mathpix">Math-aware scans · Mathpix (paid)</option>
        </select>
      </label>
      {provider === "mathpix" && (
        <label style={{ display: "block", marginBottom: 22 }}>
          <input
            type="checkbox"
            checked={paid}
            onChange={(e) => setPaid(e.target.checked)}
          />{" "}
          I approve sending these documents to Mathpix and incurring OCR
          charges. The worker also requires ALLOW_PAID_OCR=true.
        </label>
      )}
      <p>
        Up to 20 PDFs/JSON files per batch, 25 MB per file. JSON can contain up
        to 100 structured resources. A PDF should be split into manageable
        documents (maximum 80 pages per job).
      </p>
      <input
        aria-label="Select PDF or structured JSON files"
        type="file"
        accept=".pdf,.json"
        multiple
        disabled={busy}
        onChange={(e) => upload([...e.target.files])}
      />
      {busy && <p>Uploading and preserving originals…</p>}
      {error && (
        <p role="alert" style={{ color: "#f66" }}>
          {error}
        </p>
      )}
      <h2>Worker</h2>
      <p>
        Leave this local process running while jobs are queued. A static host
        cannot run the background extraction process.
      </p>
      <pre style={codeStyle}>npm run worker</pre>
      <p>
        The worker uses a server-only Sanity write token. Mathpix keys stay in
        the worker’s environment. Scans sent to the free path produce a useful
        failure message, not invented OCR.
      </p>
      <h2>Processing queue</h2>
      <button onClick={refresh}>Refresh status</button>
      <div style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            textAlign: "left",
            borderCollapse: "collapse",
            marginTop: 20,
          }}
        >
          <thead>
            <tr>
              <th>Document</th>
              <th>Status</th>
              <th>Details</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j._id}>
                <td
                  style={{ padding: "15px 8px", borderTop: "1px solid #7773" }}
                >
                  {j.filename}
                </td>
                <td>{j.status}</td>
                <td
                  style={{
                    maxWidth: 400,
                    padding: 15,
                    fontSize: 14,
                    lineHeight: 1.6,
                  }}
                >
                  {j.message}
                </td>
                <td>
                  {(["failed", "blocked"].includes(j.status) ||
                    (j.status === "processing" &&
                      (!j.leaseUntil ||
                        new Date(j.leaseUntil) < new Date()))) && (
                    <button onClick={() => retry(j)}>
                      Retry with selected method
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!jobs.length && (
        <p>
          No jobs yet. Queue a PDF above, or import structured JSON without
          extraction.
        </p>
      )}
      <h2>Upload log</h2>
      <pre style={{ ...codeStyle, whiteSpace: "pre-wrap" }}>
        {logs.join("\n") || "No uploads in this session."}
      </pre>
    </div>
  );
}
