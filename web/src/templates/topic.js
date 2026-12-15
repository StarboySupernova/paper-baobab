import React from "react";
import { Link } from "gatsby";
import { Layout, PageIntro, HeadTags } from "../components/UI";
import Browser from "../components/Browser";
export default function Topic({ pageContext: p }) {
  return (
    <Layout demo={p.demo}>
      <div className="container page-body">
        <Link className="breadcrumb" to="/topics/">
          Mathematics / Topics
        </Link>
        <PageIntro eyebrow="MAKE SPACE FOR UNDERSTANDING" title={p.topic.title}>
          {p.topic.description} Explore questions, worked solutions and notes
          for this topic.
        </PageIntro>
        <Browser
          {...p}
          resources={p.resources.filter((r) => (r.topics || []).includes(p.topic.slug))}
        />
      </div>
    </Layout>
  );
}
export const Head = ({ pageContext: p }) => (
  <HeadTags title={p.topic.title} demo={p.demo} />
);
