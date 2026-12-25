// Revision checks apply to every mutation, including completion across both documents.
export const JOB_TIMEOUT_MS = 12 * 60 * 1000;
export const LEASE_MS = 15 * 60 * 1000;
export class JobError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
export const failureCodes = ['conflict', 'password', 'invalid-pdf', 'content-limit', 'file-limit', 'configuration', 'provider-pending'];
export function failureReason(error) {
  if (error?.statusCode === 409) return 'conflict';
  const text = error?.message || '';
  if (/requires a password/i.test(text)) return 'password';
  if (/Invalid PDF|not a valid PDF|No PDF header/i.test(text)) return 'invalid-pdf';
  if (/permitted byte limit|exceeds 25 MB/i.test(text)) return 'file-limit';
  if (/readable PDF pages|PDF page dimensions|Render dimension|too complex|review limit|manual text review|supported PNG|Too many diagrams|manual preservation/i.test(text)) return 'content-limit';
  if (/OCR is still processing/i.test(text)) return 'provider-pending';
  if (/Paid OCR is disabled|credentials are missing|PDF packages|Node.js/i.test(text)) return 'configuration';
  return 'failed';
}
export const uncertainPaid = job => job.provider === 'mathpix' &&
  job.submissionState === 'submitting' && !job.providerId;
export function retryAllowed(job, now = Date.now()) {
  const expired = job?.status === 'processing' && Number.isFinite(Date.parse(job.leaseUntil)) && Date.parse(job.leaseUntil) <= now;
  // Older workers could leave a processing job without a lease. Require reconciliation.
  return Boolean(job && !uncertainPaid(job) &&
    (['failed', 'blocked'].includes(job.status) || expired));
}
export async function retryExtraction(client, doc) {
  if (!retryAllowed(doc)) throw new JobError('retry-blocked', 'A running or uncertain paid job needs reconciliation before retry.');
  return client.patch(doc._id).ifRevisionId(doc._rev).set({
    status: 'queued', message: 'Queued for a manual retry. Existing provider ID is retained.',
  }).unset(['leaseToken', 'leaseUntil', 'finishedAt']).commit();
}
export async function claimJob(client, queued, token, now = Date.now()) {
  if (queued?.status !== 'queued' || !queued._rev || !token)
    throw new JobError('claim', 'Job is not ready to claim.');
  if (uncertainPaid(queued)) {
    await client.patch(queued._id).ifRevisionId(queued._rev).set({
      status: 'blocked', message: 'Reconcile the paid submission with Mathpix before retrying.',
    }).commit();
    return null;
  }
  return client.patch(queued._id).ifRevisionId(queued._rev).set({
    status: 'processing', leaseToken: token,
    startedAt: new Date(now).toISOString(), leaseUntil: new Date(now + LEASE_MS).toISOString(),
    attempts: (Number.isSafeInteger(queued.attempts) && queued.attempts >= 0 ? queued.attempts : 0) + 1,
    message: 'Reading the original in a supervised worker.',
  }).unset(['finishedAt']).commit();
}
export function createSession(client, initial) {
  let job = initial;
  const own = () => {
    if (job.status !== 'processing' || !job.leaseToken || !Number.isFinite(Date.parse(job.leaseUntil)) || Date.parse(job.leaseUntil) <= Date.now())
      throw new JobError('lease', 'The extraction lease expired.');
  };
  return {
    get job() { return job; },
    async patch(values) {
      own();
      // A provider cannot extend a lease beyond the supervisor's process deadline.
      const {leaseUntil, ...safe} = values;
      job = await client.patch(job._id).ifRevisionId(job._rev).set(safe).commit();
      return job;
    },
    async complete(draft, values, result) {
      own();
      const tx = client.transaction()
        .patch(draft._id, p => p.ifRevisionId(draft._rev).set(values)
          .unset(['reviewSnapshot', 'reviewedBy', 'reviewedAt']))
        .patch(job._id, p => p.ifRevisionId(job._rev).set({
          ...result, status: 'needs-review', finishedAt: new Date().toISOString(),
        }).unset(['leaseToken', 'leaseUntil']));
      await tx.commit();
    },
  };
}
export async function stopOwnedJob(client, id, token, reason) {
  const current = await client.getDocument(id);
  if (!current || current.status !== 'processing' || current.leaseToken !== token) return false;
  const uncertain = uncertainPaid(current);
  const messages = {
    timeout: 'Processing exceeded 12 minutes. Split the document or review manually.',
    interrupted: 'Worker stopped before completion. Inspect the draft before a manual retry.',
    expired: 'Extraction lease expired. Inspect the draft before a manual retry.',
    conflict: 'The draft or job changed during extraction. Existing edits were preserved.',
    password: 'This PDF needs a password. Import an authorized unencrypted copy.',
    'invalid-pdf': 'The original could not be read as a PDF. Replace the corrupted or unsupported file.',
    'content-limit': 'Page, text or diagram limits exceeded. Split the document or import manually corrected content.',
    'file-limit': 'Download exceeded the permitted size. Split the original or preserve diagrams manually.',
    configuration: 'Check worker prerequisites, OCR credentials and cost approval before retrying.',
    'provider-pending': 'Mathpix is still processing. Resume later with the retained provider ID.',
    failed: 'Extraction could not finish. Check the original, provider configuration and processing limits.',
  };
  await client.patch(id).ifRevisionId(current._rev).set({
    status: uncertain || ['configuration', 'provider-pending'].includes(reason) ? 'blocked' : 'failed',
    message: uncertain ? 'Paid submission outcome is uncertain. Reconcile with Mathpix before retrying.' : (messages[reason] || messages.failed),
    finishedAt: new Date().toISOString(),
  }).unset(['leaseToken', 'leaseUntil']).commit();
  return true;
}
