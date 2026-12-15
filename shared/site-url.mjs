import { normalizeWebsiteUrl } from "./published-link.mjs";
export const isLocalHostname = (name) =>
  ["localhost", "127.0.0.1", "[::1]", "::1", "0.0.0.0"].includes(name);
function safe(value, allowLocal = false) {
  if (!value) return null;
  try {
    const url = normalizeWebsiteUrl(value);
    return !allowLocal && isLocalHostname(new URL(url).hostname) ? null : url;
  } catch {
    return null;
  }
}
/** A separate Studio cannot infer an unrelated website's DNS name. */
export function resolveWebsiteUrl({
  location,
  configuredUrl,
  registeredUrl,
} = {}) {
  if (!location) return safe(registeredUrl) || safe(configuredUrl);
  if (/^\/studio(?:\/|$)/.test(location.pathname))
    return safe(location.origin, true);
  if (isLocalHostname(location.hostname))
    return safe(configuredUrl, true) || "http://localhost:3000";
  return safe(registeredUrl) || safe(configuredUrl);
}
export function buildWebsiteUrl(env = {}) {
  const configured = safe(
    env.SITE_URL,
    !env.VERCEL && !env.CF_PAGES && !env.NETLIFY,
  );
  return (
    configured ||
    safe(
      env.VERCEL_PROJECT_PRODUCTION_URL &&
        "https://" + env.VERCEL_PROJECT_PRODUCTION_URL,
    ) ||
    safe(env.URL) ||
    safe(env.CF_PAGES_URL) ||
    safe(env.VERCEL_URL && "https://" + env.VERCEL_URL) ||
    "http://localhost:3000"
  );
}
export function previewOrigins(studioUrl, currentOrigin) {
  const origins = [currentOrigin];
  try {
    if (studioUrl) origins.push(new URL(studioUrl).origin);
  } catch {
    /* same-origin preview remains available */
  }
  return [...new Set(origins.filter(Boolean))];
}
