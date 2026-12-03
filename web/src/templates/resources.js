import React from "react";
import { Layout, PageIntro, HeadTags } from "../components/UI";
import Browser from "../components/Browser";
export default function Resources({ pageContext: p, location }) {
  return (
    <Layout demo={p.demo}>
      <div className="container page-body">
        <PageIntro
          eyebrow="THE PAPER BAOBAB LIBRARY"
          title="Find your next step."
        >
          Papers, topic questions, worked solutions and notes. All in one
          growing collection.
        </PageIntro>
        <Browser key={location?.search || ""} {...p} />
      </div>
    </Layout>
  );
}
export const Head = ({ pageContext: p }) => (
  <HeadTags title="The resource library" demo={p.demo} />
);
