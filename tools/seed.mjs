import { pathToFileURL } from "node:url";
import { seedBundledContent } from "./seed-bundled.mjs";
export { seedBundledContent };

export function parseSeedArgs(args) {
  const options = { dryRun: false, only: [] };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--dry-run") options.dryRun = true;
    else if (
      args[i] === "--only" &&
      args[i + 1] &&
      !args[i + 1].startsWith("--")
    ) {
      const slugs = args[++i].split(",");
      if (slugs.some((slug) => !slug.trim()))
        throw Error("--only requires one or more non-empty bundled slugs.");
      options.only.push(...slugs.map((slug) => slug.trim()));
    } else
      throw Error(
        "Unknown or incomplete option: " +
          args[i] +
          ". Use --dry-run and optional --only <bundled-slug>.",
      );
  }
  return options;
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    await seedBundledContent(parseSeedArgs(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
