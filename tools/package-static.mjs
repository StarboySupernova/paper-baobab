import { cp, rm } from "node:fs/promises";
await rm("dist", { recursive: true, force: true });
await cp("web/public", "dist", { recursive: true });
await cp("studio/dist", "dist/studio", { recursive: true });
console.log("Static website is ready in dist/");
