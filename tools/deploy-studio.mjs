import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { parseEnv } from "node:util";
import { pathToFileURL } from "node:url";
import { normalizeWebsiteUrl } from "../shared/published-link.mjs";
import { isLocalHostname } from "../shared/site-url.mjs";

export function studioDeploymentEnv(env, siteUrl) {
  let site;
  for (const candidate of siteUrl
    ? [siteUrl]
    : [env.SITE_URL, env.SANITY_STUDIO_SITE_URL]) {
    try {
      const value = normalizeWebsiteUrl(candidate);
      const url = new URL(value);
      if (url.protocol === "https:" && !isLocalHostname(url.hostname)) {
        site = value;
        break;
      }
    } catch {
      /* check the next configured public address */
    }
  }
  if (!site)
    throw Error(
      "Pass --site-url https://your-student-website. A deployed editor needs its public website address.",
    );
  const projectId = env.SANITY_STUDIO_PROJECT_ID || env.SANITY_PROJECT_ID;
  if (!projectId || projectId === "configureme")
    throw Error(
      "Set the Sanity project ID in your existing local environment.",
    );
  const result = {
    ...env,
    SANITY_STUDIO_PROJECT_ID: projectId,
    SANITY_STUDIO_DATASET:
      env.SANITY_STUDIO_DATASET || env.SANITY_DATASET || "production",
    SANITY_STUDIO_SITE_URL: site,
    SANITY_STUDIO_BASEPATH: "/",
  };
  for (const key of ["SANITY_API_TOKEN", "MATHPIX_APP_ID", "MATHPIX_APP_KEY", "SANITY_BUILD_READ_TOKEN"])
    delete result[key];
  return result;
}
export function parseStudioDeployArgs(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    if (
      args[i] === "--site-url" &&
      args[i + 1] &&
      !args[i + 1].startsWith("--")
    )
      options.siteUrl = args[++i];
    else if (args[i] === "--check") options.check = true;
    else if (args[i] === "--build-only") options.buildOnly = true;
    else
      throw Error(
        "Unknown option: " +
          args[i] +
          ". Use --site-url <https-url>, --check or --build-only.",
      );
  }
  return options;
}
export async function deployStudio(options = {}) {
  const root = options.root || new URL("../", import.meta.url);
  const fileEnv = async (name) => {
    try {
      return parseEnv(await readFile(new URL(name, root), "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return {};
      throw error;
    }
  };
  const env = studioDeploymentEnv(
    {
      ...(await fileEnv(".env")),
      ...(await fileEnv("studio/.env")),
      ...(options.env || process.env),
    },
    options.siteUrl,
  );
  const cliConfig = await readFile(
    new URL("studio/sanity.cli.js", root),
    "utf8",
  );
  if (!/appId\s*:\s*['"][^'"]+['"]/.test(cliConfig))
    throw Error(
      "The existing Studio app ID is missing from studio/sanity.cli.js. Restore its deployment.appId before deploying; no new editor was created.",
    );
  const log = options.log || console.log;
  log(
    "Sanity-hosted Studio: project " +
      env.SANITY_STUDIO_PROJECT_ID +
      ", dataset " +
      env.SANITY_STUDIO_DATASET +
      ", website " +
      env.SANITY_STUDIO_SITE_URL,
  );
  log("This is a separate editor deployment from the Vercel /studio/ build.");
  if (options.check) {
    log("Configuration check complete. No editor was deployed.");
    return;
  }
  const args = [
    new URL("node_modules/sanity/bin/sanity", root).pathname,
    options.buildOnly ? "build" : "deploy",
  ];
  if (!options.buildOnly) args.push("--yes");
  const result = (options.spawn || spawnSync)(process.execPath, args, {
    cwd: new URL("studio/", root),
    env,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw Error(
      "Studio " +
        (options.buildOnly ? "build" : "deployment") +
        " failed. Keep the CLI output; no educational resource was published by this command.",
    );
  log(
    options.buildOnly
      ? "Sanity-hosted Studio build checked."
      : "Sanity-hosted editor updated. Reload it to load the admin review workflow.",
  );
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    await deployStudio(parseStudioDeployArgs(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
