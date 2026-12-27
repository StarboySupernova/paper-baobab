import {sha256} from './vendor/noble-hashes/sha2.js';
import {bytesToHex} from './vendor/noble-hashes/utils.js';
const pick=(doc,fields)=>Object.fromEntries(fields.filter(k=>doc?.[k]!==undefined).map(k=>[k,structuredClone(doc[k])]));
const ref=value=>value ? pick(value,['_type','_ref','_weak']) : undefined;
const image=value=>value ? {...pick(value,['_type','_key','alt','caption']),...(value.asset?{asset:ref(value.asset)}:{}),
  ...(value.crop?{crop:pick(value.crop,['_type','top','bottom','left','right'])}:{}),
  ...(value.hotspot?{hotspot:pick(value.hotspot,['_type','x','y','width','height'])}:{})} : undefined;
const file=value=>value ? {...pick(value,['_type']),...(value.asset?{asset:ref(value.asset)}:{})} : undefined;
export const editorialFields=['reviewState','checks','reviewNotes','reviewedBy','reviewedAt','reviewSnapshot','rawText'];
// Content Lake document projection. Page-data projection happens later in public-resource.mjs.
export function publicationContent(doc) {
  const result=pick(doc,['title','slug','description','kind','origin','board','qualification','subject','syllabus',
    'relatedSlug','year','session','component','topics','content','rights','sourceUrl','attribution','licenseUrl','externalOnly']);
  // Slug objects contain only the public slug, not future fields added to their schema.
  if(doc.slug && typeof doc.slug==='object') result.slug=pick(doc.slug,['_type','current']);
  if(doc.syllabusRef) result.syllabusRef=ref(doc.syllabusRef);
  for(const key of ['original','printable']) if(doc[key]!=null) result[key]=file(doc[key]);
  for(const key of ['pageImages','printablePages']) if(doc[key]!=null) result[key]=doc[key].map(image);
  if(doc.questions!=null) result.questions=doc.questions.map(q=>({
    ...pick(q,['_type','_key','number','prompt','marks','sourcePage','sourceReference','solution','approach','teachingNote']),
    ...(q.sourcePaper?{sourcePaper:ref(q.sourcePaper)}:{}),
    ...(q.subparts?{subparts:q.subparts.map(p=>pick(p,['_type','_key','label','prompt','marks','solution']))}:{}),
    ...(q.diagrams?{diagrams:q.diagrams.map(image)}:{}),
  }));
  return result;
}
const stable=value=>Array.isArray(value)?value.map(stable):value && typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
export const publicationSnapshot=doc=>JSON.stringify(stable(publicationContent(doc)));
export const contentHash=doc=>bytesToHex(sha256(publicationSnapshot(doc)));
export function hasPublicApproval(doc) {
  return Boolean(doc?._type==='resource' && doc._id && !/^(drafts|versions)\./.test(doc._id) && doc.publication?.version===1 &&
    /^[0-9a-f]{64}$/.test(doc.publication?.contentHash || '') &&
    !editorialFields.some(key=>Object.hasOwn(doc,key)) && doc.publication.contentHash===contentHash(doc));
}
export const publicationId=id=>id.replace(/^drafts\./,'');
export function reviewRecordId(id,rev) {
  if(!id || !rev || /^(drafts|versions)\./.test(id)) throw Error('A published resource ID and saved revision are required.');
  return 'drafts.pb-review-'+bytesToHex(sha256(JSON.stringify([id,rev])));
}
export function privateReview(doc,published) {
  const id=publicationId(doc._id);
  return {
    _id:reviewRecordId(id,doc._rev),_type:'resourceReview',resourceId:id,
    publicContentHash:published.publication.contentHash,
    ...pick(doc,['reviewedBy','reviewedAt','reviewNotes','checks','reviewSnapshot']),
    archivedDocument:JSON.stringify(doc),
  };
}
export function studentPublication(doc) {
  const content=publicationContent(doc);
  return {_id:publicationId(doc._id),_type:'resource',...content,
    publication:{version:1,contentHash:contentHash(content)}};
}
