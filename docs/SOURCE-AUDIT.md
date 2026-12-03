# Supplied project audit

The export was inspected on 1 December 2026. It contains Gatsby ^4.6.0, React ^17.0.1, Sanity Studio ^2.25 and gatsby-source-sanity ^7.3.2. Existing publication file references, categories, programmatic page creation, resource templates and search informed this implementation. Gatsby 5.16.1 / React 19 and Sanity 6.25.0 replace those old versions; current npm manifests were checked. The `web/` and `studio/` separation remains.

The old marketing pages and organisation data do not belong to Paper Baobab. Old .env files and dataset exports were deliberately not migrated. Create a new Sanity project; never point the importer at the supplied project's dataset. The supplied README states MIT while its root manifest says ISC: the new implementation does not copy its proprietary content or images, and records Christian Simbarashe's supplied foundation here.

The original SVG was rendered before design. Its purple/coral gradients, thin contours, pale blue canvas, wave separators and layered translucent cards were reconstructed in semantic HTML/CSS with original mathematical illustrations. No flattened interface image is used.

Build-time GROQ replaces the plugin-specific GraphQL sourcing to keep drafts out using a shared publication guard, and to build without CMS credentials for private review. Gatsby still generates static resource and topic pages. Search is local over the published metadata; large future collections should move search/indexing to a dedicated service. Sanity publishing requires a site rebuild (webhook or manual).
