import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, copyFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

async function runLauncher(t, { dotenv, mode } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), "paper-baobab-dev-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const name of ["tools", "web", "node_modules/gatsby", "other-directory"])
    await mkdir(path.join(root, name), { recursive: true });
  await copyFile(
    new URL("../tools/dev.mjs", import.meta.url),
    path.join(root, "tools/dev.mjs"),
  );
  await copyFile(
    new URL("../tools/terminal.mjs", import.meta.url),
    path.join(root, "tools/terminal.mjs"),
  );
  if (dotenv !== undefined) await writeFile(path.join(root, ".env"), dotenv);
  // A stand-in child reports only public configuration; no framework or CMS is contacted.
  await writeFile(
    path.join(root, "node_modules/gatsby/cli.js"),
    'console.log("LAUNCH_RESULT=" + JSON.stringify({mode:process.env.CONTENT_MODE,projectId:process.env.SANITY_PROJECT_ID,args:process.argv.slice(2)}));\n',
  );
  const env = { ...process.env };
  for (const name of [
    "CONTENT_MODE",
    "SANITY_PROJECT_ID",
    "PAPER_BAOBAB_STATIC_PREVIEW",
  ])
    delete env[name];
  if (mode !== undefined) env.CONTENT_MODE = mode;
  const result = spawnSync(
    process.execPath,
    [path.join(root, "tools/dev.mjs"), "--host", "127.0.0.1", "--port", "3012"],
    {
      cwd: path.join(root, "other-directory"),
      env,
      encoding: "utf8",
      timeout: 10000,
    },
  );
  if (result.error) throw result.error;
  const line = result.stdout
    .split("\n")
    .find((value) => value.startsWith("LAUNCH_RESULT="));
  return {
    ...result,
    child: line ? JSON.parse(line.slice("LAUNCH_RESULT=".length)) : undefined,
  };
}

test("development reads production mode and public CMS configuration from root .env", async (t) => {
  const result = await runLauncher(t, {
    dotenv: "CONTENT_MODE=production\nSANITY_PROJECT_ID=testproject\n",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.child.mode, "production");
  assert.equal(result.child.projectId, "testproject");
  assert.deepEqual(result.child.args, [
    "develop",
    "--host",
    "127.0.0.1",
    "--port",
    "3012",
  ]);
  assert.match(result.stdout, /CONTENT_MODE=production/);
});
test("an explicit shell content mode overrides root .env", async (t) => {
  const result = await runLauncher(t, {
    dotenv: "CONTENT_MODE=production\n",
    mode: "demo",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.child.mode, "demo");
});
test("development still starts in demo mode without a root .env", async (t) => {
  const result = await runLauncher(t);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.child.mode, "demo");
});
test("a root .env without a content mode retains the demo default", async (t) => {
  const result = await runLauncher(t, {
    dotenv: "SANITY_PROJECT_ID=testproject\n",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.child.mode, "demo");
});
test("a misspelled content mode fails before starting the frontend", async (t) => {
  const result = await runLauncher(t, { dotenv: "CONTENT_MODE=prodution\n" });
  assert.equal(result.status, 1);
  assert.equal(result.child, undefined);
  assert.match(result.stderr, /CONTENT_MODE must be demo or production/);
});
