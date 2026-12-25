const allowed = [
  "title", "description", "kind", "origin", "board", "qualification",
  "subject", "syllabus", "year", "session", "component", "topics",
  "content", "rights", "sourceUrl", "licenseUrl", "attribution", "externalOnly",
];
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const stable = (value) => Array.isArray(value)
  ? value.map(stable)
  : record(value)
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]))
    : value;
async function fingerprint(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(stable(value)));
  const hash = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function questionsFor(row, label) {
  if (row.questions !== undefined && !Array.isArray(row.questions))
    throw Error(label + ": questions must be an array.");
  return (row.questions || []).map((question, index) => {
    const name = label + ", question " + (index + 1);
    if (!record(question)) throw Error(name + " must be an object.");
    if (question.subparts !== undefined && !Array.isArray(question.subparts))
      throw Error(name + ": subparts must be an array.");
    return {
      ...structuredClone(question),
      _type: "question",
      _key: "q" + index,
      subparts: (question.subparts || []).map((part, partIndex) => {
        if (!record(part)) throw Error(name + ", subpart " + (partIndex + 1) + " must be an object.");
        return { ...structuredClone(part), _type: "subpart", _key: "s" + partIndex };
      }),
    };
  });
}

/** Validate every record and give it a stable identity before contacting Sanity. */
export async function planStructuredImport(parsed) {
  const rows = Array.isArray(parsed) ? parsed : parsed?.resources;
  if (!Array.isArray(rows) || rows.length > 100)
    throw Error("JSON must contain an array of at most 100 resource records.");
  const result = [], seen = new Set();
  for (const [index, row] of rows.entries()) {
    const label = "Resource " + (index + 1);
    if (!record(row) || typeof row.title !== "string" || !row.title.trim() ||
        typeof row.kind !== "string" || !row.kind.trim())
      throw Error(label + ": each JSON resource needs a non-empty title and kind.");
    const value = row.slug;
    const slug = typeof value === "string" ? value : value?.current;
    if (value != null && (!slug || !slugPattern.test(slug)))
      throw Error(label + ": slug must use lowercase words separated by hyphens.");
    const doc = Object.fromEntries(allowed.filter((key) => row[key] !== undefined)
      .map((key) => [key, structuredClone(row[key])]));
    doc.questions = questionsFor(row, label);
    const id = "pb-json-" + await fingerprint(slug ? { slug } : doc);
    const current = slug || id;
    if (seen.has(current)) throw Error(label + ": duplicate resource slug or identical record in this JSON batch: " + current);
    seen.add(current);
    result.push({
      ...doc,
      _id: "drafts." + id,
      _type: "resource",
      slug: { _type: "slug", current },
      reviewState: "draft",
      checks: {},
    });
  }
  return result;
}

/** A failed commit leaves no partial batch; retries never overwrite existing work. */
export async function importStructuredResources(client, parsed) {
  const planned = await planStructuredImport(parsed);
  if (!planned.length) return { imported: 0, retained: 0 };
  const existing = await client.fetch(
    '*[_type=="resource" && !(_id in path("versions.**")) && (coalesce(slug.current,slug) in $slugs || _id in $ids)]{_id,"slug":coalesce(slug.current,slug)}',
    {
      slugs: planned.map((doc) => doc.slug.current),
      ids: planned.flatMap((doc) => [doc._id, doc._id.replace(/^drafts\./, "")]),
    },
  );
  const ids = new Set(existing.map((doc) => doc._id.replace(/^drafts\./, "")));
  const slugs = new Set(existing.map((doc) => typeof doc.slug === "string" ? doc.slug : doc.slug?.current));
  const pending = planned.filter((doc) => !ids.has(doc._id.replace(/^drafts\./, "")) && !slugs.has(doc.slug.current));
  if (pending.length) {
    let transaction = client.transaction();
    for (const doc of pending) transaction = transaction.createIfNotExists(doc);
    await transaction.commit();
  }
  return { imported: pending.length, retained: planned.length - pending.length };
}
