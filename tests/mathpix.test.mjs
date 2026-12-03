import test from "node:test";
import assert from "node:assert/strict";
import { processMathpix } from "../shared/mathpix.mjs";
const config = { allowPaid: true, appId: "test-id", appKey: "test-key" };
test("paid OCR cannot issue a request without both environment and per-job approval", async () => {
  let calls = 0;
  const deps = {
    config: { ...config, allowPaid: false },
    request: () => {
      calls++;
    },
    patch: async () => {},
    sleep: async () => {},
  };
  await assert.rejects(
    () =>
      processMathpix(
        { paidApproved: true },
        "https://example.com/paper.pdf",
        deps,
      ),
    /disabled/,
  );
  await assert.rejects(
    () =>
      processMathpix({ paidApproved: false }, "https://example.com/paper.pdf", {
        ...deps,
        config,
      }),
    /disabled/,
  );
  assert.equal(calls, 0);
});
test("submission stores provider ID before polling, then retrieves math-aware text", async () => {
  const calls = [],
    patches = [];
  const result = await processMathpix(
    { paidApproved: true },
    "https://example.com/paper.pdf",
    {
      config,
      request: async (url, options) => {
        calls.push({ url, options });
        if (options.method === "POST")
          return { json: async () => ({ pdf_id: "test-document" }) };
        if (url.endsWith(".mmd"))
          return { text: async () => String.raw`1 Solve \(x^2=4\). [2]` };
        return { json: async () => ({ status: "completed" }) };
      },
      patch: async (p) => patches.push(p),
      sleep: async () => {},
    },
  );
  assert.ok(result.includes("x^2"));
  assert.equal(calls.filter((c) => c.options.method === "POST").length, 1);
  assert.equal(
    JSON.parse(calls[0].options.body).url,
    "https://example.com/paper.pdf",
  );
  assert.equal(patches[0].submissionState, "submitting");
  assert.equal(patches[1].providerId, "test-document");
});
test("a retry with a provider ID resumes polling without another paid submission", async () => {
  let submissions = 0;
  const result = await processMathpix(
    { providerId: "existing-document", paidApproved: true },
    "https://example.com/paper.pdf",
    {
      config,
      request: async (url, options) => {
        if (options.method === "POST") submissions++;
        return url.endsWith(".mmd")
          ? { text: async () => "Recovered text" }
          : { json: async () => ({ status: "completed" }) };
      },
      patch: async () => {},
      sleep: async () => {},
    },
  );
  assert.equal(result, "Recovered text");
  assert.equal(submissions, 0);
});
test("uncertain submission outcomes block re-submission and require reconciliation", async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      processMathpix(
        { submissionState: "submitting", paidApproved: true },
        "https://example.com/paper.pdf",
        {
          config,
          request: () => {
            calls++;
          },
          patch: async () => {},
          sleep: async () => {},
        },
      ),
    /uncertain outcome/,
  );
  assert.equal(calls, 0);
});
test("provider errors are surfaced instead of becoming successful extraction", async () => {
  await assert.rejects(
    () =>
      processMathpix(
        { providerId: "failed-document", paidApproved: true },
        "https://example.com/paper.pdf",
        {
          config,
          request: async () => ({ json: async () => ({ status: "error" }) }),
          patch: async () => {},
          sleep: async () => {},
        },
      ),
    /extraction failed/,
  );
});
