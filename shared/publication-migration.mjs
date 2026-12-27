import {canPublish} from './review.mjs';
import {studentPublication,privateReview,hasPublicApproval,publicationContent} from './publication-content.mjs';
const stable=value=>Array.isArray(value)?value.map(stable):value && typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
export function cleanupPlan(source) {
  if(!source?._rev || source._type!=='resource' || /^(drafts|versions)\./.test(source._id)) throw Error('Expected a saved published resource.');
  const published=studentPublication(source);
  if(source._createdAt) published._createdAt=source._createdAt;
  const withoutSystem=Object.fromEntries(Object.entries(source).filter(([key])=>!['_id','_type','_rev','_createdAt','_updatedAt'].includes(key)));
  const safe={...publicationContent(source),publication:published.publication};
  if(hasPublicApproval(source) && JSON.stringify(stable(withoutSystem))===JSON.stringify(stable(safe))) return null;
  const validMarker=source.publication?.version===1 && source.publication.contentHash===published.publication.contentHash;
  if(!canPublish(source) && !(validMarker && canPublish(published)))
    throw Error('Published resource has no valid approval. Review or unpublish it before cleanup.');
  return {source,published,audit:privateReview(source,published)};
}
export async function applyCleanup(client,plan) {
  const {source,published,audit}=plan;
  try {
    await client.transaction()
      .patch(source._id,p=>p.ifRevisionId(source._rev).set({publication:published.publication}))
      .createOrReplace(published).create(audit).commit();
  } catch(error) {
    const [saved,record]=await Promise.all([client.getDocument(published._id),client.getDocument(audit._id)]).catch(()=>[]);
    if(!saved || !record || cleanupPlan(saved)!==null || saved.publication.contentHash!==published.publication.contentHash ||
        record.archivedDocument!==audit.archivedDocument) throw error;
  }
}
