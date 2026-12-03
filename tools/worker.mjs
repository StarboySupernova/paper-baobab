import { processMathpix } from "../shared/mathpix.mjs";
import { createClient } from "@sanity/client";
import { mkdtemp, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  structureText,
  suggestMetadata,
  normalizeMathpix,
} from "../shared/extract.mjs";
const exec = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const projectId = process.env.SANITY_PROJECT_ID,
  dataset = process.env.SANITY_DATASET || "production";
if (!projectId || !process.env.SANITY_API_TOKEN) {
  console.error(
    "Set SANITY_PROJECT_ID, SANITY_DATASET and the server-only SANITY_API_TOKEN in .env. No jobs were processed.",
  );
  process.exit(1);
}
const client = createClient({
  projectId,
  dataset,
  token: process.env.SANITY_API_TOKEN,
  apiVersion: "2026-12-01",
  useCdn: false,
  perspective: "raw",
});
async function request(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(90000),
    redirect: "error",
  });
  if (!res.ok)
    throw Error(
      "Service returned HTTP " +
        res.status +
        ". Check credentials, quotas or provider status.",
    );
  return res;
}
async function mathpix(job, url) {
  return processMathpix(job, url, {
    config: {
      allowPaid: process.env.ALLOW_PAID_OCR === "true",
      appId: process.env.MATHPIX_APP_ID,
      appKey: process.env.MATHPIX_APP_KEY,
    },
    request,
    patch: (values) => client.patch(job._id).set(values).commit(),
    sleep,
  });
}
async function persistMathpixImages(text) {
  const urls = [
    ...new Set(
      [...text.matchAll(/!\[[^\]]*\]\((https:\/\/[^\s)]+)\)/g)].map(
        (m) => m[1],
      ),
    ),
  ];
  for (const url of urls) {
    const u = new URL(url);
    if (!["cdn.mathpix.com", "images.mathpix.com"].includes(u.hostname))
      throw Error(
        "Extracted diagram URL requires manual preservation: " + u.hostname,
      );
    const response = await request(url);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 10 * 1024 * 1024)
      throw Error("Extracted diagram exceeds 10 MB. Preserve it manually.");
    const image = await client.assets.upload("image", bytes, {
      filename: "extracted-diagram.png",
    });
    text = text.split(url).join(image.url);
  }
  return text;
}
async function processJob(job) {
  let folder;
  let claimed = false;
  try {
    await client
      .patch(job._id)
      .ifRevisionId(job._rev)
      .set({
        status: "processing",
        startedAt: new Date().toISOString(),
        leaseUntil: new Date(Date.now() + 600000).toISOString(),
        attempts: (job.attempts || 0) + 1,
        message: "Reading original and preserving page images.",
      })
      .commit();
    claimed = true;
    const resourceId = job.resource?._ref;
    if (!resourceId) throw Error("Job has no resource reference.");
    const draftId = "drafts." + resourceId.replace(/^drafts\./, "");
    const draft = await client.getDocument(draftId);
    if (!draft) throw Error("Original resource draft is missing.");
    if (draft.reviewState === "approved")
      throw Error(
        "This resource is approved. Create a new extraction draft instead of overwriting reviewed content.",
      );
    const asset = await client.getDocument(job.original?.asset?._ref);
    const expected =
      "https://cdn.sanity.io/files/" + projectId + "/" + dataset + "/";
    if (!asset?.url?.startsWith(expected))
      throw Error(
        "Original must be a file asset in this Sanity project and dataset.",
      );
    const bytes = Buffer.from(await (await request(asset.url)).arrayBuffer());
    if (bytes.length > 25 * 1024 * 1024)
      throw Error("Original exceeds 25 MB. Split it before importing.");
    if (!bytes.subarray(0, 1024).toString().includes("%PDF-"))
      throw Error("Uploaded asset is not a valid PDF.");
    folder = await mkdtemp(path.join(tmpdir(), "paper-baobab-"));
    const pdf = path.join(folder, "original.pdf");
    await writeFile(pdf, bytes);
    let info;
    try {
      info = await exec("pdfinfo", [pdf], {
        timeout: 30000,
        maxBuffer: 1024 * 1024,
      });
    } catch {
      throw Error(
        "Poppler is missing or cannot read this PDF. Install poppler (macOS) / poppler-utils (Linux), or remove PDF encryption.",
      );
    }
    const pages = Number(info.stdout.match(/^Pages:\s*(\d+)/m)?.[1]);
    if (!pages || pages > 80)
      throw Error(
        "Expected 1–80 readable PDF pages. Split larger documents before importing.",
      );
    // Page images preserve diagrams without relying on expiring OCR links.
    await exec(
      "pdftoppm",
      ["-png", "-scale-to", "1300", pdf, path.join(folder, "page")],
      { timeout: 240000, maxBuffer: 1024 * 1024 },
    );
    const pageImages = [];
    for (const name of (await readdir(folder))
      .filter((n) => /^page-\d+\.png$/.test(n))
      .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))) {
      const image = await client.assets.upload(
        "image",
        await readFile(path.join(folder, name)),
        { filename: job.filename + "-" + name },
      );
      pageImages.push({
        _type: "image",
        _key: "p" + pageImages.length,
        asset: { _type: "reference", _ref: image._id },
        alt: "Original page " + (pageImages.length + 1),
      });
      await client
        .patch(job._id)
        .set({ leaseUntil: new Date(Date.now() + 600000).toISOString() })
        .commit();
    }
    let text;
    if (job.provider === "mathpix")
      text = await persistMathpixImages(await mathpix(job, asset.url));
    else {
      const result = await exec("pdftotext", ["-layout", pdf, "-"], {
        timeout: 90000,
        maxBuffer: 8 * 1024 * 1024,
      });
      text = result.stdout;
      if (text.replace(/\s/g, "").length < 80)
        throw Error(
          "No usable text layer found. This appears to be a scan; use the optional Mathpix path after cost approval, or import manually corrected structured JSON.",
        );
    }
    if (text.length > 500000)
      throw Error(
        "Extraction exceeds the 500,000 character review limit. Split the document.",
      );
    const rawText = text;
    if (job.provider === "mathpix") text = normalizeMathpix(text);
    const structured = structureText(text, job.filename);
    const meta = Object.fromEntries(
      Object.entries(suggestMetadata(job.filename, text)).filter(
        ([, v]) => v !== undefined,
      ),
    );
    // Revision guard prevents a background extraction from overwriting concurrent edits.
    await client
      .patch(draftId)
      .ifRevisionId(draft._rev)
      .set({
        ...meta,
        content: structured.content,
        questions: structured.questions.map((q) => ({
          ...q,
          sourcePaper: { _type: "reference", _ref: resourceId, _weak: true },
        })),
        pageImages,
        reviewState: "review",
        checks: {},
      })
      .unset(["reviewSnapshot", "reviewedBy", "reviewedAt"])
      .commit();
    await client
      .patch(job._id)
      .set({
        status: "needs-review",
        rawText,
        finishedAt: new Date().toISOString(),
        message:
          "Extracted " +
          structured.questions.length +
          " suggested questions; " +
          pageImages.length +
          " original pages preserved. " +
          structured.warnings.join(" "),
      })
      .commit();
    console.log(job.filename + ": extraction ready for client correction.");
  } catch (e) {
    if (claimed) {
      const blocked =
        /disabled|credentials|uncertain|reconcile|missing|Poppler/i.test(
          e.message,
        );
      await client
        .patch(job._id)
        .set({
          status: blocked ? "blocked" : "failed",
          message: e.message,
          finishedAt: new Date().toISOString(),
        })
        .commit()
        .catch(() => {});
      console.error(job.filename + ": " + e.message);
    } else console.log("Job was claimed or changed elsewhere; skipped.");
  } finally {
    if (folder) await rm(folder, { recursive: true, force: true });
  }
}
let stop = false;
process.on("SIGINT", () => {
  stop = true;
});
console.log(
  "Paper Baobab extraction worker. Paid OCR " +
    (process.env.ALLOW_PAID_OCR === "true"
      ? "enabled by configuration"
      : "OFF") +
    ".",
);
do {
  try {
    const jobs = await client.fetch(
      '*[_type=="importJob" && status=="queued"]|order(_createdAt asc)[0...5]',
    );
    for (const job of jobs) {
      if (stop) break;
      await processJob(job);
    }
  } catch (e) {
    console.error("Queue access failed: " + e.message);
  }
  if (process.argv.includes("--once") || stop) break;
  await sleep(5000);
} while (!stop);
