import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {productionIssues} from '../shared/production-config.mjs';
const root = new URL('../', import.meta.url);
async function envFile(name) {
  try { return parseEnv(await readFile(new URL(name, root), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return {}; throw e; }
}
const env = {...await envFile('.env'), ...await envFile('studio/.env'), ...process.env};
const issues = productionIssues(env);
const cli = await readFile(new URL('studio/sanity.cli.js', root), 'utf8');
if (!/appId\s*:\s*['"][^'"]+['"]/.test(cli)) issues.push('Restore the existing hosted Studio app ID before deploying.');
if (issues.length) { for (const issue of issues) console.error(issue); process.exitCode=1; }
else console.log('Local production configuration checks passed. Remote roles, MFA, throttling, asset privacy and upload infrastructure still require verification.');
