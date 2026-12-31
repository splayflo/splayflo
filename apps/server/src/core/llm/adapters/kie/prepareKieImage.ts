import type { EncodedKieImageOperation } from "@/core/llm/contracts/types";
import type { CatalogFetch } from "@/core/llm/types";
import { KIE_PREPARE_TIMEOUT_MS } from "./constants";
import { uploadKieImage } from "./uploadKieImage";

export async function prepareKieImage(
  fetchFn: CatalogFetch,
  apiKey: string,
  operation: EncodedKieImageOperation,
  signal: AbortSignal
): Promise<{ ok: true; body: string } | { ok: false; error: string }> {
  if (signal.aborted) {
    return { ok: false, error: "Kie.ai image preparation was canceled" };
  }
  const { endpointId: model, input, referenceField, references } = operation;
  if (references === undefined) {
    return { ok: true, body: JSON.stringify({ model, input }) };
  }
  if (references.length === 0) {
    return { ok: false, error: "Kie.ai image edit requires a reference image" };
  }

  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(KIE_PREPARE_TIMEOUT_MS),
  ]);
  const uploadPath = `muse/images/${crypto.randomUUID()}`;
  const uploaded = new Map<string, string>();
  const urls: string[] = [];
  for (const reference of references) {
    let url = uploaded.get(reference.sha256);
    if (url === undefined) {
      const upload = await uploadKieImage(
        fetchFn,
        apiKey,
        reference,
        uploadPath,
        uploaded.size,
        deadline
      );
      if (!upload.ok) {
        return upload;
      }
      url = upload.url;
      uploaded.set(reference.sha256, url);
    }
    urls.push(url);
  }
  if (deadline.aborted) {
    return { ok: false, error: "Kie.ai image preparation was interrupted" };
  }
  return {
    ok: true,
    body: JSON.stringify({
      model,
      input: { ...input, [referenceField]: urls },
    }),
  };
}
