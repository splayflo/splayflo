import { isRecord } from "@/types/typeguards";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { FAL_STORAGE_INITIATE_URL, FAL_UPLOAD_TIMEOUT_MS } from "./constants";
import { falHeaders } from "./falHeaders";
import type { FalClientDeps } from "./types";

/**
 * Puts one input file on fal's CDN and answers the URL fal's models read it
 * from: initiate with the key, then PUT the bytes to the signed URL it
 * returns. Data URLs over about 15 MB may fail at fal, so a video never
 * travels inline. Nothing has been queued when this fails.
 */
export async function uploadToFalStorage(
  deps: FalClientDeps,
  file: { data: Uint8Array<ArrayBuffer>; mime: string; name: string },
  signal: AbortSignal
): Promise<
  { ok: true; fileUrl: string } | { ok: false; error: string; status?: number }
> {
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(FAL_UPLOAD_TIMEOUT_MS),
  ]);
  let initiated: Response;
  try {
    initiated = await deps.fetchFn(FAL_STORAGE_INITIATE_URL, {
      method: "POST",
      headers: { ...falHeaders(deps.apiKey()), Accept: "application/json" },
      body: JSON.stringify({ content_type: file.mime, file_name: file.name }),
      signal: deadline,
    });
  } catch (cause) {
    return {
      ok: false,
      error: `fal upload could not start: ${getErrorMessage(cause)}`,
    };
  }
  if (!initiated.ok) {
    return {
      ok: false,
      status: initiated.status,
      error: `fal upload could not start (${initiated.status})`,
    };
  }
  const urls: unknown = await initiated.json().catch(() => undefined);
  if (
    !(
      isRecord(urls) &&
      typeof urls.upload_url === "string" &&
      typeof urls.file_url === "string" &&
      urls.upload_url.startsWith("https://") &&
      urls.file_url.startsWith("https://")
    )
  ) {
    return { ok: false, error: "fal upload answered without usable URLs" };
  }
  let put: Response;
  try {
    put = await deps.fetchFn(urls.upload_url, {
      method: "PUT",
      headers: { "Content-Type": file.mime },
      body: file.data,
      signal: deadline,
    });
  } catch (cause) {
    return {
      ok: false,
      error: `fal upload failed: ${getErrorMessage(cause)}`,
    };
  }
  if (!put.ok) {
    return {
      ok: false,
      status: put.status,
      error: `fal upload failed (${put.status})`,
    };
  }
  return { ok: true, fileUrl: urls.file_url };
}
