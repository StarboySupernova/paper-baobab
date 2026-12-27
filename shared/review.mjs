import {hasPublicApproval} from "./publication-content.mjs";
import { isValidYear } from "./year.mjs";
import { hasRepublishedContent } from "./resource-rights.mjs";

export const checks = [
  "mathematics",
  "syllabus",
  "wording",
  "diagrams",
  "marking",
  "difficulty",
  "balance",
  "rights",
];
export function snapshot(doc) {
  const keys = [
    "title",
    "slug",
    "description",
    "kind",
    "origin",
    "board",
    "qualification",
    "subject",
    "syllabus",
    "syllabusRef",
    "relatedSlug",
    "year",
    "session",
    "component",
    "topics",
    "content",
    "questions",
    "original",
    "pageImages",
    "rights",
    "sourceUrl",
    "attribution",
    "licenseUrl",
    "externalOnly",
  ];
  // Keep snapshots of existing resources valid; new PDF fields are reviewed when present.
  for (const field of ["printable", "printablePages"])
    if (doc[field] != null) keys.push(field);
  const clean = (value) =>
    Array.isArray(value)
      ? value.map(clean)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.keys(value)
              .filter((k) => !k.startsWith("_") || k === "_ref")
              .sort()
              .map((k) => [k, clean(value[k])]),
          )
        : value;
  return JSON.stringify(
    clean(Object.fromEntries(keys.map((k) => [k, doc[k] ?? null]))),
  );
}
export function canPublish(doc) {
  if (!doc) return false;
  const publicApproval = hasPublicApproval(doc);
  if (
    !publicApproval && (
    !doc ||
    doc.reviewState !== "approved" ||
    !doc.reviewedBy ||
    !checks.every((k) => doc.checks?.[k]) ||
    doc.reviewSnapshot !== snapshot(doc))
  )
    return false;
  if (!isValidYear(doc.year)) return false;
  if (!["original", "specimen", "past-paper"].includes(doc.origin))
    return false;
  if (
    !doc.title ||
    !doc.slug ||
    !doc.attribution ||
    !["own", "ccby", "permission", "link-only"].includes(doc.rights)
  )
    return false;
  if (
    ["ccby", "permission"].includes(doc.rights) &&
    (!doc.sourceUrl || !doc.licenseUrl)
  )
    return false;
  if (
    doc.rights === "link-only" &&
    (!doc.externalOnly ||
      !doc.sourceUrl ||
      hasRepublishedContent(doc))
  )
    return false;
  if (doc.externalOnly && !doc.sourceUrl) return false;
  return true;
}
export function filterResources(resources, filters = {}) {
  const words = (filters.q || "")
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return resources.filter(
    (r) =>
      words.every((w) =>
        [
          r.title,
          r.description,
          r.board,
          r.syllabus,
          r.searchText,
          r.content,
          ...(r.questions || []).map((q) => q.prompt),
          ...(r.topics || []),
        ]
          .join(" ")
          .toLowerCase()
          .includes(w),
      ) &&
      [
        "board",
        "qualification",
        "subject",
        "syllabus",
        "syllabusRef",
        "relatedSlug",
        "year",
        "session",
        "component",
        "kind",
      ].every(
        (k) => !filters[k] || String(r[k] || "") === String(filters[k]),
      ) &&
      (!filters.topic || (r.topics || []).includes(filters.topic)),
  );
}
