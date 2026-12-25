import { studentReadingResource } from "./resource-rights.mjs";

export const PREVIEW_READY = "paper-baobab:preview-ready";
export const PREVIEW_CONTENT = "paper-baobab:preview-content";
export const PREVIEW_ACK = "paper-baobab:preview-ack";

export function previewAssetIds(doc) {
  return [
    ...new Set(
      [
        doc.original?.asset?._ref,
        doc.printable?.asset?._ref,
        ...(doc.printablePages || []).map((image) => image.asset?._ref),
        ...(doc.pageImages || []).map((image) => image.asset?._ref),
        ...(doc.questions || []).flatMap((question) => [
          question.sourcePaper?._ref,
          ...(question.diagrams || []).map((image) => image.asset?._ref),
        ]),
      ].filter(Boolean),
    ),
  ];
}
const pick = (value, fields) =>
  Object.fromEntries(
    fields
      .filter((field) => value[field] !== undefined)
      .map((field) => [field, value[field]]),
  );
export function studentPreviewResource(doc, assets = []) {
  doc = studentReadingResource(doc);
  const byId = new Map(assets.map((asset) => [asset._id, asset]));
  const resource = pick(doc, [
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
    "rights",
    "sourceUrl",
    "licenseUrl",
    "attribution",
    "externalOnly",
    "relatedSlug",
  ]);
  resource.slug =
    typeof doc.slug === "string"
      ? doc.slug
      : doc.slug?.current || "draft-preview";
  resource.printableUrl = byId.get(doc.printable?.asset?._ref)?.url;
  resource.printablePageUrls = (doc.printablePages || [])
    .map((image) => byId.get(image.asset?._ref)?.url)
    .filter(Boolean);
  resource.originalUrl = byId.get(doc.original?.asset?._ref)?.url;
  resource.pageImageUrls = (doc.pageImages || [])
    .map((image) => byId.get(image.asset?._ref)?.url)
    .filter(Boolean);
  resource.questions = (doc.questions || []).map((question) => ({
    ...pick(question, [
      "number",
      "prompt",
      "marks",
      "sourcePage",
      "sourceReference",
      "solution",
      "approach",
      "teachingNote",
    ]),
    subparts: (question.subparts || []).map((part) =>
      pick(part, ["label", "prompt", "marks", "solution"]),
    ),
    diagrams: (question.diagrams || [])
      .map((image) => ({
        url: byId.get(image.asset?._ref)?.url || image.url,
        alt: image.alt,
        caption: image.caption,
      }))
      .filter((image) => image.url),
  }));
  resource.questionSourcePapers = (doc.questions || []).map((question) => {
    const parent = byId.get(question.sourcePaper?._ref);
    return {
      number: question.number,
      slug: parent?.slug?.current,
      title: parent?.title,
    };
  });
  return resource;
}

export function validPreviewMessage(event, { opener, studioOrigin, token }) {
  if (
    !opener ||
    event.source !== opener ||
    event.origin !== studioOrigin ||
    !token ||
    event.data?.type !== PREVIEW_CONTENT ||
    event.data.token !== token
  )
    return false;
  const resource = event.data.resource;
  try {
    return Boolean(
      resource &&
      typeof resource.title === "string" &&
      Array.isArray(resource.questions) &&
      resource.questions.length <= 500 &&
      JSON.stringify(resource).length <= 2000000,
    );
  } catch {
    return false;
  }
}
