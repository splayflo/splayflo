import { ID_BYTES } from "@/components/Compositor/constants";

/** Prefix + hex of random bytes. getRandomValues, not randomUUID: the latter needs a secure context. */
export function mintId(
  prefix: string,
  fill: (bytes: Uint8Array) => Uint8Array = (bytes) =>
    crypto.getRandomValues(bytes)
): string {
  const bytes = fill(new Uint8Array(ID_BYTES));
  return (
    prefix +
    Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
  );
}
