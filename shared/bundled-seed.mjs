import { createHash } from "node:crypto";
import { originalStudentCopy, adminReviewCopy } from "./labels.mjs";
import { sourceSignature } from "./restore-original.mjs";

export const digest = (algorithm, bytes) =>
  createHash(algorithm).update(bytes).digest("hex");
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const publishedId = (id) => String(id || "").replace(/^drafts\./, "");
export const resourceSlug = (doc) =>
  typeof doc?.slug === "string" ? doc.slug : doc?.slug?.current;

// Exact, owned boilerplate only. Custom credit and third-party attribution survive.
const oldCredits = new Set([
  "paper baobab original",
  "paper baobab original; ai-assisted draft",
  ...["admin ", "client ", ""].map(
    (reviewer) =>
      "paper baobab. ai-assisted original draft; awaiting " +
      reviewer +
      "review.",
  ),
]);
function studentCredit(value) {
  return oldCredits.has(
    String(value || "")
      .trim()
      .toLowerCase(),
  )
    ? "Paper Baobab Original"
    : value;
}
export function normalizeBundledOriginal(resource) {
  if (resource?.origin !== "original" || resource?.rights !== "own")
    throw Error(
      "Bundled seeding accepts only identified, owned Paper Baobab originals.",
    );
  const doc = structuredClone(resource);
  if (doc.description !== undefined)
    doc.description = adminReviewCopy(doc.description);
  doc.attribution = studentCredit(doc.attribution);
  const content = String(doc.content || "").replace(/\r\n?/g, "\n");
  const cleaned = originalStudentCopy(content);
  // Preserve ordinary whitespace in authored notes; change only recognised boilerplate.
  doc.content = cleaned === content.trim() ? content : cleaned;
  doc.questions = (doc.questions || []).map((question) => ({
    ...question,
    sourceReference: studentCredit(question.sourceReference),
    subparts: (question.subparts || []).map((part) => ({
      ...part,
      ...(part.sourceReference !== undefined
        ? { sourceReference: studentCredit(part.sourceReference) }
        : {}),
    })),
  }));
  return doc;
}

export function findExistingResource(existing, resource, fingerprints = {}) {
  const slug = resourceSlug(resource);
  const ids = new Set([
    publishedId(resource._id || "pb-" + slug),
    ...(fingerprints.uploadId ? [fingerprints.uploadId] : []),
  ]);
  const fileRefs = new Set(
    [fingerprints.printableSha1, fingerprints.originalSha1]
      .filter(Boolean)
      .map((hash) => "file-" + hash + "-pdf"),
  );
  for (const doc of existing) {
    if (doc._type !== "resource" || doc._id?.startsWith("versions.")) continue;
    if (ids.has(publishedId(doc._id)))
      return { doc, reason: "existing document ID" };
    if (resourceSlug(doc) === slug) return { doc, reason: "existing URL slug" };
    if (
      [doc.original?.asset?._ref, doc.printable?.asset?._ref].some((ref) =>
        fileRefs.has(ref),
      )
    )
      return { doc, reason: "the same preserved source or student PDF" };
  }
  return null;
}

/** Prepare the entire selected batch before any upload or document write. */
export async function planBundledImport({
  drafts,
  sources,
  manifest,
  existing,
  loadPrintable,
  loadOriginal,
  only = [],
}) {
  const known = new Set(drafts.map(resourceSlug));
  for (const slug of only)
    if (!known.has(slug)) throw Error("Unknown bundled resource: " + slug);
  const selected = drafts.filter(
    (r) => !only.length || only.includes(resourceSlug(r)),
  );
  const seen = new Set(),
    seenIds = new Set(),
    plan = [];
  for (const row of selected) {
    const slug = resourceSlug(row),
      id = publishedId(row._id || "pb-" + slug);
    const item = { slug, id, title: row.title };
    try {
      if (!slugPattern.test(slug || "") || !slugPattern.test(id))
        throw Error("Use a valid lowercase resource slug and document ID.");
      if (seen.has(slug) || seenIds.has(id))
        throw Error("Duplicate ID or slug in the local batch.");
      seen.add(slug);
      seenIds.add(id);
      let match = findExistingResource(existing, row);
      if (match) {
        plan.push({ ...item, status: "retain", match });
        continue;
      }
      const fingerprints = {};
      if (loadOriginal) {
        const archived = await loadOriginal(slug);
        if (archived) {
          fingerprints.originalSha1 = digest("sha1", archived);
          fingerprints.uploadId =
            "pb-upload-" + digest("sha256", archived).slice(0, 32);
        }
      }
      match = findExistingResource(existing, row, fingerprints);
      if (match) {
        plan.push({ ...item, status: "retain", match });
        continue;
      }
      const pdf = await loadPrintable(slug);
      fingerprints.printableSha1 = digest("sha1", pdf);
      match = findExistingResource(existing, row, fingerprints);
      if (match) {
        plan.push({ ...item, status: "retain", match });
        continue;
      }
      const source = sources.find((r) => resourceSlug(r) === slug),
        entry = manifest[slug];
      if (
        !source ||
        !entry ||
        source.origin !== "original" ||
        source.rights !== "own"
      )
        throw Error(
          "A matching owned source and printable manifest are required.",
        );
      if (
        !pdf.subarray(0, 5).equals(Buffer.from("%PDF-")) ||
        digest("sha256", pdf) !== entry.pdfSha256
      )
        throw Error(
          "The clean student PDF is missing, changed or does not match its manifest.",
        );
      if (digest("sha256", sourceSignature(source)) !== entry.sourceSha256)
        throw Error(
          "The bundled source snapshot does not match its printable manifest.",
        );
      const resource = normalizeBundledOriginal(row);
      if (digest("sha256", sourceSignature(resource)) !== entry.sourceSha256)
        throw Error(
          "Local questions, instructions, title or classification differ from the clean PDF. Your edits were retained; prepare a matching printable before importing this resource.",
        );
      plan.push({ ...item, status: "create", resource, pdf });
    } catch (error) {
      plan.push({ ...item, status: "blocked", message: error.message });
    }
  }
  return plan;
}

export function makeResourceDraft(resource, id, printable, printablePages) {
  const fields = [
    "title",
    "description",
    "kind",
    "origin",
    "board",
    "qualification",
    "subject",
    "syllabus",
    "syllabusRef",
    "year",
    "session",
    "component",
    "topics",
    "relatedSlug",
    "content",
    "rights",
    "sourceUrl",
    "licenseUrl",
    "attribution",
    "externalOnly",
  ];
  return {
    ...Object.fromEntries(
      fields
        .filter((k) => resource[k] !== undefined)
        .map((k) => [k, resource[k]]),
    ),
    _id: "drafts." + id,
    _type: "resource",
    slug: { _type: "slug", current: resourceSlug(resource) },
    reviewState: "draft",
    checks: {},
    printable,
    printablePages,
    questions: (resource.questions || []).map((question, i) => ({
      ...question,
      _type: "question",
      _key: question._key || "q" + i,
      sourcePaper: { _type: "reference", _ref: id, _weak: true },
      subparts: (question.subparts || []).map((part, j) => ({
        ...part,
        _type: "subpart",
        _key: part._key || "s" + j,
      })),
    })),
  };
}
