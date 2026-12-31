import type { GenerationPut } from "./generationTypes";

const utf8 = new TextEncoder();

function compareUtf8(a: string, b: string): number {
  const left = utf8.encode(a);
  const right = utf8.encode(b);
  for (const [index, byte] of left.entries()) {
    const other = right[index];
    if (other === undefined) {
      return 1;
    }
    if (byte !== other) {
      return byte - other;
    }
  }
  // JSON escapes lone surrogates, which UTF-8 otherwise encodes as U+FFFD.
  return left.length - right.length || (a < b ? -1 : a > b ? 1 : 0);
}

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => compareUtf8(a, b));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Hash the decoded immutable body, excluding HTTP person/world bindings. */
export async function digestGenerationPut(
  command: GenerationPut
): Promise<string> {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    utf8.encode(canonicalJson(command))
  );
  const hex = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  return `sha256:${hex}`;
}
