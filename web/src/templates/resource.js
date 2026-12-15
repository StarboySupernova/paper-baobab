import React from "react";
import { Layout, HeadTags } from "../components/UI";
import PaperReader from "../components/PaperReader";

export default function Resource({ pageContext: p }) {
  return (
    <Layout demo={p.demo}>
      <PaperReader
        resource={p.resource}
        resources={p.resources}
        demo={p.demo}
      />
    </Layout>
  );
}
export const Head = ({ pageContext: p }) => (
  <HeadTags
    title={p.resource.title}
    description={p.resource.description}
    demo={p.demo}
  />
);
