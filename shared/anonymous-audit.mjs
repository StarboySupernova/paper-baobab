import {readBounded} from './bounded-response.mjs';
export async function anonymousAudit(projectId, dataset, request = fetch) {
  if (!/^[a-z0-9]+$/.test(projectId || '') || !/^[a-z0-9_-]+$/.test(dataset || '')) throw Error('Invalid project or dataset configuration.');
  const url = new URL(`https://${projectId}.api.sanity.io/v2026-12-01/data/query/${dataset}`);
  url.searchParams.set('perspective','raw');
  url.searchParams.set('query','{"drafts":count(*[_id in path("drafts.**")]),"jobs":count(*[_type=="importJob"]),"editorial":count(*[_type=="resource" && !(_id in path("drafts.**")) && (defined(reviewedBy) || defined(reviewSnapshot) || defined(reviewNotes) || defined(reviewedAt) || defined(checks) || defined(rawText)) || _type=="resourceReview"])}');
  const response = await request(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
  if ([401,403].includes(response.status)) {
    await response.body?.cancel();
    return {privateDataset:true,exposed:false};
  }
  if (!response.ok) { await response.body?.cancel(); throw Error('Anonymous API audit did not complete.'); }
  const {result} = JSON.parse((await readBounded(response,2*1024**2)).toString('utf8'));
  if (!result || !['drafts','jobs','editorial'].every(key=>Number.isSafeInteger(result[key]) && result[key]>=0)) throw Error('Unexpected anonymous audit response.');
  return {privateDataset:false,...result,exposed:Object.values(result).some(n=>n>0)};
}
