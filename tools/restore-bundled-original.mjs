import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createClient } from "@sanity/client";
import { snapshot } from "../shared/review.mjs";
import {
  sourceSignature,
  originalContentRepair,
  assertRepairCanMerge,
} from "../shared/restore-original.mjs";
import { structureText } from "../shared/extract.mjs";
import { openPdf } from "../shared/pdf-local.mjs";
const digest = (algorithm, bytes) =>
  createHash(algorithm).update(bytes).digest("hex");
export async function restoreBundledOriginal(options = {}) {
  const log = options.log || console.log;
  const i = process.argv.indexOf("--original");
  const slug = options.slug || (i >= 0 ? process.argv[i + 1] : "");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    throw Error(
      "Use npm run repair:algebra, or pass --original <bundled-slug>. Nothing was changed.",
    );
  if (
    !options.client &&
    (!process.env.SANITY_PROJECT_ID || !process.env.SANITY_API_TOKEN)
  )
    throw Error(
      "The local root .env needs SANITY_PROJECT_ID and the existing server-only SANITY_API_TOKEN. Nothing was changed.",
    );
  const source = JSON.parse(
    await readFile(
      new URL("../content/printables/sources.json", import.meta.url),
    ),
  ).find((r) => r.slug === slug);
  if (!source || source.origin !== "original" || source.rights !== "own")
    throw Error("No owned original matches this slug. Nothing was changed.");
  if (source.questions.some((q) => q.diagrams?.length))
    throw Error(
      "This helper does not import separate diagram assets. Use structured import. Nothing was changed.",
    );
  const manifest = JSON.parse(
    await readFile(
      new URL("../content/printables/manifest.json", import.meta.url),
    ),
  )[slug];
  const originalPdf = await readFile(
    new URL("../content/downloads/" + slug + ".pdf", import.meta.url),
  );
  const pdf = await readFile(
    new URL("../content/printables/" + slug + ".pdf", import.meta.url),
  );
  if (
    !manifest ||
    digest("sha256", pdf) !== manifest.pdfSha256 ||
    digest("sha256", sourceSignature(source)) !== manifest.sourceSha256
  )
    throw Error(
      "The clean PDF and structured source do not match their manifest. Nothing was changed.",
    );
  const id = "pb-upload-" + digest("sha256", originalPdf).slice(0, 32);
  const client =
    options.client ||
    createClient({
      projectId: process.env.SANITY_PROJECT_ID,
      dataset: process.env.SANITY_DATASET || "production",
      token: process.env.SANITY_API_TOKEN,
      apiVersion: "2026-12-01",
      perspective: "raw",
      useCdn: false,
    });
  const [draft, published] = await client.getDocuments(["drafts." + id, id]);
  if (!published)
    throw Error(
      "The published resource for the exact original PDF was not found. Nothing was changed.",
    );
  const target = draft || published;
  if (!target.original?.asset?._ref)
    throw Error(
      "The resource has no preserved source PDF. Nothing was changed.",
    );
  const sourceAsset = await client.getDocument(target.original.asset._ref);
  if (
    !sourceAsset ||
    (sourceAsset.sha1hash || sourceAsset._id.split("-")[1]) !==
      digest("sha1", originalPdf)
  )
    throw Error(
      "The preserved source asset does not match the bundled upload. Nothing was changed.",
    );
  const backupDir =
    options.backupDir ||
    new URL(
      "../.paper-baobab-backups/repair-" +
        slug +
        "-" +
        new Date().toISOString().replace(/[:.]/g, "-") +
        "/",
      import.meta.url,
    );
  await mkdir(backupDir, { recursive: true, mode: 0o700 });
  await writeFile(
    new URL("sanity-before.json", backupDir),
    JSON.stringify({ draft, published }, null, 2),
    { mode: 0o600 },
  );
  log("Preserved the current Sanity records in " + backupDir.pathname);
  const original = await openPdf(originalPdf);
  let text = "";
  try {
    for (let page = 1; page <= original.numPages; page++)
      text += (await original.getPageText(page)) + "\n\f\n";
  } finally {
    await original.destroy();
  }
  const imported = structureText(text, slug + ".pdf");
  // Merge metadata edits automatically, while protecting different mathematical edits.
  const repairMode = assertRepairCanMerge({
    draft,
    published,
    source,
    imported,
  });
  if (repairMode === "original-mathematics")
    log(
      "The saved draft already contains the original mathematics. Updating legacy wording and attaching the clean student PDF.",
    );
  const repair = originalContentRepair(source, target);
  const cleanAsset = target.printable?.asset?._ref
    ? await client.getDocument(target.printable.asset._ref)
    : null;
  const sameQuestions =
    snapshot({
      content: target.content,
      questions: target.questions,
      attribution: target.attribution,
    }) ===
    snapshot({
      content: repair.content,
      questions: repair.questions,
      attribution: repair.attribution,
    });
  if (
    sameQuestions &&
    cleanAsset?.sha1hash === digest("sha1", pdf) &&
    target.printablePages?.length
  ) {
    log(
      "The structured questions and clean student PDF are already installed. No review state or publication was changed.",
    );
    return;
  }
  const pdfAsset =
    cleanAsset?.sha1hash === digest("sha1", pdf)
      ? cleanAsset
      : await client.assets.upload("file", pdf, {
          filename: slug + "-student.pdf",
          contentType: "application/pdf",
        });
  log("Preparing the clean student PDF and page images…");
  const printablePages = [];
  const rendered = await openPdf(pdf);
  try {
    for (let page = 1; page <= rendered.numPages; page++) {
      log(
        "Uploading student PDF page " + page + " of " + rendered.numPages + "…",
      );
      const image = await client.assets.upload(
        "image",
        await rendered.renderPage(page),
        {
          filename: slug + "-student-page-" + page + ".png",
          contentType: "image/png",
        },
      );
      printablePages.push({
        _type: "image",
        _key: "student-page-" + page,
        asset: { _type: "reference", _ref: image._id },
      });
    }
  } finally {
    await rendered.destroy();
  }
  const values = {
    ...repair,
    printable: {
      _type: "file",
      asset: { _type: "reference", _ref: pdfAsset._id },
    },
    printablePages,
  };
  if (draft)
    await client
      .patch(draft._id)
      .ifRevisionId(draft._rev)
      .set(values)
      .unset(["reviewSnapshot", "reviewedBy", "reviewedAt"])
      .commit();
  else {
    const { _id, _rev, _createdAt, _updatedAt, _system, ...fields } = published;
    const corrected = { ...fields, ...values, _id: "drafts." + id };
    delete corrected.reviewSnapshot;
    delete corrected.reviewedBy;
    delete corrected.reviewedAt;
    await client.create(corrected);
  }
  log(
    "Restored " +
      repair.questions.length +
      " structured questions, worked solutions and the clean student PDF into a review draft.",
  );
  log(
    "Existing title, description, year, topics, other metadata and the uploaded source were preserved. Backup: " +
      backupDir.pathname,
  );
  log(
    "The published version is unchanged. In Studio open Awaiting admin review → Preview unpublished changes / Student PDF. Check the correction, approve, then publish. Restart Website afterwards.",
  );
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  restoreBundledOriginal().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
