import { snapshot } from "./review.mjs";
import { questionText, questionMarks } from "./reader.mjs";
import { originalStudentCopy } from "./labels.mjs";
const maths = (doc) => ({
  content: originalStudentCopy(doc?.content).replace(/\r\n?/g, "\n"),
  questions: (doc?.questions || []).map((q) => ({
    number: q.number,
    prompt: questionText(q.prompt).text,
    marks: questionMarks(q),
    solution: q.solution || "",
    approach: q.approach || "",
    teachingNote: q.teachingNote || "",
    diagrams: q.diagrams || [],
    subparts: (q.subparts || []).map((p) => ({
      label: p.label,
      prompt: questionText(p.prompt).text,
      marks: questionMarks(p),
      solution: p.solution || "",
    })),
  })),
});
const sameContent = (a, b) => snapshot(maths(a)) === snapshot(maths(b));
export function sourceSignature(source) {
  return JSON.stringify({
    title: source.title,
    board: source.board,
    qualification: source.qualification,
    subject: source.subject,
    content: source.content,
    questions: source.questions,
  });
}
export function assertRepairCanMerge({ draft, published, source, imported }) {
  if (!draft) return "new-draft";
  if (sameContent(draft, originalContentRepair(source, draft)))
    return "original-mathematics";
  if (sameContent(draft, published)) return "metadata-only";
  if (sameContent(draft, imported)) return "unchanged-extraction";
  const current = maths(draft),
    expected = maths(originalContentRepair(source, draft));
  const fields = [];
  if (current.content !== expected.content)
    fields.push("Reading content / instructions");
  if (current.questions.length !== expected.questions.length)
    fields.push("Question count");
  for (const [index, question] of current.questions.entries()) {
    const original = expected.questions[index];
    if (!original) continue;
    for (const key of Object.keys(question))
      if (JSON.stringify(question[key]) !== JSON.stringify(original[key]))
        fields.push("Question " + (question.number || index + 1) + ": " + key);
  }
  throw Error(
    "Unpublished edits were preserved; different question text or instructions in " +
      fields.join("; ") +
      ". Compare the saved repair backup with the draft. No questions, files or review state were changed in Sanity.",
  );
}
export function originalContentRepair(source, target) {
  if (
    source?.origin !== "original" ||
    source?.rights !== "own" ||
    target?.origin !== "original"
  )
    throw Error(
      "Only an identified Paper Baobab original can use this repair.",
    );
  for (const field of ["board", "qualification", "subject"])
    if (target[field] && target[field] !== source[field])
      throw Error(
        "The draft " +
          field +
          " differs from the identified original. Correct or review that classification first.",
      );
  return {
    content: source.content,
    attribution: "Paper Baobab Original",
    questions: source.questions.map((question, index) => ({
      ...question,
      _type: "question",
      _key: question._key || "q" + index,
      sourceReference: "Paper Baobab Original",
      ...(Number.isInteger(
        target.questions?.find((q) => q.number === question.number)?.sourcePage,
      )
        ? {
            sourcePage: target.questions.find(
              (q) => q.number === question.number,
            ).sourcePage,
          }
        : {}),
      subparts: (question.subparts || []).map((part, i) => ({
        ...part,
        _type: "subpart",
        _key: "s" + i,
      })),
      sourcePaper: {
        _type: "reference",
        _ref: target._id.replace(/^drafts\./, ""),
        _weak: true,
      },
    })),
    reviewState: "review",
    checks: {},
  };
}
