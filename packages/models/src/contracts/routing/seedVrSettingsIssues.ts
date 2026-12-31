import type {
  ResolvedSetting,
  RoutingIssue,
  RoutingOperation,
} from "@splayflo/models/contracts/types";

/** Provider increment and application seed policy for the reviewed SeedVR2 operation. */
export function seedVrSettingsIssues(
  operation: RoutingOperation,
  settings: readonly ResolvedSetting[]
): RoutingIssue[] {
  if (
    operation.modelRef !== "fal:fal-ai/seedvr/upscale/image" ||
    operation.operationId !== "upscale"
  ) {
    return [];
  }
  return settings.flatMap(({ key, value }) => {
    const invalidNoise =
      key === "noiseScale" &&
      typeof value === "number" &&
      Number.isFinite(value) &&
      Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-9;
    const invalidSeed =
      key === "seed" &&
      typeof value === "number" &&
      (!Number.isSafeInteger(value) || value < 0);
    return invalidNoise || invalidSeed
      ? [
          {
            code: "setting_invalid",
            inputKeys: [],
            message: `Setting ${key} is invalid.`,
          } satisfies RoutingIssue,
        ]
      : [];
  });
}
