import type { SubmissionManifest } from "@splayflo/wire";
export type LegacyTextTranslation =
  | {
      ok: true;
      manifest: SubmissionManifest;
      ancillary: Record<string, string>;
    }
  | { ok: false; reason: "legacy_input_unrepresentable"; error: string };
