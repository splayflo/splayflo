import type { ReadableAtom } from "nanostores";
import { atom } from "nanostores";

export type NameRequest = {
  kind: string;
  text?: string;
  imageDataUrl?: string;
  usedNames?: readonly string[];
};

/**
 * What a node hands to requestName. An image node names from its asset id - the
 * hook reads and downscales the blob, so the wire payload stays a data url.
 */
export type NameRequestSource =
  | Omit<NameRequest, "kind">
  | { imageAssetId: string };

export type NameRoute = { reason?: string; modelRef?: string; mock?: boolean };

export type NameAdapter = {
  (request: NameRequest, signal?: AbortSignal): Promise<string>;
  /** Optional for apps that select naming routes from a live model catalog. */
  route?: (input: "text" | "image") => NameRoute;
};

const flowNameAdapter = atom<NameAdapter | null>(null);

export const $flowNameAdapter: ReadableAtom<NameAdapter | null> =
  flowNameAdapter;

export function publishNameAdapter(adapter: NameAdapter | null): void {
  flowNameAdapter.set(adapter);
}

export function nameAdapter(): NameAdapter | null {
  return flowNameAdapter.get();
}
