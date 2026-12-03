import { createClient } from "@sanity/client";
import { readFile } from "node:fs/promises";
if (!process.env.SANITY_PROJECT_ID || !process.env.SANITY_API_TOKEN) {
  console.error(
    "Set the new SANITY_PROJECT_ID and server-only SANITY_API_TOKEN before importing drafts.",
  );
  process.exit(1);
}
const client = createClient({
  projectId: process.env.SANITY_PROJECT_ID,
  dataset: process.env.SANITY_DATASET || "production",
  token: process.env.SANITY_API_TOKEN,
  apiVersion: "2026-12-01",
  useCdn: false,
});
const drafts = JSON.parse(
  await readFile(new URL("../content/drafts.json", import.meta.url)),
);
for (const resource of drafts) {
  const exists = (
    await client.getDocuments([
      resource._id,
      resource._id.replace(/^drafts\./, ""),
    ])
  ).some(Boolean);
  if (exists) {
    console.log("Existing resource retained: " + resource.title);
    continue;
  }
  const pdf = new URL(
    "../content/downloads/" + resource.slug + ".pdf",
    import.meta.url,
  );
  let original;
  try {
    const asset = await client.assets.upload("file", await readFile(pdf), {
      filename: resource.slug + ".pdf",
      contentType: "application/pdf",
    });
    original = {
      _type: "file",
      asset: { _type: "reference", _ref: asset._id },
    };
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const doc = {
    ...resource,
    slug: { _type: "slug", current: resource.slug },
    reviewState: "draft",
    checks: {},
    ...(original ? { original } : {}),
    questions: resource.questions.map((q) => ({
      ...q,
      _type: "question",
      subparts: q.subparts.map((s, i) => ({
        ...s,
        _type: "subpart",
        _key: "s" + i,
      })),
    })),
  };
  await client.createIfNotExists(doc);
  console.log("Draft retained: " + resource.title);
}
const topics = JSON.parse(
  await readFile(new URL("../content/topics.json", import.meta.url)),
);
for (const topic of topics)
  await client.createIfNotExists({
    _id: "pb-topic-" + topic.slug,
    _type: "topic",
    title: topic.title,
    slug: { _type: "slug", current: topic.slug },
    description: topic.description,
  });
console.log("No educational resource was published.");
const syllabuses = JSON.parse(
  await readFile(new URL("../content/syllabuses.json", import.meta.url)),
);
for (const syllabus of syllabuses) await client.createIfNotExists(syllabus);
console.log("Pending syllabus mapping records imported as drafts.");
