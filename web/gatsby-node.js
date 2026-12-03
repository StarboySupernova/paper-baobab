const fs = require("fs");
const path = require("path");
exports.createPages = async ({ actions, reporter }) => {
  const { canPublish } = await import("../shared/review.mjs");
  const mode = process.env.CONTENT_MODE || "production";
  let resources = [];
  let liveTopics = [];
  if (mode === "demo" && process.env.VERCEL_ENV === "production")
    throw Error(
      "Refusing to put unreviewed demo content on Vercel production. Set CONTENT_MODE=production.",
    );
  if (mode === "demo")
    resources = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "../content/drafts.json")),
    );
  else if (process.env.SANITY_PROJECT_ID) {
    const { createClient } = require("@sanity/client");
    const client = createClient({
      projectId: process.env.SANITY_PROJECT_ID,
      dataset: process.env.SANITY_DATASET || "production",
      apiVersion: "2026-12-01",
      useCdn: false,
      perspective: "published",
    });
    liveTopics = await client.fetch(
      '*[_type=="topic" && !(_id in path("drafts.**"))]{title,description,"slug":slug.current,"color":"violet"}',
    );
    const docs = await client.fetch(
      '*[_type=="resource" && !(_id in path("drafts.**"))]{...,"originalUrl":original.asset->url,"pageImageUrls":pageImages[].asset->url,"questionDiagrams":questions[]{number,"images":diagrams[].asset->url},"questionSourcePapers":questions[]{number,"slug":sourcePaper->slug.current,"title":sourcePaper->title}}',
    );
    resources = docs
      .filter(canPublish)
      .map((x) => ({ ...x, slug: x.slug?.current || x.slug }));
  } else
    reporter.warn(
      "No Sanity project configured. Building an empty production collection; bundled drafts are excluded.",
    );
  const topics = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../content/topics.json")),
  );
  for (const topic of liveTopics)
    if (topic.slug && !topics.some((t) => t.slug === topic.slug))
      topics.push(topic);
  const seen = new Set();
  for (const resource of resources) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(resource.slug))
      throw Error(
        "Resource slug must be lowercase words separated by hyphens: " +
          resource.title,
      );
    if (seen.has(resource.slug))
      throw Error("Duplicate published resource slug: " + resource.slug);
    seen.add(resource.slug);
  }
  const demo = mode === "demo";
  const cards = resources.map((r) => {
    const {
      content,
      questions,
      pageImages,
      reviewSnapshot,
      reviewNotes,
      checks,
      ...card
    } = r;
    return {
      ...card,
      searchText: [content, ...(questions || []).map((q) => q.prompt)].join(
        " ",
      ),
    };
  });
  const common = {
    resources: cards,
    topics,
    demo,
    studioUrl: process.env.STUDIO_URL || "",
  };
  for (const name of [
    "index",
    "resources",
    "topics",
    "about",
    "sources",
    "admin",
  ])
    actions.createPage({
      path: name === "index" ? "/" : "/" + name + "/",
      component: path.resolve(__dirname, "src/templates/" + name + ".js"),
      context: common,
    });
  for (const resource of resources)
    actions.createPage({
      path: "/resources/" + resource.slug + "/",
      component: path.resolve(__dirname, "src/templates/resource.js"),
      context: { ...common, resource },
    });
  for (const topic of topics)
    actions.createPage({
      path: "/topics/" + topic.slug + "/",
      component: path.resolve(__dirname, "src/templates/topic.js"),
      context: { ...common, topic },
    });
  fs.mkdirSync(path.resolve(__dirname, "public/downloads"), {
    recursive: true,
  });
  if (demo && fs.existsSync(path.resolve(__dirname, "../content/downloads")))
    fs.cpSync(
      path.resolve(__dirname, "../content/downloads"),
      path.resolve(__dirname, "public/downloads"),
      { recursive: true },
    );
  else
    fs.rmSync(path.resolve(__dirname, "public/downloads"), {
      recursive: true,
      force: true,
    });
};
