import { normalizeBundledOriginal, publishedId } from "./bundled-seed.mjs";
import { snapshot } from "./review.mjs";

const text = (value) =>
  String(value || "")
    .replace(/\r\n?/g, "\n")
    .trim();
function questionContent(q, part = false) {
  return {
    [part ? "label" : "number"]: String(q[part ? "label" : "number"] ?? ""),
    prompt: text(q.prompt),
    marks: q.marks ?? null,
    solution: text(q.solution),
    approach: text(q.approach),
    teachingNote: text(q.teachingNote),
    diagrams: q.diagrams || [],
    subparts: (q.subparts || []).map((p) => questionContent(p, true)),
  };
}
export function mathematicalDifferences(source, draft) {
  const expected = normalizeBundledOriginal(source),
    current = normalizeBundledOriginal(draft);
  const differences = [];
  if (text(current.content) !== text(expected.content))
    differences.push("Reading content / instructions");
  if (current.questions.length !== expected.questions.length)
    differences.push("Question count");
  for (const [i, q] of current.questions.entries()) {
    if (!expected.questions[i]) continue;
    const a = questionContent(q),
      b = questionContent(expected.questions[i]);
    for (const key of Object.keys(a)) {
      if (
        snapshot({ questions: [a[key]] }) !== snapshot({ questions: [b[key]] })
      )
        differences.push("Question " + (q.number || i + 1) + ": " + key);
    }
  }
  return differences;
}

export function planDraftUpgrade(prepared, documents) {
  return prepared.map((item) => {
    const draft = documents.find((d) => d._id === "drafts." + item.id);
    const published = documents.find((d) => d._id === item.id);
    const base = { ...item, draft, published };
    const duplicate = documents.find(
      (d) =>
        d._type === "resource" &&
        !d._id.includes(".") &&
        d._id !== item.id &&
        [d.original?.asset?._ref, d.printable?.asset?._ref].some((ref) =>
          item.fileRefs.includes(ref),
        ),
    );
    if (duplicate)
      return {
        ...base,
        status: "duplicate",
        message:
          "A matching paper is already published as " +
          duplicate._id +
          ". The older bundled draft is retained; use that published paper rather than publishing a duplicate.",
      };
    if (!draft)
      return {
        ...base,
        status: "keep",
        message: published
          ? "Published record only; no existing draft to upgrade."
          : "No existing bundled draft. Use the seed importer for missing originals.",
      };
    try {
      if (draft._type !== "resource" || !draft._rev)
        throw Error(
          "An existing resource draft with a revision ID is required.",
        );
      for (const field of [
        "origin",
        "rights",
        "board",
        "qualification",
        "subject",
        "kind",
      ])
        if (draft[field] !== item.source[field])
          throw Error(
            "Classification differs in " + field + "; review that field first.",
          );
      const differences = mathematicalDifferences(item.source, draft);
      if (differences.length)
        throw Error(
          "Saved mathematical edits were preserved: " +
            differences.join("; ") +
            ". A matching revised PDF is needed before this draft can use the bundled edition.",
        );
      const normalized = normalizeBundledOriginal(draft);
      const cleanFields = {
        content: normalized.content,
        questions: normalized.questions,
        attribution: normalized.attribution,
        ...(normalized.description !== undefined
          ? { description: normalized.description }
          : {}),
      };
      const unchanged =
        snapshot(cleanFields) ===
        snapshot({
          content: draft.content,
          questions: draft.questions,
          attribution: draft.attribution,
          ...(draft.description !== undefined
            ? { description: draft.description }
            : {}),
        });
      const pagesReady =
        draft.printablePages?.length > 0 &&
        draft.printablePages.every((p) =>
          /^image-[a-f0-9]+-\d+x\d+-[a-z]+$/.test(p.asset?._ref || ""),
        );
      if (
        unchanged &&
        draft.printable?.asset?._ref === item.printableRef &&
        pagesReady
      )
        return {
          ...base,
          status: "keep",
          message:
            "Clean edition already attached; review and publication state retained.",
        };
      return {
        ...base,
        status: "upgrade",
        cleanFields,
        needsAssets:
          draft.printable?.asset?._ref !== item.printableRef || !pagesReady,
        message:
          "Attach clean PDF/pages and clean known old labels; preserve metadata and uploaded source, then request fresh admin review.",
      };
    } catch (error) {
      return { ...base, status: "blocked", message: error.message };
    }
  });
}

export function draftUpgradeValues(plan, printableAsset, pages) {
  if (
    plan.status !== "upgrade" ||
    !plan.draft?._id.startsWith("drafts.") ||
    publishedId(plan.draft._id) !== plan.id
  )
    throw Error("Only the planned existing draft can be upgraded.");
  return {
    ...plan.cleanFields,
    printable: {
      _type: "file",
      asset: { _type: "reference", _ref: printableAsset._id },
    },
    printablePages: pages,
    reviewState: "review",
    checks: {},
  };
}
