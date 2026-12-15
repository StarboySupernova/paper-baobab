import test from "node:test";
import assert from "node:assert/strict";
import { isAdministrator } from "../shared/studio-access.mjs";
import { getPublishedResourceUrl, normalizeWebsiteUrl } from "../shared/published-link.mjs";
import { checks, snapshot } from "../shared/review.mjs";

function publication(extra = {}) {
  const doc = {
    _id: "pb-published-fixture", title: "Algebra exercise", slug: { current: "algebra-exercise" },
    origin: "original", rights: "own", attribution: "Paper Baobab original fixture",
    reviewState: "approved", reviewedBy: "Admin", checks: Object.fromEntries(checks.map(key => [key, true])),
    ...extra,
  };
  return { ...doc, reviewSnapshot: snapshot(doc) };
}

test("only the actual administrator role enables administrator controls", () => {
  assert.equal(isAdministrator({ roles: [{ name: "administrator", title: "Administrator" }] }), true);
  assert.equal(isAdministrator({ roles: [{ name: "viewer" }, { name: "administrator" }] }), true);
  for (const user of [null, undefined, {}, { roles: [] }, { roles: [{ name: "editor" }] },
    { roles: [{ name: "viewer", title: "Administrator" }] }, { roles: "administrator" }])
    assert.equal(isAdministrator(user), false);
});
test("a published approved resource links to its website route", () => {
  assert.equal(getPublishedResourceUrl(publication(), "http://localhost:3000/"),
    "http://localhost:3000/resources/algebra-exercise/");
  assert.equal(getPublishedResourceUrl(publication({ slug: "algebra-exercise" }), "https://paper.example/"),
    "https://paper.example/resources/algebra-exercise/");
});
test("the link remains on the published slug while a draft uses a different slug", () => {
  const published = publication(); const draft = publication({ _id: "drafts.pb-published-fixture", slug: { current: "new-unpublished-slug" } });
  assert.equal(getPublishedResourceUrl(draft, "https://paper.example"), null);
  assert.equal(getPublishedResourceUrl(published, "https://paper.example"),
    "https://paper.example/resources/algebra-exercise/");
});
test("unpublished, release, stale-approval and invalid-slug documents get no published link", () => {
  for (const doc of [null, publication({ _id: "drafts.fixture" }), publication({ _id: "versions.release.fixture" }),
    { ...publication(), title: "Edited since approval" }, publication({ slug: { current: "../other-page" } })])
    assert.equal(getPublishedResourceUrl(doc, "https://paper.example"), null);
});
test("website links accept http(s) and reject executable schemes, credentials and misleading suffixes", () => {
  assert.equal(normalizeWebsiteUrl("https://paper.example/"), "https://paper.example");
  for (const url of ["javascript:alert(1)", "file:///tmp/index.html", "https://user:secret@paper.example",
    "https://paper.example?redirect=elsewhere", "https://paper.example#fragment", "not a URL"])
    assert.throws(() => getPublishedResourceUrl(publication(), url));
});
