import React from "react";
import { Layout, PageIntro, HeadTags } from "../components/UI";
const sources = [
  [
    "ZIMSEC",
    "https://www5.zimsec.co.zw/specimen-papers/",
    "Official specimen-paper directory",
    "Directory timed out during verification on 1 December 2026. Individual downloads and redistribution rights remain unverified.",
  ],
  [
    "Cambridge",
    "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-mathematics-0580/past-papers/",
    "IGCSE Mathematics 0580",
    "Link to official resources. No Cambridge papers or question extracts are republished here.",
  ],
  [
    "South Africa · DBE",
    "https://www.education.gov.za/Examinations/NSCPastExaminationpapers/tabid/593/Default.aspx",
    "Official NSC past-paper archive",
    "Free access at the official archive. Republication rights have not been established.",
  ],
  [
    "Siyavula",
    "https://www.siyavula.com/read",
    "Open mathematics textbooks",
    "Unbranded editions: CC BY 3.0. Branded editions: CC BY-ND 3.0. No textbook extracts are bundled in this version.",
  ],
  [
    "Siyavula source",
    "https://github.com/Siyavula/siyavula-books",
    "Textbook source repository",
    "Check each exact source file and its licence before adapting. Retain author, licence link and modification notice.",
  ],
];
export default function Sources({ pageContext: p }) {
  return (
    <Layout demo={p.demo}>
      <div className="container page-body">
        <PageIntro
          eyebrow="KNOW WHERE IT COMES FROM"
          title="Sources, with care."
        >
          A free download is not automatically a licence to republish. We keep
          the distinction clear.
        </PageIntro>
        <div className="notice-box">
          The initial collection contains Paper Baobab original drafts. The
          links below lead to external sources; they are not claims of a
          licensed Paper Baobab paper collection.
        </div>
        <div className="source-table-wrap">
          <table className="source-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>What you’ll find</th>
                <th>Reuse status</th>
              </tr>
            </thead>
            <tbody>
              {sources.map(([name, url, what, rights]) => (
                <tr key={name}>
                  <td>
                    <a href={url} target="_blank" rel="noreferrer">
                      {name}
                    </a>
                  </td>
                  <td>{what}</td>
                  <td>{rights}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="prose">
          <h2>Current syllabus references.</h2>
          <p>
            Cambridge lists IGCSE Mathematics 0580 for 2025–2027 and AS & A
            Level Mathematics 9709 for 2026–2027. Core/Extended routes and
            components must be mapped before an alignment claim is approved.
          </p>
          <p>
            ZIMSEC’s official administration page distinguishes O Level
            calculator code 4028 from non-calculator code 4008. Its current
            syllabus version, A Level variants and assessment changes still need
            direct syllabus confirmation. South African CAPS Mathematics,
            Mathematical Literacy and Technical Mathematics must remain separate
            subjects; the initial drafts do not assert Grade 12 CAPS coverage.
          </p>
          <h2>Attribution stays attached.</h2>
          <p>
            Each resource records origin, source, licence, attribution and
            editorial review. Any future licensed adaptation should name its
            exact edition, link its licence and describe the changes.
          </p>
          <p>
            References checked 1 December 2026. See the project’s source and
            syllabus register for the detailed launch checklist.
          </p>
        </div>
      </div>
    </Layout>
  );
}
export const Head = ({ pageContext: p }) => (
  <HeadTags title="Sources & attribution" demo={p.demo} />
);
