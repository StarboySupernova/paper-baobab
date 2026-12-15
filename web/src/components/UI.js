import React, { useState } from "react";
import { Link } from "gatsby";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
export function Icon({ name, size = 20, ...props }) {
  const paths = {
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
    book: (
      <>
        <path d="M3 4h6a4 4 0 0 1 3 1.5A4 4 0 0 1 15 4h6v15h-6a4 4 0 0 0-3 1.5A4 4 0 0 0 9 19H3Z" />
        <path d="M12 6v14" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
      </>
    ),
    file: (
      <>
        <path d="M5 2h9l5 5v15H5Z M14 2v6h5M8 12h8M8 16h6" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    spark: (
      <>
        <path d="m12 2 2.7 7.3L22 12l-7.3 2.7L12 22l-2.7-7.3L2 12l7.3-2.7Z" />
      </>
    ),
    layers: (
      <>
        <path d="m12 2 10 6-10 6L2 8Zm-10 11 10 6 10-6M2 18l10 6 10-6" />
      </>
    ),
    filter: (
      <>
        <path d="M3 5h18M6 12h12M9 19h6" />
        <circle cx="8" cy="5" r="2" />
        <circle cx="15" cy="12" r="2" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 6v6l4 2" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name] || paths.file}
    </svg>
  );
}
export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Paper Baobab home">
      <svg
        viewBox="0 0 44 44"
        width="40"
        height="40"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M22 37V19m0 10-9-9m9 4 9-10M22 21l-2-9"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M8 22c-7-5-2-13 5-12 1-9 12-9 16-3 8-2 15 6 10 12 2 8-8 12-13 7-6 5-14 3-18-4Z"
          stroke="currentColor"
          strokeWidth="1.7"
        />
        <path
          d="m13 38 9-2 9 2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span>
        PAPER<span className="logo-light">BAOBAB</span>
      </span>
    </Link>
  );
}
export function Layout({ children, demo = false, hero = false }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={hero ? "site with-hero" : "site"}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {demo && (
        <div className="review-banner">
          PRIVATE REVIEW EDITION{" "}
          <span>Original drafts awaiting admin review.</span>
        </div>
      )}
      <header className="site-header">
        <div className="container nav">
          <Logo />
          <button
            className="menu-toggle"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label="Toggle navigation"
          >
            <Icon name={open ? "close" : "menu"} />
          </button>
          <nav className={open ? "open" : ""} aria-label="Main navigation">
            <Link to="/resources/" activeClassName="active">
              <Icon name="file" />
              The library
            </Link>
            <Link to="/topics/" activeClassName="active">
              <Icon name="layers" />
              By topic
            </Link>
            <Link
              to="/resources/?kind=Revision%20notes"
              activeClassName="active"
            >
              <Icon name="book" />
              Revision notes
            </Link>
            <Link to="/about/" activeClassName="active">
              Our story
            </Link>
            <Link
              to="/resources/"
              className="nav-search"
              aria-label="Search resources"
            >
              <Icon name="search" />
            </Link>
          </nav>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="site-footer">
        <div className="footer-wave" />
        <div className="container footer-content">
          <div>
            <Logo />
            <p>
              A little practice.
              <br />A world of possibility.
            </p>
          </div>
          <div>
            <h3>Make room to grow</h3>
            <Link to="/resources/">The resource library</Link>
            <Link to="/topics/">Explore mathematics</Link>
            <Link to="/sources/">Sources & attribution</Link>
          </div>
          <div>
            <h3>A good place to start</h3>
            <Link to="/about/">About Paper Baobab</Link>
            <Link to="/admin/">Collection editor</Link>
            <p>
              Free to read. Free to download.
              <br />
              No student account needed.
            </p>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} Paper Baobab</span>
          <span>Independent resources. No exam-board affiliation.</span>
        </div>
      </footer>
    </div>
  );
}
function MathSpan(props) {
  const spanProps = Object.fromEntries(
    Object.entries(props).filter(([key]) => key !== "node"),
  );
  if ((spanProps.className || "").split(" ").includes("katex-display"))
    Object.assign(spanProps, {
      tabIndex: 0,
      role: "region",
      "aria-label": "Mathematical expression; scroll horizontally if needed",
    });
  return <span {...spanProps} />;
}
const mathComponents = { span: MathSpan };
export function MathText({ children }) {
  return (
    <div className="math-content">
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
        components={mathComponents}
      >
        {String(children || "")}
      </ReactMarkdown>
    </div>
  );
}
export function Waves({ className = "" }) {
  return (
    <svg
      className={"waves " + className}
      viewBox="0 0 1440 160"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 70C270-70 400 180 730 65S1130 160 1440 40V160H0Z"
        fill="currentColor"
        opacity=".3"
      />
      <path
        d="M0 100C280 0 370 160 680 100S1110 0 1440 88V160H0Z"
        fill="currentColor"
      />
    </svg>
  );
}
export function Contours() {
  return (
    <svg
      className="contours"
      viewBox="0 0 600 560"
      fill="none"
      aria-hidden="true"
    >
      {Array.from({ length: 10 }, (_, i) => (
        <rect
          key={i}
          x={75 - i * 6}
          y={90 - i * 6}
          width={350 + i * 12}
          height={350 + i * 12}
          rx="76"
          transform="rotate(19 300 280)"
          stroke="currentColor"
          strokeWidth="1"
          opacity={0.17 + i * 0.035}
        />
      ))}
    </svg>
  );
}
export function TopicArt({ topic = "algebra" }) {
  return (
    <svg
      viewBox="0 0 260 150"
      className="topic-art"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={"art-" + topic} x2="1" y2="1">
          <stop stopColor="white" stopOpacity=".26" />
          <stop offset="1" stopColor="white" stopOpacity=".02" />
        </linearGradient>
      </defs>
      <circle cx="170" cy="74" r="63" fill={"url(#art-" + topic + ")"} />
      <g stroke="white" strokeOpacity=".16">
        {[30, 60, 90, 120].map((x) => (
          <path key={x} d={`M25 ${x}H240M${x + 20} 15V138`} />
        ))}
      </g>
      {topic === "geometry" || topic === "trigonometry" ? (
        <>
          <path
            d="m62 115 145-18-55-72Z"
            fill="#e9e6ff"
            fillOpacity=".15"
            stroke="#fff"
            strokeWidth="2.5"
          />
          <path d="m62 115 90-90v79" stroke="#a8f1ff" strokeWidth="2" />
          <path d="m141 104 1-10 11-1" stroke="white" />
          <circle cx="152" cy="25" r="5" fill="#ffd8c5" />
        </>
      ) : topic === "statistics" ? (
        <>
          <path d="M44 119h178" stroke="white" strokeWidth="2" />
          {[45, 85, 125, 165].map((x, i) => (
            <rect
              key={x}
              x={x}
              y={100 - i * 21}
              width="27"
              height={19 + i * 21}
              rx="4"
              fill={i % 2 ? "#d5b9ff" : "#aeeeff"}
            />
          ))}
          <path
            d="m48 71 52-30 42 12 53-33"
            stroke="#ffd1c1"
            strokeWidth="2.5"
            strokeDasharray="5 5"
          />
        </>
      ) : topic === "calculus" ? (
        <>
          <path d="M40 115h185M75 135V20" stroke="white" strokeWidth="1.5" />
          <path
            d="M40 98c40 75 50-96 103-62s30 101 79-16"
            stroke="#bcefff"
            strokeWidth="4"
          />
          <path d="m106 107 64-86" stroke="#ffd5c3" strokeWidth="2" />
          <circle cx="138" cy="64" r="6" fill="white" />
        </>
      ) : (
        <>
          <g transform="rotate(-12 110 70)">
            <rect
              x="48"
              y="25"
              width="115"
              height="105"
              rx="12"
              fill="#f1edff"
              fillOpacity=".2"
              stroke="white"
              strokeOpacity=".6"
            />
            <text x="62" y="72" fill="white" fontSize="29" fontFamily="Georgia">
              {topic === "number" ? "¾ × 120" : "x² + 5x"}
            </text>
            <path
              d="M65 88h75M65 104h52"
              stroke="#b8efff"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
          <circle cx="193" cy="85" r="26" fill="#ffccb4" />
          <path d="m181 85 8 8 14-17" stroke="#6330bf" strokeWidth="3" />
        </>
      )}
    </svg>
  );
}
export function TopicCard({ topic, count }) {
  return (
    <Link
      to={"/topics/" + topic.slug + "/"}
      className={"topic-card " + topic.color}
    >
      <TopicArt topic={topic.slug} />
      <div className="topic-card-body">
        <span className="small-label">MATHEMATICS</span>
        <h3>{topic.title}</h3>
        <p>{topic.description}</p>
        <span className="topic-count">
          {count} {count === 1 ? "resource" : "resources"}
        </span>
      </div>
    </Link>
  );
}
export function ResourceCard({ resource: r, demo }) {
  return (
    <Link className="resource-card" to={"/resources/" + r.slug + "/"}>
      <div
        className={
          "resource-icon " +
          (r.kind === "Revision notes"
            ? "coral"
            : r.kind === "Worked solutions"
              ? "blue"
              : "violet")
        }
      >
        <Icon name={r.kind === "Revision notes" ? "book" : "file"} size={25} />
      </div>
      <div className="resource-card-copy">
        <div className="resource-meta">
          <span>
            {r.board} · {r.qualification}
          </span>
          <span>{r.kind}</span>
        </div>
        <h3>{r.title}</h3>
        <p>{r.description}</p>
        <div className="resource-tags">
          <span>
            {r.origin === "original"
              ? "Paper Baobab Original"
              : r.origin === "specimen"
                ? "Official specimen"
                : "Genuine past paper"}
          </span>
          {demo && <span className="draft-tag">Draft · for review</span>}
        </div>
      </div>
      <span className="resource-open">
        <Icon name="book" />
      </span>
    </Link>
  );
}
export function PageIntro({ eyebrow, title, children }) {
  return (
    <div className="page-intro">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </div>
  );
}
export function HeadTags({
  title = "A little practice. A world of possibility.",
  description = "Free mathematics revision resources for ZIMSEC, Cambridge and South African matric. Papers, topic questions, worked solutions and notes.",
  demo,
}) {
  return (
    <>
      <html lang="en" />
      <title>{title} | Paper Baobab</title>
      <meta name="description" content={description} />
      <meta name="theme-color" content="#4921b7" />
      {demo && <meta name="robots" content="noindex,nofollow" />}
    </>
  );
}
