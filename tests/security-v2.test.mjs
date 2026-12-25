import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,readFile,mkdir,cp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {claimJob,createSession,failureReason,stopOwnedJob,retryAllowed,retryExtraction,LEASE_MS} from '../shared/extraction-session.mjs';
import {superviseTask} from '../shared/supervise-task.mjs';
import {imageDimensions} from '../shared/image-policy.mjs';
import {publicResource} from '../shared/public-resource.mjs';
import {productionIssues} from '../shared/production-config.mjs';
import {processMathpix} from '../shared/mathpix.mjs';
import {textItemsToLines,openPdf} from '../shared/pdf-local.mjs';
import {fixture} from './fixtures/security-pdf.mjs';
import {anonymousAudit} from '../shared/anonymous-audit.mjs';
import {publicEnv,verify} from '../tools/verify-assets.mjs';
import {createRequire} from 'node:module';
import {snapshot,checks} from '../shared/review.mjs';
const copy = x => structuredClone(x);
// Apply all mutations to a private copy before committing, like a transaction.
function store() {
  let seq = 1;
  const docs = new Map([
    ['drafts.job-a',{_id:'drafts.job-a',_type:'importJob',_rev:'j1',status:'queued',provider:'local',resource:{_ref:'a'},original:{asset:{_ref:'file-1'}}}],
    ['drafts.a',{_id:'drafts.a',_type:'resource',_rev:'d1',reviewState:'draft',content:'original'}],
    ['a',{_id:'a',content:'published content'}],
  ]);
  let lostResponse = false;
  function patch(id) {
    const operation = {id, expected:null, values:{}, removes:[]};
    return {
      operation,
      ifRevisionId(rev) { operation.expected=rev; return this; },
      set(values) { Object.assign(operation.values,values); return this; },
      unset(keys) { operation.removes.push(...keys); return this; },
      async commit() { commit([operation]); return copy(docs.get(id)); },
    };
  }
  function commit(ops) {
    const next = new Map([...docs].map(([id,doc])=>[id,copy(doc)]));
    for (const op of ops) {
      const doc=next.get(op.id);
      if (!doc || doc._rev!==op.expected) throw Object.assign(Error('Revision conflict'),{statusCode:409});
      Object.assign(doc,op.values,{_rev:'rev-'+seq++});
      for(const key of op.removes) delete doc[key];
    }
    docs.clear(); for(const [id,doc] of next) docs.set(id,doc);
    if(lostResponse) {lostResponse=false; throw Error('Response lost after commit');}
  }
  return {
    docs, patch,
    loseNextResponse() {lostResponse=true;},
    async getDocument(id) {return copy(docs.get(id));},
    transaction() {
      const ops=[];
      return {patch(id,fn){ops.push(fn(patch(id)).operation);return this;},async commit(){commit(ops);}};
    },
  };
}
async function claimed() {
  const client=store();
  const job=await claimJob(client,await client.getDocument('drafts.job-a'),'worker-a');
  return {client,job,session:createSession(client,job)};
}
test('only one worker can claim the same queued revision',async()=>{
  const client=store();const queued=await client.getDocument('drafts.job-a');
  const results=await Promise.allSettled([claimJob(client,queued,'a'),claimJob(client,queued,'b')]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(client.docs.get(queued._id).attempts,1);
});
test('draft update and job completion commit together, leaving publication unchanged',async()=>{
  const {client,job,session}=await claimed();
  await session.complete(await client.getDocument('drafts.a'),{content:'new',reviewState:'review'},{rawText:'text'});
  assert.equal(client.docs.get('drafts.a').content,'new');
  assert.equal(client.docs.get(job._id).status,'needs-review');
  assert.equal(client.docs.get(job._id).leaseToken,undefined);
  assert.equal(client.docs.get('a').content,'published content');
});
test('concurrent draft edits prevent both completion mutations',async()=>{
  const {client,job,session}=await claimed();const draft=await client.getDocument('drafts.a');
  await client.patch(draft._id).ifRevisionId(draft._rev).set({content:'editor change'}).commit();
  await assert.rejects(session.complete(draft,{content:'extraction'},{rawText:'text'}));
  assert.equal(client.docs.get(draft._id).content,'editor change');
  assert.equal(client.docs.get(job._id).status,'processing');
});
test('a changed job prevents draft completion and progress writes',async()=>{
  const {client,job,session}=await claimed();
  await client.patch(job._id).ifRevisionId(job._rev).set({status:'queued',leaseToken:'replacement'}).commit();
  await assert.rejects(session.patch({message:'old worker'}));
  await assert.rejects(session.complete(await client.getDocument('drafts.a'),{content:'bad'},{}));
  assert.equal(client.docs.get('drafts.a').content,'original');
  assert.equal(await stopOwnedJob(client,job._id,job.leaseToken,'failed'),false);
});
test('failure recovery cannot overwrite a newer worker lease',async()=>{
  const {client,job}=await claimed();
  await client.patch(job._id).ifRevisionId(job._rev).set({leaseToken:'new'}).commit();
  assert.equal(await stopOwnedJob(client,job._id,job.leaseToken,'timeout'),false);
  assert.equal(client.docs.get(job._id).status,'processing');
});
test('lost completion response does not mark completed work failed',async()=>{
  const {client,job,session}=await claimed();client.loseNextResponse();
  await assert.rejects(session.complete(await client.getDocument('drafts.a'),{content:'new'},{}));
  assert.equal(await stopOwnedJob(client,job._id,job.leaseToken,'failed'),false);
  assert.equal(client.docs.get(job._id).status,'needs-review');
  assert.equal(client.docs.get('drafts.a').content,'new');
});
test('timeouts become a manual retry and preserve paid provider ID',async()=>{
  const {client,job,session}=await claimed();
  await session.patch({provider:'mathpix',providerId:'existing-id',submissionState:'submitted'});
  await stopOwnedJob(client,job._id,job.leaseToken,'timeout');
  const failed=await client.getDocument(job._id);
  await retryExtraction(client,failed);
  assert.equal(client.docs.get(job._id).providerId,'existing-id');
  assert.equal(client.docs.get(job._id).status,'queued');
});
test('running, malformed and legacy leases cannot be retried',()=>{
  for(const leaseUntil of [new Date(Date.now()+LEASE_MS).toISOString(),undefined,'invalid'])
    assert.equal(retryAllowed({status:'processing',leaseUntil}),false);
  assert.equal(retryAllowed({status:'processing',leaseUntil:new Date(1).toISOString()}),true);
});
test('expired worker cannot continue or complete',async()=>{
  const {client,job}=await claimed();const session=createSession(client,{...job,leaseUntil:new Date(1).toISOString()});
  await assert.rejects(session.patch({message:'late'}));
  await assert.rejects(session.complete(await client.getDocument('drafts.a'),{},{}));
});
test('provider progress cannot extend the hard lease',async()=>{
  const {job,session}=await claimed();
  await session.patch({leaseUntil:new Date(Date.now()+LEASE_MS*100).toISOString(),message:'progress'});
  assert.equal(session.job.leaseUntil,job.leaseUntil);
});
test('uncertain paid submission blocks retry and new claims',async()=>{
  const client=store();const job=client.docs.get('drafts.job-a');
  Object.assign(job,{provider:'mathpix',submissionState:'submitting'});
  assert.equal(retryAllowed({...job,status:'failed'}),false);
  assert.equal(await claimJob(client,copy(job),'token'),null);
  assert.equal(client.docs.get(job._id).status,'blocked');
});
test('uncertain paid work is retained for reconciliation after process death',async()=>{
  const {client,job,session}=await claimed();await session.patch({provider:'mathpix',submissionState:'submitting'});
  await stopOwnedJob(client,job._id,job.leaseToken,'interrupted');
  assert.equal(client.docs.get(job._id).status,'blocked');
  assert.equal(retryAllowed(client.docs.get(job._id)),false);
});
test('two manual retries cannot queue the same saved revision twice',async()=>{
  const {client,job}=await claimed();await stopOwnedJob(client,job._id,job.leaseToken,'failed');
  const failed=await client.getDocument(job._id);
  const results=await Promise.allSettled([retryExtraction(client,failed),retryExtraction(client,failed)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
});
test('lost paid submission response is blocked by persisted submitting state',async()=>{
  const {client,session}=await claimed();let calls=0;
  await assert.rejects(processMathpix({paidApproved:true},'https://example.org/file.pdf',{
    config:{allowPaid:true,appId:'test',appKey:'test'},patch:v=>session.patch(v),sleep:async()=>{},
    request:async()=>{calls++;throw Error('Connection lost');},
  }));
  const stored=await client.getDocument(session.job._id);
  await assert.rejects(processMathpix({...stored,paidApproved:true},'https://example.org/file.pdf',{
    config:{allowPaid:true,appId:'test',appKey:'test'},patch:async()=>{},sleep:async()=>{},request:async()=>{calls++;},
  }),/uncertain/);
  assert.equal(calls,1);
});
test('supervisor terminates stalled child and handles cancellation',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'pb-child-'));
  try {
    const file=join(dir,'task.mjs');await writeFile(file,'process.on("message",()=>setInterval(()=>{},1000));');
    assert.equal(await superviseTask(pathToFileURL(file),{},{timeoutMs:250}),'timeout');
    const controller=new AbortController();const promise=superviseTask(pathToFileURL(file),{},{timeoutMs:3000,signal:controller.signal});
    setTimeout(()=>controller.abort(),150);
    assert.equal(await promise,'interrupted');
  } finally {await rm(dir,{recursive:true,force:true});}
});
function png(width,height) {
  const buffer=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(buffer);
  buffer.writeUInt32BE(13,8);buffer.write('IHDR',12);buffer.writeUInt32BE(width,16);buffer.writeUInt32BE(height,20);return buffer;
}
test('diagram dimensions reject large decoded sizes and unsupported data',()=>{
  assert.deepEqual(imageDimensions(png(1300,1000)),{width:1300,height:1000});
  for(const bytes of [png(6001,10),png(6000,6000),png(0,100),Buffer.from('<svg/>'),Buffer.from([255,216,255])])
    assert.throws(()=>imageDimensions(bytes));
});
test('PDF text complexity has a limit before quadratic line grouping',()=>{
  assert.throws(()=>textItemsToLines(Array(10001).fill({str:'x'}),{},{}),/complex/);
});
test('public page data excludes editorial fields at every resource level',()=>{
  const result=publicResource({title:'Paper',slug:{current:'paper'},rights:'own',reviewedBy:'private@example.org',reviewSnapshot:'private',reviewNotes:'private',
    newPrivateField:'private',questions:[{prompt:'x=1',reviewNotes:'private',subparts:[{prompt:'x',secret:'private'}],diagrams:[{url:'https://example.org/image.png',secret:'private'}]}]});
  assert.equal(JSON.stringify(result).includes('private'),false);
  assert.equal(result.questions[0].subparts[0].prompt,'x');
});
test('link-only public projection excludes hosted assets and questions',()=>{
  const result=publicResource({slug:'link',rights:'link-only',questions:[{prompt:'private'}],originalUrl:'private',printablePageUrls:['private'],sourceUrl:'https://example.org'});
  assert.equal(result.originalUrl,undefined);assert.equal(result.questions,undefined);
});
test('production checks reject project mismatch, public secrets, demo and invalid origins',()=>{
  const env={SANITY_PROJECT_ID:'project',SANITY_DATASET:'production',SITE_URL:'https://example.org'};
  assert.deepEqual(productionIssues(env),[]);
  for(const change of [{SANITY_STUDIO_PROJECT_ID:'other'},{SANITY_STUDIO_DATASET:'test'},{CONTENT_MODE:'demo'},{GATSBY_API_KEY:'private'},{SITE_URL:'http://localhost:3000'},{SITE_URL:'https://example.org/?email=a'}])
    assert.ok(productionIssues({...env,...change}).length);
});

test('PDF rendering refuses excessive allocation requests and invalid page geometry',async()=>{
  const doc=await openPdf(fixture({pages:1}));
  try { for(const maxDimension of [0,2001,Infinity,NaN]) await assert.rejects(doc.renderPage(1,{maxDimension}),/dimension/); }
  finally { await doc.destroy(); }
  const oversized=await openPdf(fixture({pages:1,width:20001}));
  try { await assert.rejects(oversized.renderPage(1),/dimensions/); }
  finally { await oversized.destroy(); }
});
test('PDF page limit rejects an 81-page document',async()=>{
  await assert.rejects(openPdf(fixture({pages:81})),/1–80 readable PDF pages/);
});

 test('anonymous audit reports exposures without authenticating or returning document data',async()=>{
  const result=await anonymousAudit('project','production',async(url,opts)=>{
    assert.equal(opts.headers,undefined);
    assert.equal(new URL(url).hostname,'project.api.sanity.io');
    return Response.json({result:{drafts:0,jobs:0,editorial:3}});
  });
  assert.equal(result.exposed,true);
  const denied=await anonymousAudit('project','production',async()=>new Response(null,{status:403}));
  assert.equal(denied.privateDataset,true);
  await assert.rejects(anonymousAudit('project','production',async()=>Response.json({result:{}})));
 });
 test('dedicated read-only build credential is removed from public environments and scanned in artifacts',async()=>{
   const env={SANITY_BUILD_READ_TOKEN:'synthetic-build-reader'};
   assert.equal(publicEnv(env).SANITY_BUILD_READ_TOKEN,undefined);
   const dir=await mkdtemp(join(tmpdir(),'pb-reader-'));
   try { await writeFile(join(dir,'page.json'),env.SANITY_BUILD_READ_TOKEN);await assert.rejects(verify(dir,env)); }
   finally {await rm(dir,{recursive:true,force:true});}
 });

 test('preview headers include the exact production route with both slash forms',async()=>{
   const {headers}=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url)));
   for(const route of ['/preview','/preview/']) {
     const rule=headers.find(h=>h.source===route);
     assert.ok(rule.headers.some(h=>h.key==='X-Robots-Tag' && h.value.includes('noindex')));
     assert.ok(rule.headers.some(h=>h.key==='Cache-Control' && h.value.includes('no-store')));
   }
 });

 test('actual Gatsby page generation reads with the dedicated token and exports no editorial identity',async()=>{
   const dir=await mkdtemp(join(tmpdir(),'pb-gatsby-'));
   const previous={project:process.env.SANITY_PROJECT_ID,mode:process.env.CONTENT_MODE,token:process.env.SANITY_BUILD_READ_TOKEN};
   try {
     await mkdir(join(dir,'web'),{recursive:true});await mkdir(join(dir,'content'));await mkdir(join(dir,'node_modules/@sanity/client'),{recursive:true});
     await cp(new URL('../shared/',import.meta.url),join(dir,'shared'),{recursive:true});
     await cp(new URL('../web/gatsby-node.js',import.meta.url),join(dir,'web/gatsby-node.cjs'));
     await writeFile(join(dir,'content/topics.json'),'[]');
     await writeFile(join(dir,'node_modules/@sanity/client/index.js'),`exports.createClient = options => {globalThis.pbOptions=options;return {fetch:async q => q.includes('_type=="topic"') ? [] : globalThis.pbDocuments}};`);
     const doc={title:'Paper',slug:{current:'paper'},origin:'original',rights:'own',attribution:'Author',questions:[],
       reviewState:'approved',checks:Object.fromEntries(checks.map(k=>[k,true])),reviewedBy:'private@example.org',reviewNotes:'secret note'};
     doc.reviewSnapshot=snapshot(doc);globalThis.pbDocuments=[doc];
     process.env.SANITY_PROJECT_ID='project';process.env.CONTENT_MODE='production';process.env.SANITY_BUILD_READ_TOKEN='synthetic-read-token';
     const {createPages}=createRequire(import.meta.url)(join(dir,'web/gatsby-node.cjs'));
     const pages=[];await createPages({actions:{createPage:p=>pages.push(p)},reporter:{warn:()=>{}}});
     assert.equal(globalThis.pbOptions.token,'synthetic-read-token');
     assert.ok(pages.some(p=>p.path==='/resources/paper/'));
     const data=JSON.stringify(pages);
     for(const privateValue of ['private@example.org','secret note','reviewSnapshot','synthetic-read-token']) assert.equal(data.includes(privateValue),false);
   } finally {
     for(const [key,value] of [['SANITY_PROJECT_ID',previous.project],['CONTENT_MODE',previous.mode],['SANITY_BUILD_READ_TOKEN',previous.token]]) {
       if(value===undefined) delete process.env[key]; else process.env[key]=value;
     }
     delete globalThis.pbOptions;delete globalThis.pbDocuments;
     await rm(dir,{recursive:true,force:true});
   }
 });

 test('safe failure messages retain useful recovery instructions without copying errors',async()=>{
   assert.equal(failureReason(Error('This PDF requires a password.')), 'password');
   assert.equal(failureReason(Error('Invalid PDF structure')), 'invalid-pdf');
   assert.equal(failureReason(Error('Mathpix credentials are missing.')), 'configuration');
   const {client,job}=await claimed();
   await stopOwnedJob(client,job._id,job.leaseToken,'password');
   assert.match(client.docs.get(job._id).message,/unencrypted copy/);
   assert.equal(failureReason(Error('Secret value: synthetic-private-data')), 'failed');
 });
