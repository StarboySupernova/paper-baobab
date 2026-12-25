import { readBounded } from "../shared/bounded-response.mjs";
import { checkJob, checkText, checkDiagram, limits } from "../shared/security-policy.mjs";
import { createSession, failureReason } from "../shared/extraction-session.mjs";
import { imageDimensions } from "../shared/image-policy.mjs";

import { openPdf, assertUsableText } from "../shared/pdf-local.mjs";
import { processMathpix } from "../shared/mathpix.mjs";
import { createClient } from "@sanity/client";
import {
  structureText,
  suggestMetadata,
  normalizeMathpix,
} from "../shared/extract.mjs";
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
  timeout: 30000, maxRetries: 0,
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
async function mathpix(job, url, session) {
  return processMathpix(job, url, {
    config: {
      allowPaid: process.env.ALLOW_PAID_OCR === "true",
      appId: process.env.MATHPIX_APP_ID,
      appKey: process.env.MATHPIX_APP_KEY,
    },
    request: async (endpoint, options) => {
      const bytes = await readBounded(await request(endpoint, options), limits.ocr);
      return new Response(bytes);
    },
    patch: (values) => session.patch(values),
    sleep,
  });
}
async function persistMathpixImages(text) {
  checkText(text);
  const urls = [
    ...new Set(
      [...text.matchAll(/!\[[^\]]*\]\((https:\/\/[^\s)]+)\)/g)].map(
        (m) => m[1],
      ),
    ),
  ];
  if (urls.length > 40) throw Error("Too many diagrams for automatic import.");
  let remaining = limits.batch;
  urls.forEach(checkDiagram);
  for (const url of urls) {
    const u = new URL(url);
    if (!["cdn.mathpix.com", "images.mathpix.com"].includes(u.hostname))
      throw Error(
        "Extracted diagram URL requires manual preservation: " + u.hostname,
      );
    const response = await request(url);
    const bytes = await readBounded(response, Math.min(remaining, limits.image));
    remaining -= bytes.length;
    if (bytes.length > 10 * 1024 * 1024)
      throw Error("Extracted diagram exceeds 10 MB. Preserve it manually.");
    imageDimensions(bytes);
    const image = await client.assets.upload("image", bytes, {
      filename: "extracted-diagram.png",
    });
    text = text.split(url).join(image.url);
  }
  return text;
}
async function processJob(job) {
  const session = createSession(client, job);
  let localPdf;
  try {
    const resourceId = job.resource?._ref;
    if (!resourceId) throw Error("Job has no resource reference.");
    const draftId = "drafts." + resourceId.replace(/^drafts\./, "");
    const draft = await client.getDocument(draftId);
    if (!draft) throw Error("Original resource draft is missing.");
    checkJob(job, draft);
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
    const bytes = await readBounded(await request(asset.url), limits.pdf);
    if (bytes.length > 25 * 1024 * 1024)
      throw Error("Original exceeds 25 MB. Split it before importing.");
    if (!bytes.subarray(0, 1024).toString().includes("%PDF-"))
      throw Error("Uploaded asset is not a valid PDF.");
    localPdf = await openPdf(bytes, { maxPages: 80 });
    const pageImages = [];
    const localTextPages = [];
    let totalText = 0;
    for (let pageNumber = 1; pageNumber <= localPdf.numPages; pageNumber++) {
      if (job.provider !== "mathpix") {
        const pageText = await localPdf.getPageText(pageNumber);
        totalText += pageText.length;
        if (totalText > 500000) throw Error("Text exceeds the review limit.");
        localTextPages.push(pageText);
      }
      const png = await localPdf.renderPage(pageNumber, { maxDimension: 1300 });
      const image = await client.assets.upload("image", png, {
        filename: job.filename + "-page-" + pageNumber + ".png",
      });
      pageImages.push({
        _type: "image",
        _key: "p" + (pageNumber - 1),
        asset: { _type: "reference", _ref: image._id },
        alt: "Original page " + pageNumber,
      });
      await session.patch({message: "Preserved page " + pageNumber + " of " + localPdf.numPages + "."});
    }
    let text;
    if (job.provider === "mathpix")
      text = await persistMathpixImages(await mathpix(job, asset.url, session));
    else {
      text = localTextPages.join("\f\n");
      assertUsableText(text);
    }
    if (text.length > 500000)
      throw Error(
        "Extraction exceeds the 500,000 character review limit. Split the document.",
      );
    const rawText = checkText(text);
    if (job.provider === "mathpix") text = normalizeMathpix(text);
    const structured = structureText(checkText(text), job.filename);
    const meta = Object.fromEntries(
      Object.entries(suggestMetadata(job.filename, text)).filter(
        ([, v]) => v !== undefined,
      ),
    );
    // Both revisions must still match. A failed transaction changes neither record.
    await session.complete(draft, {
        ...meta,
        content: structured.questions.length ? "" : structured.content,
        extractedIntroduction: structured.questions.length
          ? structured.content
          : "",
        questions: structured.questions.map((q) => ({
          ...q,
          sourcePaper: { _type: "reference", _ref: resourceId, _weak: true },
        })),
        pageImages,
        reviewState: "review",
        checks: {},
      },
      {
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
      });
    return "completed";
  } finally {
    if (localPdf) await localPdf.destroy().catch(() => {});
  }
}
process.once("message", async ({job}) => {
  try {
    await processJob(job);
    process.exitCode = 0;
  } catch (error) {
    process.send?.({result: failureReason(error)});
    process.exitCode = 1;
  } finally {
    process.disconnect();
  }
});
