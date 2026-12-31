import { requestBodyTooLarge } from "@/nodes/llm/requestBodyTooLarge";
import { requestBodyTooLargeError } from "@/nodes/llm/requestBodyTooLargeError";
import type { MediaSequenceChild } from "@/nodes/sequences/types";

/** The browser submits jobs separately. Check every distinct file before the first submit. */
export async function checkLocalSequenceAssets(
  children: readonly MediaSequenceChild[],
  get: (assetId: string) => Promise<Blob | undefined>
): Promise<string | undefined> {
  const sizes = new Map<string, number>();
  for (const child of children) {
    const fileSizes: number[] = [];
    for (const { ref } of child.input.assets) {
      let size = sizes.get(ref.assetId);
      if (size === undefined) {
        const blob = await get(ref.assetId).catch(() => undefined);
        if (!blob) {
          return `${child.gen.sequence?.label ?? "Sequence"}: The source file “${ref.name}” is unavailable.`;
        }
        size = blob.size;
        sizes.set(ref.assetId, size);
      }
      fileSizes.push(size);
    }
    if (
      requestBodyTooLarge(
        child.input.manifest,
        fileSizes,
        child.maxRequestBytes
      )
    ) {
      return `${child.gen.sequence?.label ?? "Sequence"}: ${requestBodyTooLargeError(child.maxRequestBytes)}`;
    }
  }
}
