export function productionIssues(env) {
  const issues = [];
  const id = env.SANITY_PROJECT_ID || env.SANITY_STUDIO_PROJECT_ID;
  if (!id || id === 'configureme' || !/^[a-z0-9]+$/.test(id)) issues.push('Configure a valid Sanity project ID.');
  if (env.SANITY_PROJECT_ID && env.SANITY_STUDIO_PROJECT_ID && env.SANITY_PROJECT_ID !== env.SANITY_STUDIO_PROJECT_ID)
    issues.push('Website and Studio project IDs differ.');
  const dataset = env.SANITY_DATASET || 'production';
  if (dataset !== 'production' || (env.SANITY_STUDIO_DATASET && env.SANITY_STUDIO_DATASET !== dataset))
    issues.push('Production website and Studio must target the production dataset.');
  if ((env.CONTENT_MODE || 'production') !== 'production') issues.push('Set CONTENT_MODE=production for a production release.');
  try {
    const url = new URL(env.SITE_URL || env.SANITY_STUDIO_SITE_URL);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
        url.pathname !== '/' || /^(localhost|127\.|0\.|\[::1\])/.test(url.hostname)) throw Error();
  } catch { issues.push('Set SITE_URL to the HTTPS production website origin, with no path or query.'); }
  for (const [key,value] of Object.entries(env)) {
    if (value && /^(GATSBY_|SANITY_STUDIO_)/.test(key) && /(?:TOKEN|SECRET|PASSWORD|PRIVATE_KEY|APP_KEY|API_KEY)/.test(key))
      issues.push('Remove private credentials from public environment variable ' + key + '.');
  }
  return issues;
}
