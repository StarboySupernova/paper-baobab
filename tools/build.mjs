import { publicEnv, verify } from "./verify-assets.mjs";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { buildWebsiteUrl } from "../shared/site-url.mjs";
if (existsSync(new URL("../.env", import.meta.url)))
  process.loadEnvFile(new URL("../.env", import.meta.url));
process.env.SITE_URL = buildWebsiteUrl(process.env);
if (process.env.STUDIO_URL) {
  try {
    const url = new URL(process.env.STUDIO_URL);
    if (["localhost", "127.0.0.1", "0.0.0.0"].includes(url.hostname))
      delete process.env.STUDIO_URL;
  } catch {
    /* relative /studio/ is supported */
  }
}
const root = new URL("../", import.meta.url);
function run(args, env = process.env) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    stdio: "inherit",
    env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
// Old generated pages must not survive an unpublish or a change of content mode.
await Promise.all(["../web/public/", "../web/.cache/"].map(name =>
  rm(new URL(name, import.meta.url), { recursive: true, force: true })));
const web = spawnSync(
  process.execPath,
  ["../node_modules/gatsby/cli.js", "build"],
  {
    cwd: new URL("../web/", import.meta.url),
    stdio: "inherit",
    env: {...publicEnv(process.env), ...(process.env.SANITY_BUILD_READ_TOKEN ? {SANITY_BUILD_READ_TOKEN:process.env.SANITY_BUILD_READ_TOKEN} : {})},
  },
);
if (web.error) throw web.error;
if (web.status !== 0) process.exit(web.status || 1);
const studioEnv = {
  ...process.env,
  SANITY_STUDIO_BASEPATH: "/studio",
  SANITY_STUDIO_PROJECT_ID:
    process.env.SANITY_STUDIO_PROJECT_ID ||
    process.env.SANITY_PROJECT_ID ||
    "configureme",
  SANITY_STUDIO_DATASET:
    process.env.SANITY_STUDIO_DATASET ||
    process.env.SANITY_DATASET ||
    "production",
  SANITY_STUDIO_SITE_URL: buildWebsiteUrl(process.env),
};
// Studio only needs public project configuration and browser authentication.
for (const name of ["SANITY_API_TOKEN", "MATHPIX_APP_KEY", "MATHPIX_APP_ID", "SANITY_BUILD_READ_TOKEN"])
  delete studioEnv[name];
const result = spawnSync(
  process.execPath,
  ["../node_modules/sanity/bin/sanity", "build"],
  {
    cwd: new URL("../studio/", import.meta.url),
    stdio: "inherit",
    env: studioEnv,
  },
);
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
run(["tools/package-static.mjs"], publicEnv(process.env));
await verify((await import("node:url")).fileURLToPath(new URL("../dist/", import.meta.url)), process.env);
