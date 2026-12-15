import { questionText, getTranscriptionIssues } from "./reader.mjs";

export function normalizeMathpix(text) {
  return text
    .replace(/\\pagebreak\b/g, "\f")
    .replace(/\\newpage\b/g, "\f")
    .replace(/\\\((.*?)\\\)/gs, (_, math) => "$" + math + "$")
    .replace(/\\\[(.*?)\\\]/gs, (_, math) => "$$" + math + "$$");
}
export const topicPatterns = {
  algebra: /\b(equation|factoris|quadratic|simultaneous|expand)\w*/i,
  number: /\b(fraction|percent|ratio|proportion|decimal|interest)\w*/i,
  geometry: /\b(triangle|circle|angle|area|volume|cylinder|polygon)\w*/i,
  trigonometry: /\b(sin|cos|tan|trigonometry|bearing|ladder)\b/i,
  statistics: /\b(probability|mean|median|mode|frequency|counter|dice|die)\b/i,
  calculus: /\b(differentiat|integrat|stationary|derivative|gradient)\w*/i,
};
export function suggestTopics(text) {
  return Object.entries(topicPatterns)
    .filter(([, re]) => re.test(text))
    .map(([topic]) => topic);
}
export function suggestMetadata(filename, text) {
  const all = filename + "\n" + text.slice(0, 6000);
  return {
    board: /zimsec/i.test(all)
      ? "ZIMSEC"
      : /cambridge|igcse/i.test(all)
        ? "Cambridge"
        : /national senior certificate|grade\s*12|\bNSC\b/i.test(all)
          ? "DBE"
          : undefined,
    qualification: /a\s*level|advanced level/i.test(all)
      ? "A Level"
      : /igcse/i.test(all)
        ? "IGCSE"
        : /o\s*level|ordinary level/i.test(all)
          ? "O Level"
          : /grade\s*12|\bNSC\b/i.test(all)
            ? "NSC Grade 12"
            : undefined,
    year: Number(all.match(/\b(20[0-3]\d)\b/)?.[1]) || undefined,
    session: all.match(
      /\b(June|November|May\/June|October\/November|March)\b/i,
    )?.[1],
    component: all.match(/\bPaper\s+[1-6](?:[A-Z]|\d)?\b/i)?.[0],
    topics: suggestTopics(text),
    syllabus: "Mapping pending",
  };
}
export function structureText(text, source = "Uploaded original") {
  const lines = text.replace(/\r/g, "").split("\n");
  let questions = [],
    current = null,
    preamble = [];
  let page = 1;
  let separateSolutions = false;
  for (const raw of lines) {
    if (raw.includes("\f")) page += (raw.match(/\f/g) || []).length;
    const line = raw.replace(/\f/g, "").trimEnd();
    if (
      questions.length &&
      /^\s*(?:suggested\s+)?worked solutions\s*$/i.test(line.trim())
    )
      separateSolutions = true;
    if (separateSolutions) continue;
    if (
      /^\s*DRAFT\s*[-–]\s*AWAITING\b|^\s*PAPER BAOBAB\s*\/\s*ORIGINAL COLLECTION\s*$/i.test(
        line,
      )
    )
      continue;
    const match = line.match(/^\s*(?:Question\s+)?(\d{1,2})[.)]?\s+(.+)$/i);
    if (match && Number(match[1]) === questions.length + 1) {
      current = {
        _type: "question",
        _key: "q" + match[1],
        number: match[1],
        prompt: match[2],
        sourcePage: page,
        sourceReference: source,
        subparts: [],
      };
      questions.push(current);
    } else if (current) {
      const part = line.match(/^\s*\(([a-z](?:\([ivx]+\))?)\)\s+(.+)$/i);
      if (part)
        current.subparts.push({
          _type: "subpart",
          _key: "s" + current.subparts.length,
          label: part[1],
          prompt: part[2],
        });
      else if (current.subparts.length)
        current.subparts.at(-1).prompt += "\n" + line;
      else current.prompt += "\n" + line;
    } else preamble.push(line);
  }
  for (const q of questions) {
    const parsed = questionText(q.prompt);
    q.prompt = parsed.text;
    if (parsed.marks !== undefined) q.marks = parsed.marks;
    for (const s of q.subparts) {
      const parsedPart = questionText(s.prompt);
      s.prompt = parsedPart.text;
      if (parsedPart.marks !== undefined) s.marks = parsedPart.marks;
    }
    if (
      q.marks === undefined &&
      q.subparts.length &&
      q.subparts.every((s) => s.marks !== undefined)
    )
      q.marks = q.subparts.reduce((a, s) => a + s.marks, 0);
    q.topicSuggestions = suggestTopics(
      q.prompt + " " + q.subparts.map((s) => s.prompt).join(" "),
    );
  }
  return {
    content: questions.length ? preamble.join("\n").trim() : text,
    questions,
    warnings: [
      "Automatic boundaries, subparts, page references and mark recognition are suggestions. Check every line against the original.",
      ...(separateSolutions
        ? [
            "A separate worked-solutions section was kept in the processing job's raw text. Match it to questions manually or import structured content.",
          ]
        : []),
      ...getTranscriptionIssues({ questions }).map(
        (issue) =>
          "Question " +
          issue.question +
          ": " +
          issue.message +
          " The free text layer may omit equations stored as images.",
      ),
      ...(!questions.length
        ? [
            "No reliable sequential question boundaries found. Full text retained for manual structuring.",
          ]
        : []),
    ],
  };
}
