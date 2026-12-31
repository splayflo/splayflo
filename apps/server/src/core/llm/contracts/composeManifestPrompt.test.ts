import { expect, test } from "bun:test";
import fixture from "@/core/llm/contracts/fixtures/marigoldSubmission.json";
import { composeManifestPrompt } from "./composeManifestPrompt";
import { decodeSubmissionManifest } from "./decodeSubmissionManifest";

test("composition preserves Context, User then grouped shared text", () => {
  const d = decodeSubmissionManifest(fixture);
  if (!d.ok) {
    throw new Error(d.error);
  }
  expect(
    composeManifestPrompt({
      ...d.manifest,
      inputs: [
        {
          kind: "text",
          inputKey: "u",
          role: "prompt",
          origin: "user",
          text: "task",
        },
        {
          kind: "text",
          inputKey: "c",
          role: "context",
          origin: "context",
          text: "context",
        },
        {
          kind: "text",
          inputKey: "i",
          role: "prompt",
          origin: "input",
          text: "shared",
          group: { key: "e", rank: 1, label: "Input 1" },
        },
      ],
    })
  ).toBe("context\n\ntask\n\nInput 1\nshared");
});
