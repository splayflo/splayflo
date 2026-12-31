import type { CheckedImage } from "@/core/llm/contracts/types";
import type { CatalogFetch } from "@/core/llm/types";
import { allowedKieUrl } from "./allowedKieUrl";
import { KIE_UPLOAD_ORIGIN, KIE_UPLOAD_URL } from "./constants";
import { readKieEnvelope } from "./readKieEnvelope";

function referenceExtension(mime: string): string | undefined {
  switch (mime) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      return undefined;
  }
}

export async function uploadKieImage(
  fetchFn: CatalogFetch,
  apiKey: string,
  reference: CheckedImage,
  uploadPath: string,
  index: number,
  signal: AbortSignal
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const ext = referenceExtension(reference.mime);
  const prefix = `data:${reference.mime};base64,`;
  if (ext === undefined || !reference.dataUrl.startsWith(prefix)) {
    return { ok: false, error: "Kie.ai reference image could not be read" };
  }

  try {
    signal.throwIfAborted();
    const bytes = Buffer.from(reference.dataUrl.slice(prefix.length), "base64");
    if (bytes.byteLength === 0 || bytes.byteLength !== reference.bytes) {
      return { ok: false, error: "Kie.ai reference image could not be read" };
    }
    const fileName = `reference-${index + 1}.${ext}`;
    const form = new FormData();
    form.set("file", new Blob([bytes], { type: reference.mime }), fileName);
    form.set("uploadPath", uploadPath);
    form.set("fileName", fileName);
    const response = await fetchFn(KIE_UPLOAD_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      redirect: "error",
      signal,
    });
    if (!response.ok || response.redirected) {
      response.body?.cancel().catch(() => undefined);
      return {
        ok: false,
        error: `Kie.ai reference upload failed (HTTP ${response.status})`,
      };
    }
    const { success, code, data } = await readKieEnvelope(response, signal);
    const url = allowedKieUrl(data?.downloadUrl, KIE_UPLOAD_ORIGIN);
    if (success === true && code === 200 && url !== undefined) {
      return { ok: true, url: url.href };
    }
    return { ok: false, error: "Kie.ai did not confirm the reference upload" };
  } catch {
    return { ok: false, error: "Kie.ai reference upload was interrupted" };
  }
}
