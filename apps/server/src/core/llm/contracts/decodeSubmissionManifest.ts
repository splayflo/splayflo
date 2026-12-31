import {
  isSegmentationGuidance,
  type SubmissionManifest,
} from "@splayflo/wire";
import { getSchemaValidator } from "elysia";
import { SubmissionManifestSchema } from "./submissionSchema";

const validator = getSchemaValidator(SubmissionManifestSchema, {
  additionalProperties: false,
});
export function decodeSubmissionManifest(
  value: unknown
):
  | { ok: true; manifest: SubmissionManifest }
  | { ok: false; error: string; reason: "invalid_request" } {
  const invalid = {
    ok: false,
    reason: "invalid_request",
    error: "Invalid operation submission",
  } satisfies { ok: false; reason: "invalid_request"; error: string };
  if (!validator.Check(value)) {
    return invalid;
  }
  const parsed = validator.safeParse(value);
  if (!parsed.success) {
    return invalid;
  }
  const manifest: SubmissionManifest = parsed.data;
  if (
    new Set(manifest.inputs.map((input) => input.inputKey)).size !==
      manifest.inputs.length ||
    new Set(manifest.settings.map((setting) => setting.key)).size !==
      manifest.settings.length
  ) {
    return invalid;
  }
  if (
    manifest.segmentationGuidance !== undefined &&
    !isSegmentationGuidance(manifest.segmentationGuidance)
  ) {
    return invalid;
  }
  const groups = new Map<string, { rank: number; label: string }>();
  for (const input of manifest.inputs) {
    if (input.kind !== "text" || !input.group) {
      continue;
    }
    const existing = groups.get(input.group.key);
    if (
      existing &&
      (existing.rank !== input.group.rank ||
        existing.label !== input.group.label)
    ) {
      return invalid;
    }
    groups.set(input.group.key, input.group);
  }
  return { ok: true, manifest };
}
