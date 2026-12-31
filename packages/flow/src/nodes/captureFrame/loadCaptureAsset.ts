import type { FlowStorage } from "@/storage/types";

const RETRY_DELAYS = [750, 1500, 3000];

export async function loadCaptureAsset(
  get: FlowStorage["media"]["get"],
  assetId: string,
  signal?: AbortSignal
): Promise<Blob | undefined> {
  signal?.throwIfAborted();
  let blob = await get(assetId);
  for (const delay of RETRY_DELAYS) {
    signal?.throwIfAborted();
    if (blob) {
      break;
    }
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(signal?.reason);
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", abort);
        resolve();
      }, delay);
      signal?.addEventListener("abort", abort, { once: true });
    });
    signal?.throwIfAborted();
    blob = await get(assetId);
  }
  signal?.throwIfAborted();
  return blob;
}
