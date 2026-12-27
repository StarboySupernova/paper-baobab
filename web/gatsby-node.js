const fs = require("fs");
const path = require("path");
exports.createPages = async ({ actions, reporter }) => {
  const { publicResource } = await import("../shared/public-resource.mjs");
  const { canPublish } = await import("../shared/review.mjs");
  const { mergeTopics } = await import("../shared/topics.mjs");
  const { studentReadingResource } = await import("../shared/resource-rights.mjs");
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
      token: process.env.SANITY_BUILD_READ_TOKEN || undefined,
    });
    liveTopics = await client.fetch(
      '*[_type=="topic" && !(_id in path("drafts.**"))]{title,description,"slug":slug.current}',
    );
    const docs = await client.fetch(
      '*[_type=="resource" && !(_id in path("drafts.**"))]{...,"originalUrl":original.asset->url,"printableUrl":printable.asset->url,"printablePageUrls":printablePages[].asset->url,"pageImageUrls":pageImages[].asset->url,"questionDiagrams":questions[]{number,"images":diagrams[].asset->url},"questionSourcePapers":questions[]{number,"slug":sourcePaper->slug.current,"title":sourcePaper->title}}',
    );
    if (docs.some(doc => doc.reviewedBy || doc.reviewSnapshot || doc.reviewNotes))
      reporter.warn("Legacy public review metadata remains. Run privacy:migrate -- --check, then --apply after deploying both Studios.");
    resources = docs
      .filter(canPublish)
      .map((x) => ({ ...studentReadingResource(x), slug: x.slug?.current || x.slug }));
  } else
    reporter.warn(
      "No Sanity project configured. Building an empty production collection; bundled drafts are excluded.",
    );
  const bundledTopics = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../content/topics.json")),
  );
  const topics = mergeTopics(bundledTopics, liveTopics);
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
  if (demo) {
    const { sourceSignature } = await import("../shared/restore-original.mjs");
    const { createHash } = require("node:crypto");
    const manifestPath = path.resolve(
      __dirname,
      "../content/printables/manifest.json",
    );
    const manifest = fs.existsSync(manifestPath)
      ? JSON.parse(fs.readFileSync(manifestPath))
      : {};
    resources = resources.map((resource) => ({
      ...resource,
      demoPdfAvailable:
        createHash("sha256").update(sourceSignature(resource)).digest("hex") ===
        manifest[resource.slug]?.sourceSha256,
    }));
  }
  resources = resources.map(publicResource);
  const cards = resources.map((r) => {
    const {
      content,
      questions,
      pageImages,
      printablePages,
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
  actions.createPage({
    path: "/preview/",
    component: path.resolve(__dirname, "src/templates/preview.js"),
    context: {
      resources: cards,
      studioUrl: process.env.STUDIO_URL || "http://localhost:3333",
    },
  });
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
  fs.rmSync(path.resolve(__dirname, "public/downloads"), {
    recursive: true,
    force: true,
  });
  fs.mkdirSync(path.resolve(__dirname, "public/downloads"), {
    recursive: true,
  });
  if (demo && fs.existsSync(path.resolve(__dirname, "../content/printables")))
    for (const r of resources.filter((r) => r.demoPdfAvailable))
      fs.copyFileSync(
        path.resolve(__dirname, "../content/printables/" + r.slug + ".pdf"),
        path.resolve(__dirname, "public/downloads/" + r.slug + ".pdf"),
      );
  else
    fs.rmSync(path.resolve(__dirname, "public/downloads"), {
      recursive: true,
      force: true,
    });
};
