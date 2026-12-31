import { resolveReferencePrompt } from "@splayflo/flow/headless";
import type { SubmissionManifest } from "@splayflo/wire";

/** An editor-only chip cannot be dispatched in a frozen provider text field.
 * The native Markdown lexer leaves examples inside code spans and blocks alone. */
export function unresolvedVideoReference(manifest: SubmissionManifest) {
  if (manifest.outputModality !== "video") {
    return undefined;
  }
  for (const input of manifest.inputs) {
    if (input.kind === "text") {
      const { missing } = resolveReferencePrompt(input.text, [], []);
      if (missing) {
        return missing.name;
      }
    }
  }
  return undefined;
}
