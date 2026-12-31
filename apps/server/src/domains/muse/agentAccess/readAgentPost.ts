/** Bound a request before handing it to a protocol implementation that reads
 * the whole body. Content-Length alone does not cover chunked requests. */
export async function readAgentPost(
  request: Request,
  limit: number
): Promise<Request | Response> {
  const tooLarge = () =>
    Response.json({ error: "Request too large" }, { status: 413 });
  if (Number(request.headers.get("content-length")) > limit) {
    return tooLarge();
  }
  const reader = request.body?.getReader();
  if (reader === undefined) {
    return request;
  }
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      bytes += value.byteLength;
      if (bytes > limit) {
        reader.cancel().catch(() => undefined);
        return tooLarge();
      }
      chunks.push(value);
    }
    return new Request(request.url, {
      method: request.method,
      headers: request.headers,
      signal: request.signal,
      body: Buffer.concat(chunks, bytes),
    });
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  } finally {
    reader.releaseLock();
  }
}
