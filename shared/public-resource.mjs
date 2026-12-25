import {studentReadingResource} from './resource-rights.mjs';
const pick = (obj, keys) => Object.fromEntries(keys.filter(k => obj?.[k] !== undefined).map(k=>[k,obj[k]]));
// Only content deliberately used by the student reader belongs in public page data.
export function publicResource(value) {
  const doc = studentReadingResource(value);
  const out = pick(doc, ['title','description','kind','origin','board','qualification','subject',
    'syllabus','syllabusRef','relatedSlug','year','session','component','topics','content','rights',
    'sourceUrl','licenseUrl','attribution','externalOnly','originalUrl','printableUrl',
    'pageImageUrls','printablePageUrls','demoPdfAvailable']);
  out.slug = typeof doc.slug === 'string' ? doc.slug : doc.slug?.current;
  if (doc.questions) out.questions = doc.questions.map(q => ({
    ...pick(q, ['number','prompt','marks','sourcePage','sourceReference','solution','approach','teachingNote']),
    subparts: (q.subparts || []).map(part => pick(part,['label','prompt','marks','solution'])),
    diagrams: (q.diagrams || []).map(image => pick(image,['url','alt','caption'])),
  }));
  if (doc.questionDiagrams) out.questionDiagrams = doc.questionDiagrams.map(q => pick(q,['number','images']));
  if (doc.questionSourcePapers) out.questionSourcePapers = doc.questionSourcePapers.map(q => pick(q,['number','slug','title']));
  return out;
}
