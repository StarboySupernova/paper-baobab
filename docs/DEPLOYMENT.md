See [current deployment and domain handling](OPERATIONS.md#hosting-and-domain-detection) for the combined website/Studio build and preview addresses.

# Deployment and cost notes

Checked 1 December 2026. Keep provider prices/limits under review.

## Vercel

Vercel is a supported static deployment target. Root: repository root; framework: Other; install: `npm ci`; build: `npm run build`; output: `dist`. `vercel.json` supplies clean trailing-slash URLs and baseline headers. Set the public read-only CMS variables, canonical `SITE_URL`, optional `STUDIO_URL`, and `CONTENT_MODE=production`.

Hobby is restricted to non-commercial personal use. Vercel's guidance includes receiving payment to create/update/host the website in commercial usage; students paying nothing does not establish eligibility. This is a  project, so do not assume Hobby is suitable while waiting for  payment. Pro currently starts at USD $20 per developer seat/month, plus usage above included allowances; confirm your actual plan. No paid hosting plan was activated.

Hobby currently lists 100 GB fast data transfer and 1 million CDN requests/month. PDFs served directly from Sanity count against Sanity asset bandwidth instead. These are usage examples, not a recommendation to put an ineligible project on Hobby.

Sources: https://vercel.com/docs/limits/fair-use-guidelines ; https://vercel.com/docs/plans/hobby ; https://vercel.com/pricing

## Economical alternatives

The generated `dist/` directory can be served on existing paid shared hosting (including a normal public_html directory), or another static host whose plan permits this  use. No Node server is needed for the student-facing pages. Choose a host only after checking its current commercial-use terms. The delivered private review preview is for design/content review; it is not a public Vercel launch or a connected production CMS.

## Sanity

The current Free plan lists two public datasets, 20 seats, 10,000 documents, 250,000 API requests/month, 1 million API CDN requests/month, 100 GB assets and 100 GB monthly bandwidth. Studio hosting is included. API reads are concentrated at website build time here. Drafts, job records and rendered page assets still consume quotas. Use page images thoughtfully and monitor usage before importing a large archive.

Public dataset does not mean public write access. Only invited users/API tokens can mutate it. All ordinary dataset file/image asset URLs remain public, even those uploaded into drafts. Restricted future downloads require different protected storage and an authorisation layer.

Source: https://www.sanity.io/pricing

## Rebuilds and backup

Configure a Sanity published-document webhook to a secret Vercel deploy hook, or rebuild manually. Include publish, update, unpublish and delete events; a removed page persists in old static output until deployment replaces it. Regularly export the Sanity dataset with assets and retain the source repository separately. No automatic backup or continuously running extraction worker is provisioned here.

Do not deploy `.env` files, server write tokens, Mathpix keys, the old dataset export or old organisation secrets. The supplied project's settings were not reused.
