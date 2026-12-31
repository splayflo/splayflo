import { digest } from "lib0/hash/sha256";
import { encodeUtf8 } from "lib0/string";
import { bytesToBase64 } from "./bytesToBase64";

/** Stable across object insertion order, and usable inside a synchronous commit. */
export function sharedCanvasRevision(value: unknown): string {
  const json = JSON.stringify(value, (_key, entry: unknown) =>
    typeof entry === "object" && entry !== null && !Array.isArray(entry)
      ? Object.fromEntries(
          Object.entries(entry).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        )
      : entry
  );
  if (json === undefined) {
    throw new Error("Cannot revise a missing JSON value");
  }
  return bytesToBase64(digest(encodeUtf8(json)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/u, "");
}
