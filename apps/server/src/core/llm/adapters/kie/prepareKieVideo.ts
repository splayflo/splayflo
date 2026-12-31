import type { EncodedKieVideoOperation } from "@/core/llm/contracts/types";
import type { CatalogFetch } from "@/core/llm/types";
import { KIE_PREPARE_TIMEOUT_MS } from "./constants";
import { uploadKieImage } from "./uploadKieImage";

export async function prepareKieVideo(
  fetchFn: CatalogFetch,
  apiKey: string,
  operation: EncodedKieVideoOperation,
  signal: AbortSignal
): Promise<{ ok: true; body: string } | { ok: false; error: string }> {
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(KIE_PREPARE_TIMEOUT_MS),
  ]);
  const uploadPath = `muse/videos/${crypto.randomUUID()}`;
  const uploaded = new Map<string, string>();
  const input: Record<string, unknown> = { ...operation.input, image_urls: [] };
  for (const { field, image } of operation.images) {
    let url = uploaded.get(image.sha256);
    if (url === undefined) {
      const upload = await uploadKieImage(
        fetchFn,
        apiKey,
        image,
        uploadPath,
        uploaded.size,
        deadline
      );
      if (!upload.ok) {
        return upload;
      }
      url = upload.url;
      uploaded.set(image.sha256, url);
    }
    input[field] = field === "image_urls" ? [url] : url;
  }
  if (deadline.aborted) {
    return { ok: false, error: "Kie.ai video preparation was interrupted" };
  }
  return {
    ok: true,
    body: JSON.stringify({ model: operation.endpointId, input }),
  };
}
