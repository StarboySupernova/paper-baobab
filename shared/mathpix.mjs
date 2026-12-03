export async function processMathpix(
  job,
  url,
  { config, request, patch, sleep },
) {
  const headers = () => ({
    app_id: config.appId,
    app_key: config.appKey,
    "Content-Type": "application/json",
  });
  if (config.allowPaid !== true || !job.paidApproved)
    throw Error(
      "Paid OCR is disabled. Obtain cost approval, set ALLOW_PAID_OCR=true, and approve this job in Studio before retrying.",
    );
  if (!config.appId || !config.appKey)
    throw Error(
      "Mathpix credentials are missing. Set MATHPIX_APP_ID and MATHPIX_APP_KEY in the worker environment.",
    );
  let id = job.providerId;
  if (!id) {
    if (job.submissionState === "submitting")
      throw Error(
        "Previous paid submission has an uncertain outcome. Check the Mathpix console and set providerId to resume; do not submit again until duplicate billing is ruled out.",
      );
    await patch({
      submissionState: "submitting",
      message: "Submitting to Mathpix. A paid submission is now pending.",
    });
    const data = await (
      await request("https://api.mathpix.com/v3/pdf", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ url, include_page_breaks: true }),
      })
    ).json();
    if (!data.pdf_id)
      throw Error(
        "Mathpix did not return pdf_id. Reconcile this submission in the provider console before retrying.",
      );
    id = data.pdf_id;
    await patch({ providerId: id, submissionState: "submitted" });
  }
  if (!/^[A-Za-z0-9_-]+$/.test(id))
    throw Error("Invalid Mathpix processing ID.");
  for (let attempt = 0; attempt < 90; attempt++) {
    const result = await (
      await request("https://api.mathpix.com/v3/pdf/" + id, {
        headers: headers(),
      })
    ).json();
    if (result.status === "completed")
      return (
        await request("https://api.mathpix.com/v3/pdf/" + id + ".mmd", {
          headers: headers(),
        })
      ).text();
    if (["error", "failed"].includes(result.status) || result.error)
      throw Error(
        "Mathpix extraction failed. Inspect the provider job " +
          id +
          " before resuming.",
      );
    await patch({
      message:
        "Mathpix " +
        (result.status || "processing") +
        " · " +
        (result.num_pages_completed || 0) +
        " pages extracted.",
      leaseUntil: new Date(Date.now() + 600000).toISOString(),
    });
    await sleep(5000);
  }
  throw Error(
    "OCR is still processing. Retry / resume later; the provider ID is retained and will not be submitted again.",
  );
}
