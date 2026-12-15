import React from "react";
import { Layout, PageIntro, TopicCard, HeadTags } from "../components/UI";
export default function Topics({ pageContext: p }) {
  return (
    <Layout demo={p.demo}>
      <div className="container page-body">
        <PageIntro
          eyebrow="A LITTLE FOCUS GOES A LONG WAY"
          title="One topic at a time."
        >
          Find the bit you’re working on. Build understanding, then put it into
          practice. Mathematics is our first subject; the collection is still
          growing.
        </PageIntro>
        <div className="topic-grid">
          {p.topics.map((t) => (
            <TopicCard
              key={t.slug}
              topic={t}
              count={
                p.resources.filter((r) => (r.topics || []).includes(t.slug)).length
              }
            />
          ))}
        </div>
      </div>
    </Layout>
  );
}
export const Head = ({ pageContext: p }) => (
  <HeadTags title="Mathematics topics" demo={p.demo} />
);
