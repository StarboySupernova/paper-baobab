import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  studioDeploymentEnv,
  parseStudioDeployArgs,
  deployStudio,
} from "../tools/deploy-studio.mjs";
const env = {
  SANITY_PROJECT_ID: "project123",
  SANITY_DATASET: "production",
  SANITY_API_TOKEN: "worker-private",
  MATHPIX_APP_ID: "private",
  MATHPIX_APP_KEY: "private",
  SANITY_AUTH_TOKEN: "cli-login",
  SITE_URL: "http://localhost:3000",
  SANITY_STUDIO_BASEPATH: "/studio",
};
test("separate Sanity deployment uses the public website and root path without forwarding worker credentials", () => {
  const next = studioDeploymentEnv(env, "https://paperbaobab.vercel.app");
  assert.equal(next.SANITY_STUDIO_PROJECT_ID, "project123");
  assert.equal(next.SANITY_STUDIO_DATASET, "production");
  assert.equal(next.SANITY_STUDIO_SITE_URL, "https://paperbaobab.vercel.app");
  assert.equal(next.SANITY_STUDIO_BASEPATH, "/");
  for (const k of ["SANITY_API_TOKEN", "MATHPIX_APP_ID", "MATHPIX_APP_KEY"])
    assert.equal(next[k], undefined);
  assert.equal(next.SANITY_AUTH_TOKEN, "cli-login");
  assert.equal(env.SANITY_API_TOKEN, "worker-private");
  for (const url of [
    "http://localhost:3000",
    "http://example.com",
    "javascript:alert(1)",
  ])
    assert.throws(() => studioDeploymentEnv(env, url), /public website/);
  assert.throws(
    () =>
      studioDeploymentEnv(
        { ...env, SANITY_PROJECT_ID: "configureme" },
        "https://example.com",
      ),
    /project ID/,
  );
});
test("the deployment configuration check never spawns or deploys; deployment targets the installed CLI with existing app config", async () => {
  const folder = await mkdtemp(join(tmpdir(), "pb-studio-deploy-")),
    root = pathToFileURL(folder + "/");
  try {
    await mkdir(new URL("studio/", root));
    await writeFile(
      new URL(".env", root),
      "SANITY_PROJECT_ID=project123\nSANITY_API_TOKEN=private\n",
    );
    await writeFile(
      new URL("studio/.env", root),
      "SANITY_STUDIO_DATASET=production\n",
    );
    await writeFile(
      new URL("studio/sanity.cli.js", root),
      'export default {deployment:{appId:"existing-app"}}',
    );
    const args = {
      root,
      env: {},
      siteUrl: "https://paperbaobab.vercel.app",
      log() {},
      spawn() {
        throw Error("must not spawn");
      },
    };
    await deployStudio({ ...args, check: true });
    let calls = 0;
    for (const buildOnly of [true, false])
      await deployStudio({
        ...args,
        buildOnly,
        spawn(exe, argv, options) {
          calls++;
          assert.equal(exe, process.execPath);
          assert.equal(
            argv[0],
            new URL("node_modules/sanity/bin/sanity", root).pathname,
          );
          assert.deepEqual(
            argv.slice(1),
            buildOnly ? ["build"] : ["deploy", "--yes"],
          );
          assert.equal(options.cwd.href, new URL("studio/", root).href);
          assert.equal(options.env.SANITY_API_TOKEN, undefined);
          assert.equal(options.env.SANITY_STUDIO_BASEPATH, "/");
          return { status: 0 };
        },
      });
    assert.equal(calls, 2);
    await assert.rejects(
      deployStudio({ ...args, spawn: () => ({ status: 1 }) }),
      /deployment failed/,
    );
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
test("deployment arguments reject incomplete or unknown options", () => {
  assert.deepEqual(
    parseStudioDeployArgs(["--site-url", "https://example.com", "--check"]),
    { siteUrl: "https://example.com", check: true },
  );
  for (const args of [["--site-url"], ["--force"], ["--site-url", "--check"]])
    assert.throws(() => parseStudioDeployArgs(args), /Unknown option/);
});
