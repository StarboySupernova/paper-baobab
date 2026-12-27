import {createClient} from '@sanity/client';
import {open,realpath} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {cleanupPlan,applyCleanup} from '../shared/publication-migration.mjs';
const mode=process.argv[2] || '--check';
if(!['--check','--apply'].includes(mode) || process.argv.length>3) throw Error('Use --check or --apply.');
if(!process.env.SANITY_PROJECT_ID || !process.env.SANITY_API_TOKEN) throw Error('Set SANITY_PROJECT_ID and server-only SANITY_API_TOKEN locally.');
const client=createClient({projectId:process.env.SANITY_PROJECT_ID,dataset:process.env.SANITY_DATASET || 'production',
  token:process.env.SANITY_API_TOKEN,apiVersion:'2026-12-01',useCdn:false,perspective:'raw',timeout:30000,maxRetries:0});
const root=await realpath(fileURLToPath(new URL('../',import.meta.url)));
const backup=join(dirname(root),'PAPER-BAOBAB-private-review-backup-'+randomUUID()+'.ndjson');
console.log('Target project '+process.env.SANITY_PROJECT_ID+', dataset '+(process.env.SANITY_DATASET || 'production')+', mode '+mode+'.');
let handle,planned=0,skipped=0,blocked=0,cursor='';
try {
  if(mode==='--apply') {
    handle=await open(backup,'wx',0o600);
    await handle.write(JSON.stringify({type:'backup',project:process.env.SANITY_PROJECT_ID,dataset:process.env.SANITY_DATASET || 'production',createdAt:new Date().toISOString()})+'\n');
  }
  while(true) {
    const docs=await client.fetch('*[_type=="resource" && !(_id in path("drafts.**")) && !(_id in path("versions.**")) && _id>$cursor]|order(_id asc)[0...25]',{cursor});
    if(!docs.length)break;
    for(const doc of docs) {
      try {
        const plan=cleanupPlan(doc);
        if(!plan){skipped++;continue;}
        planned++;
        if(handle) await handle.write(JSON.stringify({type:'plan',...plan})+'\n');
      } catch {blocked++;console.error('Review required for published resource '+doc._id+'. No cleanup can be applied while blockers remain.');}
    }
    cursor=docs.at(-1)._id;
  }
  if(handle) {await handle.sync();await handle.close();handle=null;}
  console.log('Resources ready for cleanup: '+planned+'. Already clean: '+skipped+'. Blocked: '+blocked+'.');
  if(blocked) {process.exitCode=1;console.error('No remote changes were made.');}
  else if(mode==='--check')console.log('Dry run complete. No documents or files changed.');
  else {
    console.log('Private backup saved outside the project at '+backup);
    let completed=0;
    const lines=createInterface({input:createReadStream(backup),crlfDelay:Infinity});
    for await(const line of lines) {
      const item=JSON.parse(line);
      if(item.type!=='plan')continue;
      await applyCleanup(client,item);completed++;
      console.log('Cleaned '+completed+' of '+planned+'.');
    }
    console.log('Cleanup finished. Existing resource drafts and student URLs were preserved. Run npm run audit:public, then rebuild the website.');
  }
} catch {
  process.exitCode=1;
  console.error('Migration stopped. Check credentials, connectivity and concurrent edits. Earlier completed records remain clean. Rerun --check before retrying.');
  if(handle || mode==='--apply')console.error('Keep the private backup at '+backup);
} finally {await handle?.close();}
