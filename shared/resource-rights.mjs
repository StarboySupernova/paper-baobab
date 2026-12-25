// One definition shared by Studio validation, approval and static publication.
const contentFields = [
  "original", "printable", "content",
  "originalUrl", "printableUrl",
];
const listFields = [
  "questions", "pageImages", "printablePages",
  "pageImageUrls", "printablePageUrls", "questionDiagrams",
];

export function hasRepublishedContent(resource) {
  return Boolean(resource && (
    contentFields.some((field) => resource[field]) ||
    listFields.some((field) => resource[field]?.length)
  ));
}

// Also protect previews and older records which have not passed the new guard.
export function studentReadingResource(resource) {
  if (!resource || !(resource.externalOnly || resource.rights === "link-only"))
    return resource;
  const result = { ...resource, externalOnly: true };
  for (const field of [...contentFields, ...listFields, "extractedIntroduction"])
    delete result[field];
  return result;
}
