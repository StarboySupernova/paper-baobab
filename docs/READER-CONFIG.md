# Reader and development configuration fix

This patch handles resources without topic tags, renders worked solutions for individual subparts, and loads the root `.env` before the development launcher chooses a content mode. It also removes obsolete Poppler installation instructions. No new npm dependencies are required.

## Apply on your Mac

1. Stop the running frontend with Control-C in its Terminal tab.
2. Unzip the patch and move the `PAPER-BAOBAB-Reader-Config-Fix` folder into the `PAPER-BAOBAB` project folder containing `package.json`.
3. In Terminal, open that project folder and run:

```sh
node PAPER-BAOBAB-Reader-Config-Fix/apply.mjs
```

The installer checks every edit before writing, backs up affected files under `.paper-baobab-backups/reader-config-<timestamp>/`, then runs five development-configuration tests. It refuses unexpected code rather than replacing your files blindly. Applying the same patch again is safe. It never edits your `.env` files, educational content, tokens, worker or lockfile.

## Choose the content you want to see

Open the root `.env` in your editor. Update its existing `CONTENT_MODE` line, avoiding duplicate definitions:

```dotenv
CONTENT_MODE=production
```

Then run:

```sh
npm run dev
```

Startup should include `CONTENT_MODE=production (published Sanity resources)`. Open http://localhost:3000. This mode requires the real Sanity project/dataset configuration and shows only approved, published resources. Drafts stay out; an empty library can be expected before any resources have completed review and publication.

For a temporary private review of the bundled drafts instead, run:

```sh
CONTENT_MODE=demo npm run dev
```

Precedence is: a shell variable, then root `.env`, then `demo` when neither specifies a mode. If you previously used `export CONTENT_MODE=...`, run `unset CONTENT_MODE` to return control to the file. Restart development after changing `.env`. A misspelled mode stops with a useful error.

## Check the patch

Use Node 24 for this project's Gatsby builds; the supported range in `package.json` is Node 22.13 or later, below 26.

```sh
npm test
CONTENT_MODE=production npm run build
```

There are now 26 automated tests, including six PDF checks. The production build still requires your real CMS configuration and approved content to produce a populated library. For a separate private draft build, explicitly use `CONTENT_MODE=demo npm run build`. The existing Vercel production guard still refuses demo content.

For a resource with a saved subpart solution, the reader now shows a separate **Show worked solution for (a)** control under that subpart. Whole-question solutions keep their existing control. Empty subpart solutions create no control. Resources without topic tags remain readable and searchable but do not appear under a particular topic.

`npm run dev` runs on your Mac. Your Vercel deployment runs `npm run build`; commit and push these source changes through your normal deployment workflow. The static website still does not start the extraction worker.

## Validation performed for this patch

- All 26 automated tests passed on Node 24, including PDF extraction/rendering and approval guards.
- Actual React template rendering was checked with missing, null and empty topic tags on the home and topic pages.
- The reader rendered a subpart solution and a whole-question solution with KaTeX, omitted an absent subpart solution, and handled a question without subparts.
- The installer was checked against this source export, including repeated application and rejecting an unexpected file before any edits.

A full Gatsby build and live Sanity/Vercel publishing test are still checks to run in your connected project.
