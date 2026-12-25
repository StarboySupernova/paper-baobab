import {terminalTitle} from './terminal.mjs';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createClient} from '@sanity/client';
import {claimJob, stopOwnedJob} from '../shared/extraction-session.mjs';
import {superviseTask} from '../shared/supervise-task.mjs';
terminalTitle('Worker');
if (!process.env.SANITY_PROJECT_ID || !process.env.SANITY_API_TOKEN) {
  console.error('Set SANITY_PROJECT_ID and server-only SANITY_API_TOKEN in the worker environment.');
  process.exit(1);
}
const client = createClient({
  projectId: process.env.SANITY_PROJECT_ID,
  dataset: process.env.SANITY_DATASET || 'production',
  token: process.env.SANITY_API_TOKEN,
  apiVersion: '2026-12-01', useCdn: false, perspective: 'raw',
  timeout: 30000, maxRetries: 0,
});
if (process.argv.includes('--check')) {
  try {
    await client.fetch('*[_type=="importJob"][0]{_id}');
    console.log('Worker credentials can query the job queue. Write permissions were not tested.');
  } catch {
    console.error('Queue read failed. Check project, dataset, credentials and connectivity.');
    process.exitCode = 1;
  }
} else {
  const controller = new AbortController();
  for (const name of ['SIGINT', 'SIGTERM']) process.on(name, () => controller.abort());
  console.log('Paper Baobab extraction worker v2. One supervised job at a time. Paid OCR ' +
    (process.env.ALLOW_PAID_OCR === 'true' ? 'enabled by configuration.' : 'OFF.'));
  do {
    try {
      // Expired jobs require a deliberate retry. Never automatically resubmit paid work.
      const expired = await client.fetch('*[_type=="importJob" && status=="processing" && defined(leaseUntil) && leaseUntil < $now][0...20]', {now:new Date().toISOString()});
      for (const job of expired) {
        try { await stopOwnedJob(client, job._id, job.leaseToken, 'expired'); }
        catch { console.warn('A recovery update could not be recorded. It will be checked next poll.'); }
      }
      const jobs = await client.fetch('*[_type=="importJob" && status=="queued"]|order(_createdAt asc)[0...5]');
      for (const source of jobs) {
        if (controller.signal.aborted) break;
        let job;
        try { job = await claimJob(client, source, randomUUID()); }
        catch { console.warn('Job claim did not complete. Its saved status will be checked next poll.'); continue; }
        if (!job) continue;
        const reason = await superviseTask(new URL('./worker-task.mjs', import.meta.url), job, {signal:controller.signal});
        try { await stopOwnedJob(client, job._id, job.leaseToken, reason); }
        catch { console.warn('Could not record worker exit. The job remains recoverable after its lease expires.'); }
        console.log('Job run ended. Check its saved status in Studio.');
      }
    } catch {
      console.error('Queue access failed. Check worker permissions and connectivity.');
      if (process.argv.includes('--once')) process.exitCode = 1;
    }
    if (process.argv.includes('--once') || controller.signal.aborted) break;
    await delay(5000, undefined, {signal:controller.signal}).catch(() => {});
  } while (!controller.signal.aborted);
}
