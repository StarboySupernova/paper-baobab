import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,cp,writeFile,rm,readdir,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createClient} from '@sanity/client';
import {canPublish,checks,snapshot} from '../shared/review.mjs';
import {publicationContent,studentPublication,contentHash,hasPublicApproval,reviewRecordId} from '../shared/publication-content.mjs';
import {publishPrivateReview} from '../shared/private-publication.mjs';
import {cleanupPlan,applyCleanup} from '../shared/publication-migration.mjs';
import {getReviewWorkflow} from '../shared/review-workflow.mjs';
import {getPublishedResourceUrl} from '../shared/published-link.mjs';
import {anonymousAudit} from '../shared/anonymous-audit.mjs';
const clone=x=>structuredClone(x);
function approved(id='drafts.paper') {
  const doc={_id:id,_type:'resource',_rev:'revision-1',title:'Original equation practice',
    slug:{_type:'slug',current:'equation-practice'},kind:'Topic questions',origin:'original',
    board:'ZIMSEC',qualification:'O Level',subject:'Mathematics',syllabus:'Mapping pending',
    rights:'own',attribution:'Original practice',reviewState:'approved',
    reviewedBy:'private-reviewer@example.org',reviewedAt:'2026-01-01T00:00:00Z',reviewNotes:'PRIVATE NOTES',
    checks:Object.fromEntries(checks.map(k=>[k,true])),original:{_type:'file',asset:{_type:'reference',_ref:'file-original'}},
    questions:[{_key:'q1',_type:'question',number:'1',prompt:'Solve $x+1=2$.',marks:1,solution:'$x=1$.',
      topicSuggestions:['PRIVATE SUGGESTION'],subparts:[{_key:'p1',_type:'subpart',label:'a',prompt:'Explain.',internalNote:'PRIVATE SUBPART'}],
      diagrams:[{_type:'image',_key:'diagram',asset:{_type:'reference',_ref:'image-original'},alt:'Figure',internalNote:'PRIVATE IMAGE'}]}],
    futurePrivateField:'PRIVATE FUTURE FIELD'};
  doc.reviewSnapshot=snapshot(doc);return doc;
}
// Validate all operations against a separate map before atomically committing them.
function store(initial) {
  const docs=new Map(initial.map(d=>[d._id,clone(d)]));let seq=1,commits=0,lose=false;
  const builder=id=>{
    const op={kind:'patch',id,set:{}};
    return {op,ifRevisionId(rev){op.expected=rev;return this;},set(values){Object.assign(op.set,clone(values));return this;}};
  };
  return {docs,get commits(){return commits;},loseAcknowledgement(){lose=true;},
    async getDocument(id){return clone(docs.get(id));},
    transaction(){
      const ops=[];
      return {
        patch(id,fn){ops.push(fn(builder(id)).op);return this;},
        create(doc){ops.push({kind:'create',doc:clone(doc)});return this;},
        createOrReplace(doc){ops.push({kind:'replace',doc:clone(doc)});return this;},
        delete(id){ops.push({kind:'delete',id});return this;},
        async commit(){
          const next=new Map([...docs].map(([id,doc])=>[id,clone(doc)]));
          for(const op of ops){
            if(op.kind==='patch'){
              const current=next.get(op.id);
              if(!current || current._rev!==op.expected)throw Object.assign(Error('Conflict'),{statusCode:409});
              Object.assign(current,op.set,{_rev:'updated-'+seq++});
            }else if(op.kind==='create' || op.kind==='replace'){
              if(op.kind==='create' && next.has(op.doc._id))throw Object.assign(Error('Exists'),{statusCode:409});
              next.set(op.doc._id,{...op.doc,_rev:'created-'+seq++});
            }else next.delete(op.id);
          }
          docs.clear();for(const [id,doc] of next)docs.set(id,doc);commits++;
          if(lose){lose=false;throw Error('Lost response');}
        },
      };
    },
  };
}
test('publication keeps all review data in an authenticated draft record and preserves student content',async()=>{
  const source=approved();const client=store([source]);
  await publishPrivateReview(client,source,null);
  const pub=client.docs.get('paper');const audit=client.docs.get(reviewRecordId('paper',source._rev));
  assert.equal(client.docs.has(source._id),false);
  assert.ok(hasPublicApproval(pub));assert.ok(canPublish(pub));
  assert.equal(JSON.stringify(pub).includes('PRIVATE'),false);
  assert.equal(JSON.stringify(pub).includes('private-reviewer'),false);
  assert.equal(pub.questions[0].prompt,source.questions[0].prompt);
  assert.equal(pub.questions[0].diagrams[0].asset._ref,'image-original');
  assert.equal(pub.original.asset._ref,'file-original');
  assert.deepEqual(JSON.parse(audit.archivedDocument),source);
  assert.equal(audit._type,'resourceReview');assert.ok(audit._id.startsWith('drafts.'));
});
test('a fresh draft cloned from a public publication requires new review',()=>{
  const pub=studentPublication(approved());assert.ok(canPublish(pub));
  assert.equal(canPublish({...pub,_id:'drafts.paper',_rev:'new'}),false);
  assert.equal(getReviewWorkflow({...pub,_id:'drafts.paper',_rev:'new'},{administrator:true}).stage,0);
});
test('student content or asset changes invalidate the public content marker',()=>{
  const pub=studentPublication(approved());
  for(const change of [{title:'Changed'},{original:{asset:{_ref:'file-different'}}},{questions:[{prompt:'Changed'}]}])
    assert.equal(canPublish({...pub,...change}),false);
  assert.equal(canPublish({...pub,publication:{...pub.publication,contentHash:'0'.repeat(64)}}),false);
});
test('reviewer identity and notes do not enter the content digest or public projection',()=>{
  const a=approved();const b={...a,reviewedBy:'someone else',reviewNotes:'different'};
  assert.equal(contentHash(a),contentHash(b));
  assert.deepEqual(publicationContent(a),publicationContent(b));
});
test('concurrent draft edits prevent publication and history creation',async()=>{
  const source=approved();const client=store([{...source,_rev:'edited',title:'Editor change'}]);
  await assert.rejects(publishPrivateReview(client,source,null));
  assert.equal(client.commits,0);assert.equal(client.docs.get(source._id).title,'Editor change');assert.equal(client.docs.has('paper'),false);
});
test('concurrent publication edits cannot be overwritten',async()=>{
  const source=approved();const previous={...studentPublication(source),_rev:'old'};
  const client=store([source,{...previous,_rev:'new',title:'New publication'}]);
  await assert.rejects(publishPrivateReview(client,source,previous));
  assert.equal(client.commits,0);assert.equal(client.docs.get('paper').title,'New publication');assert.ok(client.docs.has(source._id));
});
test('a first-publication race does not replace a resource created by another writer',async()=>{
  const source=approved();const client=store([source,{...studentPublication(source),_rev:'other'}]);
  await assert.rejects(publishPrivateReview(client,source,null));assert.equal(client.commits,0);
});
test('duplicate publication attempts reuse the completed result without duplicate history',async()=>{
  const source=approved();const client=store([source]);
  await Promise.all([publishPrivateReview(client,source,null),publishPrivateReview(client,source,null)]);
  assert.equal(client.commits,1);assert.equal(client.docs.size,2);
});
test('lost publication acknowledgement is resolved using the committed private record',async()=>{
  const source=approved();const client=store([source]);client.loseAcknowledgement();
  await publishPrivateReview(client,source,null);assert.equal(client.commits,1);assert.ok(canPublish(client.docs.get('paper')));
});
test('a history record collision aborts the entire transaction',async()=>{
  const source=approved();const record={_id:reviewRecordId('paper',source._rev),_type:'resourceReview',archivedDocument:'different'};
  const client=store([source,record]);
  await assert.rejects(publishPrivateReview(client,source,null));assert.equal(client.commits,0);assert.ok(client.docs.has(source._id));
});
test('unapproved or changed drafts cannot be published by the helper',async()=>{
  const source=approved();const client=store([source]);
  for(const changes of [{_type:'topic'},{reviewedBy:''},{reviewState:'review'},{title:'unreviewed'}])
    await assert.rejects(publishPrivateReview(client,{...source,...changes},null),/Approve/);
  assert.equal(client.commits,0);
});
test('legacy cleanup preserves a newer resource draft and student URLs',async()=>{
  const source=approved('paper');const nextDraft={...approved(),_rev:'new-draft',title:'Working revision'};
  const client=store([source,nextDraft]);const plan=cleanupPlan(source);
  await applyCleanup(client,plan);
  assert.deepEqual(client.docs.get(nextDraft._id),nextDraft);
  assert.equal(getPublishedResourceUrl(client.docs.get('paper'),'https://example.org'),'https://example.org/resources/equation-practice/');
  assert.ok(canPublish(client.docs.get('paper')));assert.equal(cleanupPlan(client.docs.get('paper')),null);
  assert.equal(client.docs.get(plan.audit._id).reviewNotes,'PRIVATE NOTES');
});
test('cleanup removes unknown metadata even when the public marker is valid',async()=>{
  const source={...studentPublication(approved()),_rev:'published',futureSecret:'PRIVATE',questions:approved().questions};
  const plan=cleanupPlan(source);assert.ok(plan);
  assert.equal(JSON.stringify(plan.published).includes('PRIVATE'),false);
  assert.equal(JSON.parse(plan.audit.archivedDocument).futureSecret,'PRIVATE');
});
test('unapproved legacy public content is blocked rather than silently approved',()=>{
  assert.throws(()=>cleanupPlan({...approved('paper'),reviewState:'review'}),/no valid approval/);
  assert.throws(()=>cleanupPlan({...approved('paper'),title:'Changed after approval'}),/no valid approval/);
});
test('cleanup handles conflicts without changing a public record or its history',async()=>{
  const source=approved('paper');const plan=cleanupPlan(source);const client=store([{...source,_rev:'changed'}]);
  await assert.rejects(applyCleanup(client,plan));assert.equal(client.commits,0);assert.equal(client.docs.size,1);
});
test('cleanup with a lost acknowledgement is idempotent',async()=>{
  const source=approved('paper');const client=store([source]);client.loseAcknowledgement();
  await applyCleanup(client,cleanupPlan(source));assert.equal(client.commits,1);assert.equal(cleanupPlan(client.docs.get('paper')),null);
});
test('sanitized published documents show Published without exposing reviewer details in the workflow model',()=>{
  const pub=studentPublication(approved());const model=getReviewWorkflow(pub,{published:pub,administrator:true});
  assert.equal(model.stage,3);assert.equal(model.issues.length,0);assert.equal(model.remaining,0);assert.equal(model.canPublish,false);
});
test('public audit includes accidentally published review history documents',async()=>{
  await anonymousAudit('project','production',async(url)=>{
    const query=new URL(url).searchParams.get('query');assert.ok(query.includes('_type=="resourceReview"'));
    return Response.json({result:{drafts:0,jobs:0,editorial:1}});
  });
});

 test('real Sanity SDK serialization keeps private metadata out of the published mutation',async()=>{
   const source=approved();const real=createClient({projectId:'project',dataset:'production',apiVersion:'2026-12-01',useCdn:false});
   let mutations;
   const client={transaction(){const tx=real.transaction();tx.commit=async()=>{mutations=tx.serialize();};return tx;}};
   await publishPrivateReview(client,source,null);
   const publicMutation=mutations.find(m=>m.create?._id==='paper').create;
   const privateMutation=mutations.find(m=>m.create?._type==='resourceReview').create;
   assert.equal(JSON.stringify(publicMutation).includes('PRIVATE'),false);
   assert.equal(publicMutation.publication.version,1);
   assert.ok(privateMutation._id.startsWith('drafts.'));
   assert.equal(mutations[0].patch.ifRevisionID,source._rev);
   assert.deepEqual(mutations.at(-1),{delete:{id:source._id}});
 });
 test('actual Gatsby page generation keeps cleaned publications visible without a private dataset token',async()=>{
   const dir=await mkdtemp(join(tmpdir(),'pb-free-build-'));
   const previous={project:process.env.SANITY_PROJECT_ID,mode:process.env.CONTENT_MODE,token:process.env.SANITY_BUILD_READ_TOKEN};
   try {
     await mkdir(join(dir,'web'),{recursive:true});await mkdir(join(dir,'content'));await mkdir(join(dir,'node_modules/@sanity/client'),{recursive:true});
     await cp(new URL('../shared/',import.meta.url),join(dir,'shared'),{recursive:true});
     await cp(new URL('../web/gatsby-node.js',import.meta.url),join(dir,'web/gatsby-node.cjs'));
     await writeFile(join(dir,'content/topics.json'),'[]');
     await writeFile(join(dir,'node_modules/@sanity/client/index.js'),`exports.createClient = options => {globalThis.privacyBuildOptions=options;return {fetch:async q => q.includes('_type=="topic"') ? [] : globalThis.privacyDocuments}};`);
     globalThis.privacyDocuments=[studentPublication(approved())];
     process.env.SANITY_PROJECT_ID='project';process.env.CONTENT_MODE='production';delete process.env.SANITY_BUILD_READ_TOKEN;
     const {createPages}=createRequire(import.meta.url)(join(dir,'web/gatsby-node.cjs'));
     const pages=[];await createPages({actions:{createPage:p=>pages.push(p)},reporter:{warn:()=>{}}});
     assert.equal(globalThis.privacyBuildOptions.token,undefined);
     const resource=pages.find(p=>p.path==='/resources/equation-practice/');assert.ok(resource);
     assert.equal(resource.context.resource.questions[0].prompt,'Solve $x+1=2$.');
     assert.equal(JSON.stringify(pages).includes('PRIVATE'),false);
   } finally {
     for(const [key,value] of [['SANITY_PROJECT_ID',previous.project],['CONTENT_MODE',previous.mode],['SANITY_BUILD_READ_TOKEN',previous.token]]) {
       if(value===undefined)delete process.env[key];else process.env[key]=value;
     }
     delete globalThis.privacyBuildOptions;delete globalThis.privacyDocuments;
     await rm(dir,{recursive:true,force:true});
   }
 });

 async function migrationCli(mode,documents) {
   const parent=await mkdtemp(join(tmpdir(),'pb-privacy-cli-'));const root=join(parent,'project');
   try {
     await mkdir(join(root,'tools'),{recursive:true});await mkdir(join(root,'node_modules/@sanity/client'),{recursive:true});
     await cp(new URL('../shared/',import.meta.url),join(root,'shared'),{recursive:true});
     await cp(new URL('../tools/migrate-public-privacy.mjs',import.meta.url),join(root,'tools/migrate-public-privacy.mjs'));
     await writeFile(join(root,'node_modules/@sanity/client/package.json'),JSON.stringify({type:'module',exports:'./index.js'}));
     await writeFile(join(root,'node_modules/@sanity/client/index.js'),`const data=${JSON.stringify(documents)};export const createClient=()=>({fetch:async(q,args)=>data.filter(d=>d._id>args.cursor).slice(0,25),transaction:()=>{throw Error('Unexpected mutation')}});`);
     const result=spawnSync(process.execPath,['tools/migrate-public-privacy.mjs',mode],{cwd:root,encoding:'utf8',env:{...process.env,SANITY_PROJECT_ID:'project',SANITY_DATASET:'production',SANITY_API_TOKEN:'synthetic-private-token'}});
     return {...result,files:await readdir(parent)};
   } finally {await rm(parent,{recursive:true,force:true});}
 }
 test('migration CLI dry run creates no backup and makes no mutations',async()=>{
   const result=await migrationCli('--check',[approved('paper')]);
   assert.equal(result.status,0,result.stderr);assert.deepEqual(result.files,['project']);
   assert.match(result.stdout,/No documents or files changed/);assert.equal(result.stdout.includes('PRIVATE'),false);
 });
 test('migration CLI validates the complete batch before any remote cleanup',async()=>{
   const invalid={...approved('z-paper'),reviewState:'draft'};
   const result=await migrationCli('--apply',[approved('paper'),invalid]);
   assert.equal(result.status,1);assert.match(result.stderr,/No remote changes were made/);
   assert.ok(result.files.some(file=>file.endsWith('.ndjson')));
   assert.equal(result.stderr.includes('synthetic-private-token'),false);
 });

 test('production packaging cannot retain an old generated draft page',async()=>{
   const root=await mkdtemp(join(tmpdir(),'pb-clean-build-'));
   try {
     for(const dir of ['tools','web/public/resources/old-draft','web/public/page-data/old-draft','web/.cache','studio','node_modules/gatsby','node_modules/sanity/bin'])await mkdir(join(root,dir),{recursive:true});
     await cp(new URL('../shared/',import.meta.url),join(root,'shared'),{recursive:true});
     for(const name of ['build.mjs','verify-assets.mjs','package-static.mjs'])await cp(new URL('../tools/'+name,import.meta.url),join(root,'tools',name));
     await writeFile(join(root,'web/public/resources/old-draft/index.html'),'PRIVATE STALE DRAFT');
     await writeFile(join(root,'web/public/page-data/old-draft/page-data.json'),'PRIVATE STALE DATA');
     await writeFile(join(root,'web/.cache/old'),'stale');
     await writeFile(join(root,'node_modules/gatsby/cli.js'),`const fs=require('node:fs');fs.mkdirSync('public',{recursive:true});fs.writeFileSync('public/index.html','student page');`);
     await writeFile(join(root,'node_modules/sanity/bin/sanity'),`const fs=require('node:fs');fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html','studio');`);
     const result=spawnSync(process.execPath,['tools/build.mjs'],{cwd:root,encoding:'utf8',env:{...process.env,SITE_URL:'https://example.org'}});
     assert.equal(result.status,0,result.stderr);
     assert.equal(await readFile(join(root,'dist/index.html'),'utf8'),'student page');
     for(const file of ['dist/resources/old-draft/index.html','dist/page-data/old-draft/page-data.json','web/.cache/old'])await assert.rejects(readFile(join(root,file)),{code:'ENOENT'});
   } finally {await rm(root,{recursive:true,force:true});}
 });
