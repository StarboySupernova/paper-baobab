import React from "react";
import { Layout, PageIntro, Icon, HeadTags } from "../components/UI";
export default function Admin({ pageContext: p }) {
  return (
    <Layout demo={p.demo}>
      <div className="container page-body">
        <PageIntro
          eyebrow="THE COLLECTION EDITOR"
          title="Behind every good resource."
        >
          An authenticated workspace for uploading, correcting and reviewing the
          collection.
        </PageIntro>
        <div className="admin-card">
          <Icon name="book" size={35} />
          <h2>Sanity Studio</h2>
          <p>
            The collection is maintained in Sanity Studio. Only an invited
            editor can change or publish content. Students can browse and
            download without signing in.
          </p>
          {p.studioUrl ? (
            <a
              className="button"
              href={p.studioUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open the editing workspace
            </a>
          ) : (
            <div className="notice-box">
              The editing workspace needs a new Sanity project and your client’s
              invited account. Setup instructions are included with the runnable
              project. Once configured, run <code>npm run studio</code> and sign
              in.
            </div>
          )}
          <p>
            Bulk upload → extract → correct alongside the original → review →
            publish. Extraction never publishes automatically.
          </p>
        </div>
      </div>
    </Layout>
  );
}
export const Head = () => <HeadTags title="Collection editor" demo />;
