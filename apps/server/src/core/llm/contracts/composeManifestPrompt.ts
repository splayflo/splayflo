import { composeOperationPrompt } from "@splayflo/models/contracts/routing/composeOperationPrompt";
import type { SubmissionManifest } from "@splayflo/wire";
export function composeManifestPrompt(manifest: SubmissionManifest): string {
  const groups = new Map<string, { label: string; texts: string[] }>();
  const context: string[] = [];
  const user: string[] = [];
  for (const input of manifest.inputs) {
    if (input.kind !== "text") {
      continue;
    }
    if (input.origin === "context") {
      context.push(input.text);
    } else if (input.origin === "user") {
      user.push(input.text);
    } else {
      const key = input.group?.key ?? input.inputKey;
      const group = groups.get(key) ?? {
        label: input.group?.label ?? "Input",
        texts: [],
      };
      group.texts.push(input.text);
      groups.set(key, group);
    }
  }
  return composeOperationPrompt({
    context: context.join("\n"),
    user: user.join("\n"),
    groups: [...groups.values()],
  });
}
