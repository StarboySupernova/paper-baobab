import { createClient } from "@sanity/client";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { digest, publishedId, resourceSlug } from "../shared/bundled-seed.mjs";
import { sourceSignature } from "../shared/restore-original.mjs";
import {
  planDraftUpgrade,
  draftUpgradeValues,
} from "../shared/bundled-upgrade.mjs";
import { openPdf } from "../shared/pdf-local.mjs";

async function renderPages(bytes) {
  const doc = await openPdf(bytes);
  try {
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) pages.push(await doc.renderPage(p));
    return pages;
  } finally {
    await doc.destroy();
  }
}

export async function upgradeBundledDrafts({
  client,
  apply = false,
  only = [],
  root = new URL("../", import.meta.url),
  backupDir,
  log = console.log,
  render = renderPages,
} = {}) {
  const sources = JSON.parse(
    await readFile(new URL("content/printables/sources.json", root), "utf8"),
  );
  const manifest = JSON.parse(
    await readFile(new URL("content/printables/manifest.json", root), "utf8"),
  );
  for (const slug of only)
    if (!sources.some((s) => resourceSlug(s) === slug))
      throw Error("Unknown bundled resource: " + slug);
  const prepared = [];
  for (const source of sources.filter(
    (s) => !only.length || only.includes(resourceSlug(s)),
  )) {
    const slug = resourceSlug(source),
      id = publishedId(source._id || "pb-" + slug),
      entry = manifest[slug];
    if (
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)
    )
      throw Error("Invalid bundled identity.");
    const pdf = await readFile(
      new URL("content/printables/" + slug + ".pdf", root),
    );
    if (
      !entry ||
      !pdf.subarray(0, 5).equals(Buffer.from("%PDF-")) ||
      digest("sha256", pdf) !== entry.pdfSha256 ||
      digest("sha256", sourceSignature(source)) !== entry.sourceSha256
    )
      throw Error(
        "The clean PDF/source manifest does not match for " +
          slug +
          ". Nothing was changed.",
      );
    const printableRef = "file-" + digest("sha1", pdf) + "-pdf",
      fileRefs = [printableRef];
    try {
      const archived = await readFile(
        new URL("content/downloads/" + slug + ".pdf", root),
      );
      fileRefs.push("file-" + digest("sha1", archived) + "-pdf");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    prepared.push({ slug, id, source, pdf, printableRef, fileRefs });
  }
  if (!client) {
    if (!process.env.SANITY_PROJECT_ID || !process.env.SANITY_API_TOKEN)
      throw Error(
        "The local root .env needs SANITY_PROJECT_ID, SANITY_DATASET and the server-only SANITY_API_TOKEN used by the importer.",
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
  const ids = prepared.flatMap((p) => [p.id, "drafts." + p.id]);
  const refs = [...new Set(prepared.flatMap((p) => p.fileRefs))];
  const documents = await client.fetch(
    '*[_type=="resource" && !(_id in path("versions.**")) && (_id in $ids || original.asset._ref in $refs || printable.asset._ref in $refs)]',
    { ids, refs },
  );
  const plan = planDraftUpgrade(prepared, documents);
  for (const p of plan)
    log(p.status.toUpperCase() + " " + p.slug + ": " + p.message);
  const upgrades = plan.filter((p) => p.status === "upgrade"),
    blocked = plan.filter((p) => p.status === "blocked");
  const summary = {
    upgrade: upgrades.length,
    keep: plan.filter((p) => p.status === "keep").length,
    duplicate: plan.filter((p) => p.status === "duplicate").length,
    blocked: blocked.length,
  };
  log(
    `${apply ? "Upgrade plan" : "DRY RUN"}: ${summary.upgrade} draft upgrades; ${summary.keep} retained; ${summary.duplicate} matching publications retained; ${summary.blocked} conflicts.`,
  );
  if (blocked.length)
    throw Error(
      "Resolve the listed conflicts or select an unaffected original with --only <slug>. No assets were uploaded or CMS records changed.",
    );
  if (!apply || !upgrades.length) {
    log(
      !apply
        ? "Dry run complete. No backup files, uploads, approvals or CMS document writes were performed."
        : "No draft upgrades are needed. No CMS records were changed.",
    );
    return { ...summary, updated: 0 };
  }
  const backup =
    backupDir ||
    new URL(
      ".paper-baobab-backups/upgrade-drafts-" +
        new Date().toISOString().replace(/[:.]/g, "-") +
        "/",
      root,
    );
  await mkdir(backup, { recursive: true, mode: 0o700 });
  await writeFile(
    new URL("sanity-before.json", backup),
    JSON.stringify(
      { documents, plannedDraftIds: upgrades.map((p) => p.draft._id) },
      null,
      2,
    ),
    { mode: 0o600 },
  );
  log("Saved draft and publication backup: " + backup.pathname);
  let updated = 0;
  for (const p of upgrades) {
    try {
      const [current] = await client.getDocuments([p.draft._id]);
      if (!current || current._rev !== p.draft._rev)
        throw Error(
          "The draft changed after the plan was read; rerun the dry run.",
        );
      let asset = { _id: p.draft.printable?.asset?._ref };
      let pages = p.draft.printablePages;
      if (p.needsAssets) {
        log("Preparing " + p.slug + " student page images…");
        const images = await render(p.pdf);
        if (!images.length)
          throw Error("No PDF page images could be prepared.");
        asset = await client.assets.upload("file", p.pdf, {
          filename: p.slug + "-student.pdf",
          contentType: "application/pdf",
        });
        pages = [];
        for (const [i, bytes] of images.entries()) {
          log(
            "Uploading " +
              p.slug +
              " page " +
              (i + 1) +
              " of " +
              images.length +
              "…",
          );
          const image = await client.assets.upload("image", bytes, {
            filename: p.slug + "-student-page-" + (i + 1) + ".png",
            contentType: "image/png",
          });
          pages.push({
            _type: "image",
            _key: "student-page-" + (i + 1),
            asset: { _type: "reference", _ref: image._id },
          });
        }
      } else
        log(
          "Keeping the existing clean PDF and page images for " +
            p.slug +
            ". Updating review wording only.",
        );
      await client
        .patch(p.draft._id)
        .ifRevisionId(p.draft._rev)
        .set(draftUpgradeValues(p, asset, pages))
        .unset(["reviewSnapshot", "reviewedBy", "reviewedAt"])
        .commit();
      updated++;
      log(
        "UPDATED DRAFT " +
          p.slug +
          ": ready for a fresh admin review; published versions retained.",
      );
    } catch (error) {
      throw Error(
        "Stopped at " +
          p.slug +
          ": " +
          error.message +
          ". " +
          updated +
          " earlier drafts were upgraded. No published resource was changed. Backup: " +
          backup.pathname,
      );
    }
  }
  log(
    "Completed " +
      updated +
      " draft upgrades. Open Awaiting admin review in Studio. Review Student PDF and the questions, approve the checked revision, then publish. No automatic approval or publication occurred.",
  );
  return { ...summary, updated, backup: backup.pathname };
}

export function parseUpgradeArgs(args) {
  const options = { apply: false, only: [] };
  if (args.includes("--apply") && args.includes("--dry-run"))
    throw Error("Choose --dry-run or --apply, not both.");
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--apply") options.apply = true;
    else if (args[i] === "--dry-run") options.apply = false;
    else if (
      args[i] === "--only" &&
      args[i + 1] &&
      !args[i + 1].startsWith("--")
    ) {
      const slugs = args[++i].split(",").map((s) => s.trim());
      if (slugs.some((s) => !s))
        throw Error("--only needs non-empty bundled slugs.");
      options.only.push(...slugs);
    } else
      throw Error(
        "Unknown or incomplete option: " +
          args[i] +
          ". Use --dry-run, --apply or --only <slug>.",
      );
  }
  return options;
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    await upgradeBundledDrafts(parseUpgradeArgs(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
