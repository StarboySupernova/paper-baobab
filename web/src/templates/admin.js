import React, { useEffect, useState } from "react";
import { isLocalHostname } from "../../../shared/site-url.mjs";
import { Layout, PageIntro, Icon, HeadTags } from "../components/UI";
export default function Admin({ pageContext: p }) {
  const [studioUrl, setStudioUrl] = useState(p.studioUrl || "/studio/");
  useEffect(() => {
    setStudioUrl(
      p.studioUrl ||
        (isLocalHostname(window.location.hostname) &&
        window.location.port === "3000"
          ? "http://localhost:3333"
          : "/studio/"),
    );
  }, [p.studioUrl]);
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
          <a
            className="button"
            href={studioUrl}
            target="_blank"
            rel="noreferrer"
          >
            Open the editing workspace
          </a>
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
