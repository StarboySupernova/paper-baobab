import { terminalTitle } from "./terminal.mjs";
terminalTitle("Website");
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "node:process";
// Resolve from this file so the root .env is loaded before choosing a mode.
// Variables already supplied by the shell take precedence.
try {
  loadEnvFile(new URL("../.env", import.meta.url));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const args = process.argv.slice(2);
const get = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i < 0 ? fallback : args[i + 1];
};
if (process.env.PAPER_BAOBAB_STATIC_PREVIEW === "true") {
  const root = fileURLToPath(new URL("../dist/", import.meta.url));
  const types = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
    ".pdf": "application/pdf",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
  };
  createServer(async (req, res) => {
    try {
      const relative = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      let dest = path.resolve(root, "." + relative);
      if (dest !== root && !dest.startsWith(root + path.sep))
        throw Error("Invalid path");
      if ((await stat(dest)).isDirectory())
        dest = path.join(dest, "index.html");
      const body = await readFile(dest);
      res.writeHead(200, {
        "Content-Type": types[path.extname(dest)] || "application/octet-stream",
      });
      res.end(body);
    } catch {
      res.writeHead(404, { "Content-Type": "text/html" });
      res.end(
        await readFile(path.join(root, "404.html")).catch(() => "Not found"),
      );
    }
  }).listen(Number(get("--port", "3000")), get("--host", "0.0.0.0"), () =>
    console.log("Paper Baobab static preview ready"),
  );
} else {
  const contentMode = process.env.CONTENT_MODE || "demo";
  if (!["demo", "production"].includes(contentMode)) {
    console.error(
      "CONTENT_MODE must be demo or production. Check your shell and root .env.",
    );
    process.exit(1);
  }
  console.log(
    "Paper Baobab development. CONTENT_MODE=" +
      contentMode +
      (contentMode === "demo"
        ? " (bundled drafts for review)."
        : " (published Sanity resources)."),
  );
  const child = spawn(
    process.execPath,
    [
      "../node_modules/gatsby/cli.js",
      "develop",
      "--host",
      get("--host", "0.0.0.0"),
      "--port",
      get("--port", "3000"),
    ],
    {
      cwd: new URL("../web", import.meta.url),
      stdio: "inherit",
      env: { ...process.env, CONTENT_MODE: contentMode },
    },
  );
  child.on("exit", (code) => process.exit(code || 0));
  for (const sig of ["SIGINT", "SIGTERM"])
    process.on(sig, () => child.kill(sig));
}
