import { canPublish } from "./review.mjs";

export function normalizeWebsiteUrl(value) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash)
    throw Error("Website URL must be an http(s) address without credentials, a query or a fragment.");
  return url.href.replace(/\/+$/, "");
}

export function getPublishedResourceUrl(published, websiteUrl) {
  if (!published || !published._id || /^(drafts|versions)\./.test(published._id) || !canPublish(published))
    return null;
  const slug = typeof published.slug === "string" ? published.slug : published.slug?.current;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug || "")) return null;
  return normalizeWebsiteUrl(websiteUrl) + "/resources/" + slug + "/";
}
