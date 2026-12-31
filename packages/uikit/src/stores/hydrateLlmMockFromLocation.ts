import { $llmMock } from "./llmMock";

const ON = new Set(["1", "true", "yes"]);
const OFF = new Set(["0", "false", "no"]);

/** Apply a recognized URL override without subscribing the caller to the atom. */
export function hydrateLlmMockFromLocation(url: URL): void {
  const raw = url.searchParams.get("mockLlm");
  if (raw === null) {
    return;
  }
  const value = raw.trim().toLowerCase();
  if (ON.has(value)) {
    $llmMock.set(true);
    return;
  }
  if (OFF.has(value)) {
    $llmMock.set(false);
  }
}
