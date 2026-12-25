const MiB = 1024 ** 2;
export const limits = Object.freeze({pdf:25*MiB, image:10*MiB, batch:100*MiB, ocr:2*MiB});
export function checkBatch(files) {
  const list = Array.from(files);
  if (list.length > 20 || list.some(f => !Number.isSafeInteger(f.size) || f.size <= 0 || f.size > limits.pdf)
      || list.reduce((s,f) => s+f.size,0) > limits.batch)
    throw Error("Select up to 20 nonempty files, 25 MiB each and 100 MiB total.");
}
export function checkJob(job,draft) {
  const id = job.resource?._ref;
  if (!id || job._type !== "importJob" || job._id !== "drafts.job-"+id ||
      draft?._type !== "resource" || draft._id !== "drafts."+id ||
      !draft._rev || !job.original?.asset?._ref ||
      draft.original?.asset?._ref !== job.original.asset._ref ||
      !["local","mathpix"].includes(job.provider))
    throw Error("Check the job, draft and original asset references before retrying.");
}
export function checkText(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 500000 ||
      /[\u0000-\u0008\u000b\u000e-\u001f\u202a-\u202e]|<\s*\/?\s*(script|iframe|object|embed|svg|style)\b|(?:javascript|vbscript)\s*:/i.test(value))
    throw Error("Extraction requires manual text review.");
  return value;
}
export function checkDiagram(url) {
  const u = new URL(url);
  if (u.protocol !== "https:" || u.port || u.username || u.password ||
      !["cdn.mathpix.com","images.mathpix.com"].includes(u.hostname))
    throw Error("Diagram requires manual preservation.");
}
