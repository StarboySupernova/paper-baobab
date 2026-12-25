import {fork} from 'node:child_process';
import {JOB_TIMEOUT_MS, failureCodes} from './extraction-session.mjs';
export function superviseTask(url, job, {signal, timeoutMs = JOB_TIMEOUT_MS} = {}) {
  if (signal?.aborted) return Promise.resolve('interrupted');
  return new Promise(resolve => {
    const child = fork(url, [], {
      execArgv: ['--max-old-space-size=512'],
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      env: process.env,
    });
    let reason = 'failed';
    const kill = why => { reason = why; child.kill('SIGKILL'); };
    const abort = () => kill('interrupted');
    signal?.addEventListener('abort', abort, {once:true});
    if (signal?.aborted) abort();
    const timer = setTimeout(() => kill('timeout'), timeoutMs);
    child.on('message', m => { if (failureCodes.includes(m?.result)) reason = m.result; });
    child.on('error', () => {});
    child.once('close', code => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      resolve(code === 0 ? 'completed' : reason);
    });
    child.send({job}, error => { if (error) kill('failed'); });
  });
}
