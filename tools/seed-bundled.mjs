import { createClient } from "@sanity/client";
import { readFile } from "node:fs/promises";
import { openPdf } from "../shared/pdf-local.mjs";
import {
  planBundledImport,
  makeResourceDraft,
  publishedId,
  resourceSlug,
} from "../shared/bundled-seed.mjs";

const inventoryQuery = `*[_type in ["resource", "topic", "syllabus"] && !(_id in path("versions.**"))]{
  _id,_type,title,slug,original,printable
}`;
const fileReference = (asset) => ({
  _type: "file",
  asset: { _type: "reference", _ref: asset._id },
});
async function renderStudentPages(bytes) {
  const pdf = await openPdf(bytes);
  try {
    const pages = [];
    for (let page = 1; page <= pdf.numPages; page++)
      pages.push(await pdf.renderPage(page));
    return pages;
  } finally {
    await pdf.destroy();
  }
}

/** Dependency injection permits a complete offline test without CMS credentials. */
export async function seedBundledContent({
  client,
  dryRun = false,
  only = [],
  root = new URL("../", import.meta.url),
  log = console.log,
  renderPages = renderStudentPages,
} = {}) {
  const json = async (name) =>
    JSON.parse(await readFile(new URL(name, root), "utf8"));
  const [drafts, sources, manifest, topics, syllabuses] = await Promise.all([
    json("content/drafts.json"),
    json("content/printables/sources.json"),
    json("content/printables/manifest.json"),
    json("content/topics.json"),
    json("content/syllabuses.json"),
  ]);
  if (!client) {
    if (!process.env.SANITY_PROJECT_ID || !process.env.SANITY_API_TOKEN)
      throw Error(
        "Set SANITY_PROJECT_ID, SANITY_DATASET and the server-only SANITY_API_TOKEN in the local root .env. The token is also needed to inspect existing drafts during a dry run.",
      );
    client = createClient({
      projectId: process.env.SANITY_PROJECT_ID,
      dataset: process.env.SANITY_DATASET || "production",
      token: process.env.SANITY_API_TOKEN,
      apiVersion: "2026-12-01",
      perspective: "raw",
      useCdn: false,
    });
  }
  const existing = await client.fetch(inventoryQuery);
  const plan = await planBundledImport({
    drafts,
    sources,
    manifest,
    existing,
    only,
    loadPrintable: async (slug) => {
      try {
        return await readFile(
          new URL("content/printables/" + slug + ".pdf", root),
        );
      } catch (error) {
        if (error.code === "ENOENT")
          throw Error(
            "Missing content/printables/" +
              slug +
              ".pdf. Restore the supplied clean edition; the importer will not use the old upload instead.",
          );
        throw error;
      }
    },
    loadOriginal: async (slug) => {
      try {
        return await readFile(
          new URL("content/downloads/" + slug + ".pdf", root),
        );
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
    },
  });
  for (const item of plan)
    log(
      item.status === "retain"
        ? "KEEP " +
            item.slug +
            ": " +
            item.match.reason +
            " (" +
            item.match.doc._id +
            ")."
        : item.status === "blocked"
          ? "BLOCKED " + item.slug + ": " + item.message
          : "NEW DRAFT " +
            item.slug +
            ": matching clean PDF and structured source verified.",
    );
  const creates = plan.filter((p) => p.status === "create"),
    retained = plan.filter((p) => p.status === "retain");
  if (plan.some((p) => p.status === "blocked"))
    throw Error(
      "Import preflight failed. No assets were uploaded and no Sanity records were changed. Local content and environment files were not modified.",
    );
  const supporting = [
    ...topics.map((topic) => ({
      _id: "drafts.pb-topic-" + topic.slug,
      _type: "topic",
      title: topic.title,
      slug: { _type: "slug", current: topic.slug },
      description: topic.description,
    })),
    ...syllabuses.map((s) => ({ ...s, _id: "drafts." + publishedId(s._id) })),
  ].filter(
    (candidate) =>
      !existing.some(
        (doc) =>
          doc._type === candidate._type &&
          (publishedId(doc._id) === publishedId(candidate._id) ||
            (resourceSlug(candidate) &&
              resourceSlug(doc) === resourceSlug(candidate))),
      ),
  );
  log(
    `${dryRun ? "DRY RUN" : "Import plan"}: ${creates.length} new resource drafts; ${retained.length} existing resources retained; ${supporting.length} missing topic/syllabus drafts.`,
  );
  if (dryRun) {
    log(
      "Dry run complete. No uploads, document writes, approvals or publications were performed.",
    );
    return {
      planned: creates.length,
      retained: retained.length,
      created: 0,
      supporting: supporting.length,
    };
  }
  let created = 0,
    raced = 0;
  for (const item of creates) {
    try {
      const collision = (
        await client.getDocuments(["drafts." + item.id, item.id])
      ).some(Boolean);
      if (collision) {
        raced++;
        log("KEEP " + item.slug + ": a record was created since preflight.");
        continue;
      }
      log("Preparing " + item.slug + " student page images…");
      const images = await renderPages(item.pdf);
      if (!images.length)
        throw Error("The student PDF produced no page images.");
      const asset = await client.assets.upload("file", item.pdf, {
        filename: item.slug + "-student.pdf",
        contentType: "application/pdf",
      });
      const pages = [];
      for (const [i, bytes] of images.entries()) {
        log(
          "Uploading " +
            item.slug +
            " page " +
            (i + 1) +
            " of " +
            images.length +
            "…",
        );
        const image = await client.assets.upload("image", bytes, {
          filename: item.slug + "-student-page-" + (i + 1) + ".png",
          contentType: "image/png",
        });
        pages.push({
          _type: "image",
          _key: "student-page-" + (i + 1),
          asset: { _type: "reference", _ref: image._id },
        });
      }
      const doc = makeResourceDraft(
        item.resource,
        item.id,
        fileReference(asset),
        pages,
      );
      try {
        await client.create(doc);
        created++;
        log(
          "CREATED DRAFT " +
            item.slug +
            ". Approval checks are empty; nothing was published.",
        );
      } catch (error) {
        if (error.statusCode !== 409) throw error;
        const saved = await client.getDocuments([doc._id]);
        if (!saved.some(Boolean)) throw error;
        raced++;
        log(
          "KEEP " +
            item.slug +
            ": a concurrent import created this draft. Its content was retained.",
        );
      }
    } catch (error) {
      throw Error(
        "Stopped at " +
          item.slug +
          ": " +
          error.message +
          ". Earlier completed drafts were retained; rerun to resume. No existing educational resource was overwritten or published.",
      );
    }
  }
  let supportingCreated = 0;
  for (const doc of supporting) {
    if (
      (await client.getDocuments([doc._id, publishedId(doc._id)])).some(Boolean)
    )
      continue;
    await client.createIfNotExists(doc);
    supportingCreated++;
  }
  log(
    `Complete: ${created} resource drafts created; ${retained.length + raced} resources retained; ${supportingCreated} supporting drafts added. Open Original drafts in Studio. Nothing was approved or published.`,
  );
  return {
    planned: creates.length,
    retained: retained.length + raced,
    created,
    supporting: supportingCreated,
  };
}
