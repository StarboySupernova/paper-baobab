import React from "react";
import { Link } from "gatsby";
import { Layout, PageIntro, HeadTags } from "../components/UI";
export default function NotFound() {
  return (
    <Layout>
      <div className="container page-body">
        <PageIntro
          eyebrow="A SMALL DETOUR"
          title="This page hasn’t taken root."
        >
          Let’s get you back to something useful.
        </PageIntro>
        <Link className="button" to="/resources/">
          Explore the library
        </Link>
      </div>
    </Layout>
  );
}
export const Head = () => <HeadTags title="Page not found" />;
