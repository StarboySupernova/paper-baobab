/** Only remove the project's own legacy boilerplate, never third-party attribution. */
export function originalStudentCopy(text) {
  return String(text || "")
    .replace(
      /AI-assisted original draft[.;]?\s*(?:awaiting (?:client|admin)?\s*review\.?)?/gi,
      "Paper Baobab Original",
    )
    .replace(/AI-assisted draft awaiting (?:client|admin)?\s*review\.?/gi, "")
    .replace(
      /Mathematical correctness, marking and syllabus alignment (?:require|await)\s*(?:client|admin)?\s*approval\.?/gi,
      "",
    )
    .replace(
      /Suggested marks are provisional and await\s*(?:client|admin)?\s*checking\.?/gi,
      "Marks for each question appear in square brackets.",
    )
    .trim();
}
