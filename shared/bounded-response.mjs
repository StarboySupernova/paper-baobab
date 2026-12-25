export async function readBounded(response, limit) {
  if (!Number.isSafeInteger(limit) || limit < 1 || !response.body) throw Error("Invalid download");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  const tooLarge = () => Error("Download exceeds the permitted byte limit.");
  try {
    const length = response.headers.get("content-length");
    if (length !== null && (!/^\d+$/.test(length) || Number(length)>limit)) throw tooLarge();
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw tooLarge();
      if (value.length) chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks,size);
  } catch (error) {
    await reader.cancel().catch(()=>{});
    throw error;
  } finally { reader.releaseLock(); }
}
