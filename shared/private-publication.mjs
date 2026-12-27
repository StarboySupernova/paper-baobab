import {canPublish} from './review.mjs';
import {getAdminReviewIssues} from './admin-review.mjs';
import {hasPublicApproval,privateReview,studentPublication} from './publication-content.mjs';
export async function publishPrivateReview(client, draft, expectedPublished) {
  if(draft?._type!=='resource' || !draft?._id?.startsWith('drafts.') || !draft._rev || !canPublish(draft) || getAdminReviewIssues(draft).length)
    throw Error('Approve the complete saved draft before publishing.');
  const published=studentPublication(draft);
  if(expectedPublished && (expectedPublished._type!=='resource' || expectedPublished._id!==published._id || !expectedPublished._rev))
    throw Error('Reload the current publication before retrying.');
  if(expectedPublished?._createdAt) published._createdAt=expectedPublished._createdAt;
  const audit=privateReview(draft,published);
  let tx=client.transaction().patch(draft._id,p=>p.ifRevisionId(draft._rev).set({reviewState:'approved'}));
  if(expectedPublished) tx=tx.patch(published._id,p=>p.ifRevisionId(expectedPublished._rev).set({publication:published.publication})).createOrReplace(published);
  else tx=tx.create(published);
  tx=tx.create(audit).delete(draft._id);
  try {await tx.commit();}
  catch(error) {
    // A lost acknowledgement must not cause another publication or discard later edits.
    const [saved,record]=await Promise.all([client.getDocument(published._id),client.getDocument(audit._id)]).catch(()=>[]);
    if(!saved || !record || !hasPublicApproval(saved) || saved.publication.contentHash!==published.publication.contentHash ||
        record.publicContentHash!==published.publication.contentHash || record.archivedDocument!==audit.archivedDocument) throw error;
  }
  return published;
}
