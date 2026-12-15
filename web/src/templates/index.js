import React from "react";
import { Link, navigate } from "gatsby";
import {
  Layout,
  Icon,
  Contours,
  Waves,
  TopicCard,
  ResourceCard,
  HeadTags,
} from "../components/UI";
function HeroPaper() {
  return (
    <div className="hero-illustration">
      <div className="hero-orbit orbit-one" />
      <div className="hero-orbit orbit-two" />
      <div className="floating-chip chip-one">
        <span className="chip-icon">
          <Icon name="spark" />
        </span>
        <div>
          One topic at a time<span>Small steps. Real understanding.</span>
        </div>
      </div>
      <div className="back-paper">
        <span>MATHEMATICS</span>
        <b>
          Room
          <br />
          to grow.
        </b>
        <div className="tiny-graph">∫</div>
      </div>
      <div className="front-paper">
        <div className="paper-top">
          <span className="paper-symbol">ƒ</span>
          <span>
            PAPER BAOBAB
            <br />
            <small>THE PRACTICE COLLECTION</small>
          </span>
          <Icon name="book" />
        </div>
        <div className="paper-rule" />
        <span className="small-label">LET’S WORK IT OUT</span>
        <h3>
          A little less mystery.
          <br />A little more maths.
        </h3>
        <div className="paper-equation">x² + 5x + 6 = 0</div>
        <div className="paper-working">
          <span>Find two numbers that…</span>
          <div>
            <span>
              add to <b>5</b>
            </span>
            <span>
              multiply to <b>6</b>
            </span>
          </div>
        </div>
        <div className="paper-answer">
          (x + 2)(x + 3) = 0{" "}
          <span>
            <Icon name="check" size={17} />
          </span>
        </div>
        <div className="paper-bottom">
          <span>UNDERSTAND THE METHOD</span>
          <span>01 / ALGEBRA</span>
        </div>
      </div>
      <div className="floating-chip chip-two">
        <span className="chip-icon coral">
          <Icon name="download" />
        </span>
        <div>
          Take your learning offline<span>Every download is free.</span>
        </div>
      </div>
      <span className="math-float float-a">π</span>
      <span className="math-float float-b">a² + b²</span>
      <span className="math-float float-c">√</span>
    </div>
  );
}
export default function Home({ pageContext: { resources, topics, demo } }) {
  return (
    <Layout demo={demo} hero>
      <section className="hero">
        <div className="hero-glow" />
        <Contours />
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="hero-kicker">
              <span /> ROOTED IN PRACTICE. MADE FOR YOU.
            </span>
            <h1>
              A little practice.
              <br />A world of
              <br />
              <em>possibility.</em>
            </h1>
            <p>
              Big ambitions start with small steps. Find your next maths paper,
              work through a tricky topic, and grow your confidence.
            </p>
            <Link className="button button-white" to="/resources/">
              <span className="button-icon">
                <Icon name="book" />
              </span>
              Find your starting point
            </Link>
            <div className="hero-free">
              <Icon name="check" size={17} /> Free to read. Free to download.
              Always room for you.
            </div>
          </div>
          <HeroPaper />
        </div>
        <Waves />
      </section>
      <section
        className="finder-wrap container"
        aria-labelledby="finder-heading"
      >
        <div className="finder-heading">
          <span className="finder-icon">
            <Icon name="search" size={24} />
          </span>
          <div>
            <h2 id="finder-heading">What are you working towards?</h2>
            <p>Your board. Your level. Your next step.</p>
          </div>
          <span className="free-pill">100% FREE ACCESS</span>
        </div>
        <form
          className="quick-finder"
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            navigate(
              "/resources/?" +
                new URLSearchParams(
                  [...d.entries()].filter(([, v]) => v),
                ).toString(),
            );
          }}
        >
          <label>
            Exam board
            <select name="board">
              <option value="">Choose your board</option>
              <option>ZIMSEC</option>
              <option>Cambridge</option>
              <option value="DBE">South Africa · DBE</option>
            </select>
          </label>
          <label>
            Qualification
            <select name="qualification">
              <option value="">Choose your level</option>
              {["O Level", "A Level", "IGCSE", "NSC Grade 12"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Subject
            <select name="subject">
              <option>Mathematics</option>
            </select>
          </label>
          <button className="button" type="submit">
            <Icon name="search" />
            Explore resources
          </button>
        </form>
      </section>
      <section className="container section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">SAME AMBITION. DIFFERENT PATHS.</span>
            <h2>Find your curriculum.</h2>
          </div>
          <p>
            Starting with mathematics.
            <br />
            Growing thoughtfully, one resource at a time.
          </p>
        </div>
        <div className="board-grid">
          {[
            {
              board: "ZIMSEC",
              country: "ZIMBABWE",
              levels: "O Level & A Level",
              symbol: "Z",
              style: "z-board",
            },
            {
              board: "Cambridge",
              country: "INTERNATIONAL",
              levels: "IGCSE & A Level",
              symbol: "C",
              style: "c-board",
            },
            {
              board: "DBE",
              name: "South African matric",
              country: "SOUTH AFRICA",
              levels: "NSC · Grade 12",
              symbol: "12",
              style: "d-board",
            },
          ].map((b) => (
            <Link
              key={b.board}
              to={"/resources/?board=" + b.board}
              className={"board-card " + b.style}
            >
              <div className="board-monogram">{b.symbol}</div>
              <div>
                <span className="small-label">{b.country}</span>
                <h3>{b.name || b.board}</h3>
                <p>{b.levels}</p>
              </div>
              <Icon name="file" />
            </Link>
          ))}
        </div>
      </section>
      <section className="topic-section">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">TURN “I CAN’T” INTO “I GET IT”.</span>
              <h2>Big subject. Small steps.</h2>
            </div>
            <Link className="text-link" to="/topics/">
              Explore all topics
            </Link>
          </div>
          <div className="topic-grid">
            {topics.map((t) => (
              <TopicCard
                key={t.slug}
                topic={t}
                count={
                  resources.filter((r) => (r.topics || []).includes(t.slug)).length
                }
              />
            ))}
          </div>
        </div>
      </section>
      <section className="container section library-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">A GOOD PLACE TO BEGIN</span>
            <h2>Open a page. Make progress.</h2>
          </div>
          <Link to="/resources/" className="text-link">
            Visit the library
          </Link>
        </div>
        {demo && (
          <p className="collection-note">
            A first look at the original collection. These drafts are ready for review.
          </p>
        )}
        <div className="resource-list">
          {resources.slice(0, 3).map((r) => (
            <ResourceCard key={r.slug} resource={r} demo={demo} />
          ))}
        </div>
        {!resources.length && (
          <div className="empty-state">
            <Icon name="book" size={32} />
            <h3>Our collection is taking root.</h3>
            <p>
              Resources will appear here after editorial review. In the
              meantime, visit our official source directory.
            </p>
            <Link to="/sources/" className="button">
              Explore official sources
            </Link>
          </div>
        )}
      </section>
      <section className="learning-section">
        <Contours />
        <div className="container learning-grid">
          <div className="learning-art">
            <div className="learning-note">
              <span className="small-label">YOUR NEXT “AHA!” MOMENT</span>
              <div className="learning-math">
                Understand.
                <br />
                Practise.
                <br />
                <em>Grow.</em>
              </div>
              <div className="learning-line" />
              <span>There’s a method to the maths.</span>
            </div>
            <div className="learning-badge">
              <Icon name="spark" size={27} />
              <span>
                It starts
                <br />
                with a question.
              </span>
            </div>
          </div>
          <div>
            <span className="eyebrow">MORE THAN THE FINAL ANSWER</span>
            <h2>
              Make the working
              <br />
              work for you.
            </h2>
            <p>
              A correct answer feels good. Understanding how you got there feels
              even better.
            </p>
            <ul className="benefit-list">
              <li>
                <span>
                  <Icon name="file" />
                </span>
                <div>
                  <h3>Practise with purpose</h3>
                  <p>
                    Whole papers for the big picture. Topic questions for the
                    tricky bits.
                  </p>
                </div>
              </li>
              <li>
                <span>
                  <Icon name="book" />
                </span>
                <div>
                  <h3>Follow every step</h3>
                  <p>
                    Worked solutions and revision notes that make space for
                    understanding.
                  </p>
                </div>
              </li>
              <li>
                <span>
                  <Icon name="download" />
                </span>
                <div>
                  <h3>Keep learning, anywhere</h3>
                  <p>
                    Read on your phone or download for later. No account. No
                    paywall.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>
      <section className="container closing">
        <span className="eyebrow">ONE QUESTION IS A GREAT START.</span>
        <h2>
          Your next chapter
          <br />
          starts with a page.
        </h2>
        <p>Bring your curiosity. We’ll bring the practice.</p>
        <Link to="/resources/" className="button">
          <Icon name="book" />
          Let’s find your next resource
        </Link>
      </section>
    </Layout>
  );
}
export const Head = ({ pageContext }) => <HeadTags demo={pageContext.demo} />;
