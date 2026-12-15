export function questionText(value) {
  let text = String(value || "").trim();
  let marks;
  const leading = text.match(/^\[(\d{1,2})(?:\s*marks?)?\]\s*/i);
  const trailing = text.match(/\s*\[(\d{1,2})(?:\s*marks?)?\]\s*$/i);
  if (leading) {
    marks = Number(leading[1]);
    text = text.slice(leading[0].length);
  }
  if (trailing) {
    marks ??= Number(trailing[1]);
    text = text.replace(/\s*\[\d{1,2}(?:\s*marks?)?\]\s*$/i, "");
  }
  return { text: text.trim(), marks };
}

const validMarks = (value) => Number.isInteger(value) && value >= 0;
export function questionMarks(question) {
  if (validMarks(question.marks)) return question.marks;
  const parsed = questionText(question.prompt).marks;
  if (parsed !== undefined) return parsed;
  if (question.subparts?.length) {
    const parts = question.subparts.map((part) =>
      validMarks(part.marks) ? part.marks : questionText(part.prompt).marks,
    );
    if (parts.every(validMarks))
      return parts.reduce((total, value) => total + value, 0);
  }
  return undefined;
}
export const questionId = (index) => "question-" + (index + 1);
export const hasSolution = (question) =>
  Boolean(
    question.solution?.trim() ||
    question.subparts?.some((part) => part.solution?.trim()),
  );
export function readerStats(questions = []) {
  const marks = questions.map(questionMarks);
  return {
    count: questions.length,
    marks: marks.filter(validMarks).reduce((sum, value) => sum + value, 0),
    completeMarks: marks.every(validMarks),
    solutions: questions.filter(hasSolution).length,
  };
}

// These narrow checks catch obvious losses, not every possible transcription error.
export function getTranscriptionIssues(resource) {
  const issues = [];
  for (const [index, question] of (resource?.questions || []).entries()) {
    const prompts = [
      { prompt: question.prompt, diagrams: question.diagrams },
      ...(question.subparts || []),
    ];
    for (const part of prompts) {
      const text = questionText(part.prompt).text;
      let message;
      if (
        !text &&
        !part.diagrams?.length &&
        (part.label || !question.subparts?.length)
      )
        message = "Question text is missing.";
      const hasMath = /[0-9=+×÷√^$]|\\(?:frac|sqrt|begin)|[a-z]\s*[<>]/i.test(
        text,
      );
      if (
        !hasMath &&
        /(?:\b(?:solve|factorise|factorize|simplify|evaluate|differentiate|integrate|expand)|\bsimultaneous equations?(?:\s+and)?|\bvalue of)\s*[.!?:;]*$/i.test(
          text,
        )
      )
        message =
          "The instruction appears to be missing a mathematical expression.";
      if (
        /\b(?:width|length|height|radius|diameter)\s+(?:mm|cm|m|km)\b|\b(?:area|volume)\s+is\s*[.!]/i.test(
          text,
        )
      )
        message = "A measurement appears to be missing its value.";
      if (
        /\b(?:suggested worked solutions|DRAFT\s*[-–]\s*AWAITING|PAPER BAOBAB\s*\/\s*ORIGINAL COLLECTION)\b/i.test(
          text,
        )
      )
        message =
          "Page furniture or a solution section was joined to this question.";
      if (message)
        issues.push({
          index,
          question: question.number || String(index + 1),
          part: part.label,
          message,
        });
    }
  }
  return issues;
}
