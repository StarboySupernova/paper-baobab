import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,rm,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {readBounded} from "../shared/bounded-response.mjs";
import {checkBatch, checkJob, checkDiagram, checkText, limits} from "../shared/security-policy.mjs";
import {publicEnv,verify} from "../tools/verify-assets.mjs";
test("exact byte limit",async()=>assert.equal((await readBounded(new Response("abcd"),4)).toString(),"abcd"));
for(const n of [null,"2","90"]) test("cancel oversized stream, length "+n,async()=>{
  let cancelled=false;
  const body=new ReadableStream({pull(c){c.enqueue(new Uint8Array(3))},cancel(){cancelled=true}});
  await assert.rejects(readBounded(new Response(body,{headers:n?{"content-length":n}:{}}),5),/limit/);
  assert.ok(cancelled);
});
test("batch boundaries",()=>{
  const f={size:limits.pdf};
  checkBatch(Array(4).fill(f));
  for(const list of [[{size:0}],[{size:f.size+1}],Array(5).fill(f),Array(21).fill({size:1})]) assert.throws(()=>checkBatch(list));
});
const original={asset:{_ref:"file-1"}};
const job={_type:"importJob",_id:"drafts.job-a",original,provider:"local",resource:{_ref:"a"}};
const draft={_type:"resource",_id:"drafts.a",original,_rev:"r"};
test("matching draft and original",()=>checkJob(job,draft));
test("reject unrelated drafts and missing originals",()=>{
  for(const change of [{_id:"drafts.b"},{_id:"a"},{original:null},{original:{asset:{_ref:"other"}}}]) assert.throws(()=>checkJob(job,{...draft,...change}));
});
test("OCR policy",()=>{
  checkText("Solve x² = 4\f\nPage two");
  for(const value of ["",null,"x".repeat(500001),"<script>","a\u0000b"]) assert.throws(()=>checkText(value));
});
test("diagram origins",()=>{
  checkDiagram("https://cdn.mathpix.com/example");
  for(const url of ["http://cdn.mathpix.com","https://example.org","https://images.mathpix.com:99"])assert.throws(()=>checkDiagram(url));
});
test("build environment and artifact scan",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"pb-"));
  try{
    const env={SANITY_API_TOKEN:"synthetic-private-value",SITE_URL:"https://example.org"};
    assert.deepEqual(publicEnv(env),{SITE_URL:env.SITE_URL});
    await writeFile(join(dir,"app.js"),"public");
    await verify(dir,env);
    await writeFile(join(dir,"app.js"),env.SANITY_API_TOKEN);
    await assert.rejects(verify(dir,env),/private material/);
  } finally {await rm(dir,{recursive:true,force:true})}
});
test("preview caching and indexing disabled",async()=>{
  const config=JSON.parse(await readFile(new URL("../vercel.json",import.meta.url)));
  const headers=config.headers.find(h=>h.source.startsWith("/preview")).headers;
  assert.ok(headers.some(h=>h.value.includes("no-store")));
  assert.ok(headers.some(h=>h.value.includes("noindex")));
});
