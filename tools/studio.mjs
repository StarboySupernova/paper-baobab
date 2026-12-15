import { spawn } from "node:child_process";
import { terminalTitle } from "./terminal.mjs";
terminalTitle("Studio");
console.log("[Studio] Editing workspace: http://localhost:3333");
const child = spawn(
  process.execPath,
  ["../node_modules/sanity/bin/sanity", "dev", "--host", "0.0.0.0"],
  {
    cwd: new URL("../studio/", import.meta.url),
    stdio: "inherit",
    env: process.env,
  },
);
child.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on("exit", (code) => process.exit(code || 0));
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
