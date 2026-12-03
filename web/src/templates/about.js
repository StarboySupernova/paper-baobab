import React from "react";
import { Link } from "gatsby";
import { Layout, PageIntro, HeadTags } from "../components/UI";
export default function About({ pageContext: p }) {
  return (
    <Layout demo={p.demo}>
      <div className="container page-body">
        <PageIntro
          eyebrow="ROOTED IN PRACTICE"
          title="Good things take practice."
        >
          A baobab grows slowly, puts down deep roots, and makes room for more.
          That’s the kind of learning we believe in.
        </PageIntro>
        <div className="prose">
          <h2>A place to make progress.</h2>
          <p>
            Paper Baobab is an independent revision platform for learners
            working towards ZIMSEC O Level and A Level, Cambridge IGCSE and A
            Level, and South African matric. We’re starting with mathematics.
          </p>
          <p>
            Our ambition is a useful, carefully maintained collection of papers,
            topic questions, worked solutions, marking guides and revision
            notes. The collection is growing. We do not yet claim complete
            syllabus coverage.
          </p>
          <h2>Clear about what you’re reading.</h2>
          <p>
            Original practice, genuine past papers and official specimen papers
            have different labels. An independent marking guide is labelled as
            such. Paper Baobab is not affiliated with or endorsed by an
            examination board.
          </p>
          <p>
            Original content can be drafted with AI assistance. A mathematics
            editor must check correctness, wording, marking, diagrams,
            difficulty, assessment balance and syllabus alignment before it is
            published. Drafts in this review edition have not passed that
            review.
          </p>
          <h2>Free means free.</h2>
          <p>
            Online reading and downloads are free. You don’t need a student
            account, a subscription or a payment card.
          </p>
          <p>
            <Link to="/resources/">Find your starting point</Link> or{" "}
            <Link to="/sources/">read about our sources</Link>.
          </p>
        </div>
      </div>
    </Layout>
  );
}
export const Head = ({ pageContext: p }) => (
  <HeadTags title="Our story" demo={p.demo} />
);
