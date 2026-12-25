import React, { useState } from "react";
import { Link } from "gatsby";
import { Icon, MathText } from "./UI";
import {
  getTranscriptionIssues,
  hasSolution,
  questionId,
  questionMarks,
  questionText,
  readerStats,
} from "../../../shared/reader.mjs";
import "../styles/reader.css";
import { originalStudentCopy } from "../../../shared/labels.mjs";
import { studentReadingResource } from "../../../shared/resource-rights.mjs";

const sourceLabel = (origin) =>
  origin === "original"
    ? "Paper Baobab Original"
    : origin === "specimen"
      ? "Official specimen"
      : origin === "past-paper"
        ? "Past examination"
        : "Origin awaiting classification";
const pageHref = (url, page) =>
  url && url.split("#")[0] + "#page=" + (page || 1);

function Marks({ value }) {
  return value === undefined ? null : (
    <span className="reader-marks" aria-label={value + " marks"}>
      [{value}]
    </span>
  );
}

function PaperDetails({ resource: r, mobile = false }) {
  return (
    <details
      className={"reader-details" + (mobile ? " reader-mobile-details" : "")}
      open={mobile ? undefined : true}
    >
      <summary>Paper details</summary>
      <dl>
        {[
          ["Board", r.board],
          ["Level", r.qualification],
          ["Subject", r.subject],
          ["Syllabus", r.syllabus],
          ["Year", r.year],
          ["Session", r.session],
          ["Component", r.component],
        ]
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      {r.topics?.length > 0 && (
        <div className="reader-topics">
          {r.topics.map((topic) => (
            <Link key={topic} to={"/topics/" + topic + "/"}>
              {topic}
            </Link>
          ))}
        </div>
      )}
    </details>
  );
}

export default function PaperReader({
  resource,
  resources = [],
  demo = false,
}) {
  const r = studentReadingResource(resource);
  const questions = r.questions || [];
  const stats = readerStats(questions);
  const issues = getTranscriptionIssues(r);
  const ownsOriginal = r.origin === "original" && r.rights === "own";
  const copy = (text) => (ownsOriginal ? originalStudentCopy(text) : text);
  const pages = r.printableUrl
    ? r.printablePageUrls || []
    : r.pageImageUrls || [];
  const pdf = r.externalOnly ? null : demo
    ? r.demoPdfAvailable === false
      ? null
      : "/downloads/" + r.slug + ".pdf"
    : r.printableUrl || r.originalUrl;
  const sourcePdf = r.originalUrl;
  const sourcePageHref = (q) => pageHref(sourcePdf || pdf, q.sourcePage);
  const [view, setView] = useState(
    issues.length && pages.length ? "original" : "questions",
  );
  const [spread, setSpread] = useState(true);
  const [openSolutions, setOpenSolutions] = useState({});
  const solutionIds = questions
    .map((q, index) => (hasSolution(q) ? questionId(index) : null))
    .filter(Boolean);
  const allSolutionsOpen =
    solutionIds.length > 0 && solutionIds.every((id) => openSolutions[id]);
  const download =
    pdf &&
    (demo
      ? pdf
      : pdf +
        (pdf.includes("?") ? "&" : "?") +
        "dl=" +
        encodeURIComponent(r.slug + ".pdf"));
  const related = resources.find((item) => item.slug === r.relatedSlug);

  function jump(id, nextView = view) {
    if (!id) return;
    setView(nextView);
    requestAnimationFrame(() => {
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ block: "start" });
        target.focus({ preventScroll: true });
      }
    });
  }
  function showOriginal(question) {
    if (pages.length)
      jump("original-page-" + (question.sourcePage || 1), "original");
  }
  function toggleAllSolutions() {
    setOpenSolutions(
      allSolutionsOpen
        ? {}
        : Object.fromEntries(solutionIds.map((id) => [id, true])),
    );
    setView("questions");
  }
  const jumpOptions =
    view === "original"
      ? pages.map((_, i) => ({
          id: "original-page-" + (i + 1),
          label: "Page " + (i + 1),
        }))
      : questions.map((q, i) => ({
          id: questionId(i),
          label: "Question " + q.number,
        }));

  const downloadControl = r.externalOnly ? (
    <a
      className="reader-button reader-button--primary"
      href={r.sourceUrl}
      target="_blank"
      rel="noreferrer"
    >
      <Icon name="file" />
      Open source
    </a>
  ) : pdf ? (
    <a
      className="reader-button reader-button--primary"
      href={download}
      download={r.slug + ".pdf"}
    >
      <Icon name="download" />
      Download PDF
    </a>
  ) : (
    <button
      className="reader-button reader-button--primary"
      onClick={() => window.print()}
    >
      <Icon name="download" />
      Save / print
    </button>
  );

  return (
    <div className="paper-reader" id="reader-top">
      <nav className="reader-breadcrumb" aria-label="Breadcrumb">
        <Link to="/resources/">The library</Link>
        <span aria-hidden="true">/</span>
        <span>
          {r.board} · {r.qualification}
        </span>
      </nav>
      <div className="reader-toolbar" aria-label="Paper controls">
        <div className="reader-tools-start">
          {jumpOptions.length > 0 && (
            <label className="reader-jump">
              Jump to
              <select
                value=""
                aria-label={
                  view === "original"
                    ? "Jump to original page"
                    : "Jump to question"
                }
                onChange={(event) => jump(event.target.value)}
              >
                <option value="">
                  {view === "original" ? "Choose a page" : "Choose a question"}
                </option>
                {jumpOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {solutionIds.length > 0 && (
            <button
              className="reader-button reader-button--quiet"
              onClick={toggleAllSolutions}
            >
              {allSolutionsOpen ? "Hide solutions" : "Show worked solutions"}
            </button>
          )}
        </div>
        <div className="reader-tools-end">
          {pdf && (
            <button
              className="reader-button reader-print"
              onClick={() => window.print()}
            >
              Print
            </button>
          )}
          {downloadControl}
        </div>
      </div>
      <div className="reader-layout">
        <aside
          className="reader-rail"
          aria-label="Paper navigation and details"
        >
          {jumpOptions.length > 0 && (
            <nav aria-label="On this page">
              <h2>
                {view === "original" ? "Document pages" : "In this paper"}
              </h2>
              <ol>
                {jumpOptions.map((item, index) => (
                  <li key={item.id}>
                    <a
                      href={"#" + item.id}
                      onClick={(event) => {
                        event.preventDefault();
                        jump(item.id);
                      }}
                    >
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      {item.label}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <PaperDetails resource={r} />
          <p className="reader-free">
            Free to read.
            <br />
            Free to download.
          </p>
        </aside>
        <article className="reader-sheet">
          <header className="reader-paper-header">
            <div className="reader-running-head">
              <span>PAPER BAOBAB / {r.subject || "MATHEMATICS"}</span>
              <span>
                {r.board} · {r.qualification}
              </span>
            </div>
            <div className="reader-chapter">
              <span>{r.kind}</span>
              <span>{sourceLabel(r.origin)}</span>
            </div>
            <h1>{r.title}</h1>
            {r.description && (
              <p className="reader-description">{copy(r.description)}</p>
            )}
            {[r.year, r.session, r.component].some(Boolean) && (
              <p className="reader-context-line">
                {[r.year, r.session, r.component].filter(Boolean).join(" · ")}
              </p>
            )}
            {related && (
              <Link
                className="reader-companion"
                to={"/resources/" + related.slug + "/"}
              >
                Open {related.kind?.toLowerCase() || "accompanying resource"} →
              </Link>
            )}
            {questions.length > 0 && (
              <p className="reader-statline">
                <span>
                  {stats.count} {stats.count === 1 ? "question" : "questions"}
                </span>
                <span>
                  {stats.completeMarks
                    ? stats.marks + " marks"
                    : "Marks not fully recorded"}
                </span>
                {stats.solutions > 0 && (
                  <span>
                    {stats.solutions} worked{" "}
                    {stats.solutions === 1 ? "solution" : "solutions"}
                  </span>
                )}
              </p>
            )}
            <PaperDetails resource={r} mobile />
          </header>
          {demo && (
            <div className="reader-notice">
              Private review edition · Original drafts awaiting admin review.
            </div>
          )}
          {demo && r.demoPdfAvailable === false && (
            <div className="reader-notice">
              This local draft differs from the prebuilt PDF. Save / print uses
              the current reading content.
            </div>
          )}
          {issues.length > 0 && (
            <div className="reader-notice reader-notice--warning" role="note">
              <strong>
                Use the original for complete mathematical notation.
              </strong>
              <p>
                Some question text is incomplete. The original document remains
                available while its transcription is corrected.
              </p>
              {pdf && (
                <a href={pdf} target="_blank" rel="noreferrer">
                  Open the original PDF ↗
                </a>
              )}
            </div>
          )}
          {pages.length > 0 && (
            <div
              className="reader-view-switch"
              role="group"
              aria-label="Document view"
            >
              <button
                aria-pressed={view === "questions"}
                onClick={() => setView("questions")}
              >
                Questions & workings
              </button>
              <button
                aria-pressed={view === "original"}
                onClick={() => setView("original")}
              >
                {r.printableUrl ? "Paper PDF" : "Uploaded pages"}
              </button>
            </div>
          )}
          {view === "original" ? (
            <section className="reader-originals" aria-label="Document pages">
              {pages.map((url, index) => (
                <figure
                  key={url}
                  id={"original-page-" + (index + 1)}
                  tabIndex={-1}
                >
                  <figcaption>
                    {r.printableUrl ? "Student PDF" : "Uploaded source"} · Page{" "}
                    {index + 1}
                    <a
                      href={pageHref(pdf, index + 1) || url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open full size ↗
                    </a>
                  </figcaption>
                  <a href={url} target="_blank" rel="noreferrer">
                    <img
                      src={url}
                      alt={
                        (r.printableUrl
                          ? "Student PDF page "
                          : "Uploaded page ") +
                        (index + 1) +
                        " of " +
                        r.title
                      }
                      loading={index === 0 ? "eager" : "lazy"}
                    />
                  </a>
                </figure>
              ))}
            </section>
          ) : (
            <>
              {r.content &&
                (issues.length && questions.length ? (
                  <details className="reader-introduction">
                    <summary>Document introduction</summary>
                    <MathText>{copy(r.content)}</MathText>
                  </details>
                ) : (
                  <div className="reader-introduction">
                    <MathText>{copy(r.content)}</MathText>
                  </div>
                ))}
              {questions.length > 0 && (
                <>
                  <div
                    className="reader-layout-switch"
                    role="group"
                    aria-label="Reading layout"
                  >
                    <span>Layout</span>
                    <button
                      aria-pressed={spread}
                      onClick={() => setSpread(true)}
                    >
                      Book spread
                    </button>
                    <button
                      aria-pressed={!spread}
                      onClick={() => setSpread(false)}
                    >
                      Single column
                    </button>
                  </div>
                  <div
                    className={
                      "reader-questions" +
                      (spread ? " reader-questions--spread" : "")
                    }
                  >
                    {questions.map((q, index) => {
                      const id = questionId(index);
                      const missing = issues.some(
                        (issue) => issue.index === index,
                      );
                      const parent = r.questionSourcePapers?.find(
                        (source) =>
                          source.number === q.number &&
                          source.slug &&
                          source.slug !== r.slug &&
                          resources.some((item) => item.slug === source.slug),
                      );
                      const diagrams = [
                        ...(q.diagrams || [])
                          .filter((image) => image.url)
                          .map((image) => ({
                            url: image.url,
                            alt:
                              image.alt || "Diagram for question " + q.number,
                            caption: image.caption,
                          })),
                        ...(
                          r.questionDiagrams?.find(
                            (entry) => entry.number === q.number,
                          )?.images || []
                        ).map((url) => ({
                          url,
                          alt: "Diagram for question " + q.number,
                        })),
                      ];
                      return (
                        <section
                          className="reader-question"
                          id={id}
                          key={id}
                          tabIndex={-1}
                        >
                          <div className="reader-question-heading">
                            <h2>
                              <span className="reader-sr-only">Question </span>
                              {q.number}
                            </h2>
                            <span className="reader-question-ref">
                              {r.origin === "original"
                                ? "Original practice"
                                : q.sourceReference ||
                                  r.component ||
                                  "Source question"}
                            </span>
                            <Marks value={questionMarks(q)} />
                          </div>
                          {missing ? (
                            <div className="reader-question-gap">
                              <p>
                                Read this question in the original document
                                while its mathematical notation is corrected.
                              </p>
                              {pages.length ? (
                                <button
                                  className="reader-button"
                                  onClick={() => showOriginal(q)}
                                >
                                  Read original question →
                                </button>
                              ) : (
                                pdf && (
                                  <a
                                    href={sourcePageHref(q)}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Open original question ↗
                                  </a>
                                )
                              )}
                            </div>
                          ) : (
                            <>
                              <MathText>{questionText(q.prompt).text}</MathText>
                              {q.subparts?.map((part, partIndex) => (
                                <div
                                  className="reader-part"
                                  key={part._key || partIndex}
                                >
                                  <span className="reader-part-label">
                                    ({part.label})
                                  </span>
                                  <MathText>
                                    {questionText(part.prompt).text}
                                  </MathText>
                                  <Marks value={questionMarks(part)} />
                                </div>
                              ))}
                            </>
                          )}
                          {diagrams.map((image, imageIndex) => (
                            <figure className="reader-diagram" key={imageIndex}>
                              <img
                                src={image.url}
                                alt={image.alt}
                                loading="lazy"
                              />
                              {image.caption && (
                                <figcaption>{image.caption}</figcaption>
                              )}
                            </figure>
                          ))}
                          {hasSolution(q) && !missing && (
                            <details
                              className="reader-solution"
                              open={Boolean(openSolutions[id])}
                              onToggle={(event) => {
                                const open = event.currentTarget.open;
                                setOpenSolutions((previous) =>
                                  previous[id] === open
                                    ? previous
                                    : { ...previous, [id]: open },
                                );
                              }}
                            >
                              <summary>
                                <span>Worked solution</span>
                                <span
                                  aria-hidden="true"
                                  className="reader-disclosure-symbol"
                                >
                                  +
                                </span>
                              </summary>
                              <div className="reader-workings">
                                {q.approach && (
                                  <div className="reader-method">
                                    <h3>Method</h3>
                                    <MathText>{q.approach}</MathText>
                                  </div>
                                )}
                                {q.solution && (
                                  <MathText>{q.solution}</MathText>
                                )}
                                {q.subparts
                                  ?.filter((part) => part.solution)
                                  .map((part, partIndex) => (
                                    <div
                                      key={partIndex}
                                      className="reader-part-solution"
                                    >
                                      <h3>({part.label})</h3>
                                      <MathText>{part.solution}</MathText>
                                    </div>
                                  ))}
                                {q.teachingNote && (
                                  <div className="reader-teaching-note">
                                    <h3>Exam tip</h3>
                                    <MathText>{q.teachingNote}</MathText>
                                  </div>
                                )}
                              </div>
                            </details>
                          )}
                          <div className="reader-source-line">
                            <span>
                              {ownsOriginal
                                ? "Paper Baobab Original"
                                : q.sourceReference || r.title}
                              {q.sourcePage ? " · p. " + q.sourcePage : ""}
                            </span>
                            {parent ? (
                              <Link to={"/resources/" + parent.slug + "/"}>
                                Complete paper ↗
                              </Link>
                            ) : pdf && q.sourcePage && !r.printableUrl ? (
                              <a
                                href={sourcePageHref(q)}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Uploaded source page ↗
                              </a>
                            ) : null}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                </>
              )}
              {r.externalOnly && (
                <div className="reader-external">
                  <p>
                    Read or download this resource from its original publisher.
                  </p>
                  <a href={r.sourceUrl} target="_blank" rel="noreferrer">
                    Open original source ↗
                  </a>
                </div>
              )}
            </>
          )}
          <footer className="reader-paper-footer">
            <details className="reader-attribution" open={r.rights === "ccby"}>
              <summary>Source, attribution & review</summary>
              <p>
                {ownsOriginal
                  ? "Paper Baobab Original"
                  : r.attribution || "Paper Baobab"}
              </p>
              {r.sourceUrl && (
                <p>
                  <a href={r.sourceUrl} target="_blank" rel="noreferrer">
                    Original source ↗
                  </a>
                </p>
              )}
              {r.licenseUrl && (
                <p>
                  <a href={r.licenseUrl} target="_blank" rel="noreferrer">
                    Licence / permission ↗
                  </a>
                </p>
              )}
              <p>
                {demo
                  ? "Draft awaiting admin review."
                  : r.reviewedBy
                    ? "Admin approval: " + r.reviewedBy + "."
                    : ""}
              </p>
            </details>
            <a className="reader-back-top" href="#reader-top">
              Back to top ↑
            </a>
          </footer>
        </article>
      </div>
    </div>
  );
}
