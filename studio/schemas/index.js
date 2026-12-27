import { defineType, defineField } from "sanity";
import YearInput from "../components/YearInput.jsx";
import { isAdministrator } from "../../shared/studio-access.mjs";
import { hasRepublishedContent } from "../../shared/resource-rights.mjs";
const list = (name, title, options, extra = {}) =>
  defineField({
    name,
    title,
    type: "string",
    options: { list: options },
    ...extra,
  });
const str = (name, title, extra = {}) =>
  defineField({ name, title, type: "string", ...extra });
const text = (name, title, extra = {}) =>
  defineField({ name, title, type: "text", rows: 5, ...extra });
const required = (Rule) => Rule.required();
const subpart = defineType({
  name: "subpart",
  title: "Subpart",
  type: "object",
  fields: [
    str("label", "Label, e.g. a(i)", { validation: required }),
    text("prompt", "Question text (Markdown + LaTeX)"),
    { name: "marks", type: "number", validation: (R) => R.min(0) },
    text("solution", "Worked solution (Markdown + LaTeX)"),
  ],
});
const question = defineType({
  name: "question",
  title: "Question",
  type: "object",
  fields: [
    str("number", "Source question number", { validation: required }),
    text("prompt", "Question (Markdown + LaTeX)", {
      description:
        "Inline math: $x^2$. Display math: $$x^2$$. Preserve all wording and mathematical notation.",
    }),
    { name: "marks", type: "number", validation: (R) => R.min(0) },
    {
      name: "sourcePage",
      title: "Original page number",
      type: "number",
      validation: (R) => R.min(1),
    },
    str("sourceReference", "Source reference"),
    {
      name: "sourcePaper",
      title: "Complete paper (when this is a topic extract)",
      type: "reference",
      to: [{ type: "resource" }],
      weak: true,
    },
    { name: "subparts", type: "array", of: [{ type: "subpart" }] },
    {
      name: "diagrams",
      type: "array",
      of: [
        {
          type: "image",
          fields: [
            str("alt", "Diagram description", { validation: required }),
            str("caption", "Caption"),
          ],
        },
      ],
    },
    text("solution", "Worked solution (Markdown + LaTeX)"),
    {
      name: "topicSuggestions",
      title: "Suggested topics (unverified)",
      type: "array",
      of: [{ type: "string" }],
    },
    text("approach", "Method / approach (optional, Markdown + LaTeX)"),
    text(
      "teachingNote",
      "Exam tip / teaching note (optional, Markdown + LaTeX)",
    ),
  ],
  preview: {
    select: { title: "number", subtitle: "prompt" },
    prepare: ({ title, subtitle }) => ({
      title: "Question " + title,
      subtitle,
    }),
  },
});
const checkNames = [
  "mathematics",
  "syllabus",
  "wording",
  "diagrams",
  "marking",
  "difficulty",
  "balance",
  "rights",
];
const resource = defineType({
  name: "resource",
  title: "Educational resource",
  type: "document",
  groups: [
    { name: "metadata", title: "Metadata", default: true },
    { name: "content", title: "Structured content" },
    { name: "source", title: "Original & rights" },
    { name: "review", title: "Admin review" },
  ],
  initialValue: {
    reviewState: "draft",
    subject: "Mathematics",
    rights: "unknown",
    origin: "original",
    checks: {},
  },
  fields: [
    str("title", "Title", { validation: required, group: "metadata" }),
    {
      name: "slug",
      type: "slug",
      options: { source: "title" },
      validation: required,
      group: "metadata",
    },
    text("description", "Short description", { group: "metadata" }),
    list(
      "kind",
      "Resource type",
      [
        "Past paper",
        "Specimen paper",
        "Practice paper",
        "Marking scheme",
        "Marking guide",
        "Topic questions",
        "Worked solutions",
        "Revision notes",
      ],
      { validation: required, group: "metadata" },
    ),
    list(
      "origin",
      "Origin",
      [
        { title: "Genuine past examination", value: "past-paper" },
        { title: "Official specimen", value: "specimen" },
        { title: "Paper Baobab original", value: "original" },
        { title: "Needs classification", value: "unclassified" },
      ],
      { validation: required, group: "metadata" },
    ),
    str("board", "Exam board", {
      group: "metadata",
      options: { list: ["ZIMSEC", "Cambridge", "DBE"] },
      validation: required,
    }),
    str("qualification", "Qualification", {
      group: "metadata",
      options: { list: ["O Level", "A Level", "IGCSE", "NSC Grade 12"] },
      validation: required,
    }),
    str("subject", "Subject", { group: "metadata", validation: required }),
    str("syllabus", "Syllabus version / code", {
      group: "metadata",
      description:
        "Do not assert alignment until the current official syllabus has been checked.",
      validation: required,
    }),
    {
      name: "syllabusRef",
      title: "Detailed syllabus record",
      type: "reference",
      to: [{ type: "syllabus" }],
      group: "metadata",
    },
    {
      name: "year",
      title: "Examination / publication year",
      type: "number",
      group: "metadata",
      components: { input: YearInput },
      description:
        "Optional for undated resources. Select a full four-digit year.",
      validation: (R) => R.integer().min(1900).max(2100),
    },
    str("session", "Examination session", { group: "metadata" }),
    str("component", "Paper / component / variant", { group: "metadata" }),
    {
      name: "topics",
      type: "array",
      of: [{ type: "string" }],
      options: { layout: "tags" },
      group: "metadata",
      description:
        "Topic slugs, e.g. algebra, calculus. Create matching topic records when expanding.",
    },
    str("relatedSlug", "Accompanying paper / guide slug", {
      group: "metadata",
    }),
    text("content", "Reading content (Markdown + LaTeX)", {
      group: "content",
      rows: 24,
      description:
        "Write structured content directly here. It does not need a PDF round trip.",
    }),
    {
      name: "questions",
      type: "array",
      of: [{ type: "question" }],
      group: "content",
    },
    {
      name: "original",
      title: "Preserved uploaded source",
      type: "file",
      options: { accept: ".pdf", storeOriginalFilename: true },
      group: "source",
      description:
        "Sanity asset URLs are publicly accessible, including files attached to drafts.",
    },
    {
      name: "printable",
      title: "Student printable PDF",
      type: "file",
      options: { accept: ".pdf" },
      group: "source",
      description:
        "The clean student edition. Changing this file requires approval of the new revision. The uploaded source is retained separately.",
    },
    {
      name: "printablePages",
      title: "Student PDF page images",
      type: "array",
      of: [{ type: "image" }],
      group: "source",
    },
    text("extractedIntroduction", "Extracted front matter (source text)", {
      group: "source",
      readOnly: true,
      description:
        "Preserved for correction. Copy any student-facing instructions into Reading content; check them against the original PDF.",
    }),
    {
      name: "pageImages",
      title: "Original page images (diagram fallback)",
      type: "array",
      of: [{ type: "image", fields: [str("alt", "Page description")] }],
      group: "source",
    },
    list(
      "rights",
      "Republication rights",
      [
        { title: "Paper Baobab owns the original", value: "own" },
        { title: "Exact edition licensed CC BY", value: "ccby" },
        { title: "Written permission recorded", value: "permission" },
        { title: "External link only", value: "link-only" },
        { title: "Unknown - cannot publish", value: "unknown" },
      ],
      { group: "source", validation: required },
    ),
    {
      name: "externalOnly",
      title: "Link to source only (no document republication)",
      type: "boolean",
      group: "source",
    },
    { name: "sourceUrl", title: "Source URL", type: "url", group: "source" },
    {
      name: "licenseUrl",
      title: "Licence / permission record URL",
      type: "url",
      group: "source",
    },
    text("attribution", "Attribution & changes made", {
      group: "source",
      validation: required,
    }),
    list(
      "reviewState",
      "Workflow stage",
      [
        { title: "Draft", value: "draft" },
        { title: "Awaiting admin review", value: "review" },
        { title: "Approved", value: "approved" },
      ],
      { readOnly: true, group: "review" },
    ),
    {
      name: "checks",
      title: "Admin review checklist",
      type: "object",
      group: "review",
      readOnly: ({ currentUser }) => !isAdministrator(currentUser),
      fields: checkNames.map((name) => ({
        name,
        title: {
          mathematics: "Mathematics is correct",
          syllabus: "Syllabus / level and any alignment claims checked",
          wording: "Wording and source transcription checked",
          diagrams: "Diagrams and labels checked (or not applicable)",
          marking: "Marks and marking checked (or not applicable)",
          difficulty: "Difficulty appropriate for stated level",
          balance: "Assessment balance checked for resource scope",
          rights: "Exact source rights and attribution confirmed",
        }[name],
        type: "boolean",
      })),
    },
    text("reviewNotes", "Review notes", { group: "review" }),
    str("reviewedBy", "Approved by", { readOnly: true, group: "review" }),
    { name: "reviewedAt", type: "datetime", readOnly: true, group: "review" },
    { name: "reviewSnapshot", type: "text", hidden: true },
    {name:"publication",title:"Public content validation",type:"object",hidden:true,readOnly:true,
      fields:[{name:"version",type:"number"},{name:"contentHash",type:"string"}]},
  ],
  validation: (R) =>
    R.custom((doc) => {
      if (!doc) return true;
      if (
        doc.rights === "link-only" &&
        (!doc.externalOnly ||
          !doc.sourceUrl ||
          hasRepublishedContent(doc))
      )
        return "Link-only resources must contain a source URL, no uploaded PDFs, page images or republished text/questions, and have external-only enabled.";
      if (
        ["ccby", "permission"].includes(doc.rights) &&
        (!doc.sourceUrl || !doc.licenseUrl)
      )
        return "Licensed resources require exact source and licence/permission URLs.";
      if (doc.externalOnly && !doc.sourceUrl)
        return "External resources need a source URL.";
      return true;
    }),
  preview: {
    select: { title: "title", subtitle: "reviewState", media: "original" },
  },
});
const resourceReview = defineType({
  name:"resourceReview",title:"Publication review history",type:"document",readOnly:true,
  fields:[
    str("resourceId","Resource ID"),str("publicContentHash","Published content hash"),
    str("reviewedBy","Reviewer"),{name:"reviewedAt",type:"datetime"},
    text("reviewNotes","Review notes"),text("reviewSnapshot","Reviewed content"),
    text("archivedDocument","Archived source document"),
    {name:"checks",type:"object",fields:checkNames.map(name=>({name,type:"boolean"}))},
  ],
});
const importJob = defineType({
  name: "importJob",
  title: "Processing job",
  type: "document",
  fields: [
    str("filename", "Filename", { readOnly: true }),
    {
      name: "resource",
      type: "reference",
      to: [{ type: "resource" }],
      weak: true,
      readOnly: true,
    },
    { name: "original", type: "file", readOnly: true },
    list("provider", "Extraction provider", ["local", "mathpix"], {
      readOnly: true,
    }),
    list(
      "status",
      "Status",
      ["queued", "processing", "needs-review", "failed", "blocked"],
      { readOnly: true },
    ),
    text("message", "Status / error", { readOnly: true }),
    { name: "attempts", type: "number", readOnly: true },
    { name: "providerId", type: "string", readOnly: true },
    { name: "submissionState", type: "string", readOnly: true },
    {
      name: "paidApproved",
      title: "Editor approved a paid submission",
      type: "boolean",
      readOnly: true,
    },
    { name: "startedAt", type: "datetime", readOnly: true },
    { name: "finishedAt", type: "datetime", readOnly: true },
    { name: "leaseUntil", type: "datetime", readOnly: true },
    { name: "leaseToken", type: "string", readOnly: true, hidden: true },
    text("rawText", "Raw extraction (before correction)", {
      readOnly: true,
      rows: 25,
    }),
  ],
  preview: { select: { title: "filename", subtitle: "status" } },
});
const syllabus = defineType({
  name: "syllabus",
  title: "Syllabus version",
  type: "document",
  fields: [
    str("title", "Title", { validation: required }),
    str("board", "Board"),
    str("qualification", "Qualification"),
    str("subject", "Subject"),
    str("code", "Exact syllabus code / variant"),
    str("version", "Years / edition"),
    { name: "officialUrl", type: "url" },
    list("verification", "Verification", ["pending", "checked"], {
      initialValue: "pending",
    }),
    text("scopeNotes", "Routes, components and unresolved questions"),
    {
      name: "topicMapping",
      type: "array",
      of: [
        {
          type: "object",
          fields: [
            str("reference", "Official section / objective"),
            str("topicSlug", "Paper Baobab topic slug"),
            text("notes", "Coverage notes"),
          ],
        },
      ],
    },
  ],
});
const taxonomy = (name) =>
  defineType({
    name,
    title: name.charAt(0).toUpperCase() + name.slice(1),
    type: "document",
    fields: [
      str("title", "Title", { validation: required }),
      { name: "slug", type: "slug", options: { source: "title" } },
      text("description", "Description"),
      str("code", "Code"),
      { name: "sourceUrl", type: "url" },
    ],
  });
const websiteSettings = defineType({
  name: "websiteSettings",
  title: "Website settings",
  type: "document",
  fields: [
    {
      name: "websiteUrl",
      title: "Main student website address",
      type: "url",
      description:
        "Only needed if Studio is hosted separately. Studio served at /studio/ automatically uses its current website domain.",
      validation: (R) => R.uri({ scheme: ["https"] }),
      readOnly: ({ currentUser }) => !isAdministrator(currentUser),
    },
  ],
});
export const schemaTypes = [
  websiteSettings,
  resource,
  question,
  subpart,
  importJob,
  resourceReview,
  syllabus,
  ...["topic", "examBoard", "qualification", "subject"].map(taxonomy),
];
