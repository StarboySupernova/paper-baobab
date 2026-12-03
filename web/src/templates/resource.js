import React from "react";
import { Link } from "gatsby";
import { Layout, Icon, MathText, HeadTags } from "../components/UI";
export default function Resource({
  pageContext: { resource: r, demo, resources },
}) {
  const pdf = demo ? "/downloads/" + r.slug + ".pdf" : r.originalUrl;
  return (
    <Layout demo={demo}>
      <div className="container page-body">
        <Link className="breadcrumb" to="/resources/">
          The library / {r.board} / {r.qualification}
        </Link>
        <div className="resource-page-grid">
          <article className="reading-paper">
            <div className="reading-top">
              <span className="eyebrow">{r.kind}</span>
              <span className="origin-label">
                {r.origin === "original"
                  ? "PAPER BAOBAB ORIGINAL"
                  : r.origin === "specimen"
                    ? "OFFICIAL SPECIMEN"
                    : "GENUINE PAST PAPER"}
              </span>
            </div>
            <h1>{r.title}</h1>
            <p className="reading-description">{r.description}</p>
            {demo && (
              <div className="draft-notice">
                <Icon name="clock" />
                <div>
                  <strong>Draft awaiting client review</strong>
                  <p>
                    Mathematics, marking and syllabus alignment have not been
                    approved. This is original practice material, not an
                    official examination paper.
                  </p>
                </div>
              </div>
            )}
            <MathText>{r.content}</MathText>
            {r.questions?.map((q, i) => (
              <section className="question" key={q._key || i}>
                <div className="question-title">
                  <h2>Question {q.number}</h2>
                  <span>{q.marks ?? "Unconfirmed"} marks</span>
                </div>
                <MathText>{q.prompt}</MathText>
                {q.subparts?.map((s, j) => (
                  <div className="subpart" key={s._key || j}>
                    <b>({s.label})</b>
                    <MathText>{s.prompt}</MathText>
                    <span>[{s.marks ?? "?"}]</span>
                  </div>
                ))}
                {q.diagrams?.map((image, i) =>
                  image.url ? (
                    <figure key={i}>
                      <img
                        src={image.url}
                        alt={image.alt || "Question diagram"}
                      />
                      <figcaption>{image.caption}</figcaption>
                    </figure>
                  ) : null,
                )}
                {r.questionDiagrams
                  ?.find((d) => d.number === q.number)
                  ?.images?.map((url, i) => (
                    <img
                      className="question-diagram"
                      key={i}
                      src={url}
                      alt={"Source diagram for question " + q.number}
                    />
                  ))}
                <p className="question-source">
                  {q.sourceReference || r.title} · Question {q.number}
                  {q.sourcePage ? " · Page " + q.sourcePage : ""}
                  {r.questionSourcePapers?.find((s) => s.number === q.number)
                    ?.slug && (
                    <Link
                      className="source-paper-link"
                      to={
                        "/resources/" +
                        r.questionSourcePapers.find(
                          (s) => s.number === q.number,
                        ).slug +
                        "/"
                      }
                    >
                      View the complete paper
                    </Link>
                  )}
                </p>
                {q.solution && (
                  <details className="solution">
                    <summary>
                      <Icon name="spark" />
                      Show worked solution
                    </summary>
                    <MathText>{q.solution}</MathText>
                  </details>
                )}
              </section>
            ))}
            {r.pageImageUrls?.length > 0 && (
              <details>
                <summary>Original page images & diagrams</summary>
                {r.pageImageUrls.map((url, i) => (
                  <figure key={url}>
                    <img
                      loading="lazy"
                      src={url}
                      alt={"Original document page " + (i + 1)}
                    />
                    <figcaption>
                      Page {i + 1}. Refer to the original while checking
                      extracted content.
                    </figcaption>
                  </figure>
                ))}
              </details>
            )}
            <section className="attribution-box">
              <h2>Source & attribution</h2>
              <p>{r.attribution || "Attribution awaits completion."}</p>
              {r.sourceUrl && (
                <a href={r.sourceUrl} target="_blank" rel="noreferrer">
                  Visit the original source
                </a>
              )}
              {r.licenseUrl && (
                <p>
                  <a href={r.licenseUrl} target="_blank" rel="noreferrer">
                    Licence / permission details
                  </a>
                </p>
              )}
              <p>
                {demo
                  ? "Client review pending."
                  : r.reviewedBy
                    ? "Editorially approved by " + r.reviewedBy + "."
                    : ""}
              </p>
            </section>
          </article>
          <aside className="reading-sidebar">
            <div className="download-panel">
              <div className="resource-icon violet">
                <Icon name="book" size={26} />
              </div>
              <h2>Make it your own study session.</h2>
              <p>Read here, or keep a copy for later.</p>
              {r.externalOnly ? (
                <a
                  className="button"
                  href={r.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Icon name="file" />
                  Open official source
                </a>
              ) : pdf ? (
                <a
                  className="button"
                  href={
                    pdf +
                    (demo ? "" : "?dl=" + encodeURIComponent(r.slug + ".pdf"))
                  }
                  download={r.slug + ".pdf"}
                >
                  <Icon name="download" />
                  Download PDF
                </a>
              ) : (
                <button className="button" onClick={() => window.print()}>
                  <Icon name="download" />
                  Save as PDF / print
                </button>
              )}
              <span className="download-caption">
                Free access · No account required
              </span>
              <dl>
                {[
                  ["Board", r.board],
                  ["Qualification", r.qualification],
                  ["Subject", r.subject],
                  ["Syllabus", r.syllabus],
                  ["Year", r.year],
                  ["Session", r.session],
                  ["Component", r.component],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
              </dl>
              <div className="sidebar-topics">
                {r.topics?.map((t) => (
                  <Link key={t} to={"/topics/" + t + "/"}>
                    {t}
                  </Link>
                ))}
              </div>
              {r.relatedSlug &&
                resources.some((x) => x.slug === r.relatedSlug) && (
                  <Link
                    className="text-link"
                    to={"/resources/" + r.relatedSlug + "/"}
                  >
                    Read the accompanying paper
                  </Link>
                )}
            </div>
            <p className="reading-footnote">
              Work at your own pace.
              <br />A little progress still counts.
            </p>
          </aside>
        </div>
      </div>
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
