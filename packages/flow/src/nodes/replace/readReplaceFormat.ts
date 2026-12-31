import type {
  ResolvedSetting,
  RoutingOperation,
} from "@splayflo/models/contracts/types";
import { replacementFormat } from "./replacementFormat";

/** Automatic source matching requires an explicit, executable format domain. */
export function readReplaceFormat(
  operation: RoutingOperation,
  sourceMime: string
): ResolvedSetting {
  const format = replacementFormat(sourceMime);
  const domain = operation.settings.outputFormat;
  if (
    !(
      domain?.type === "string" &&
      domain.allowedOrigins.includes("explicit") &&
      domain.values?.includes(format)
    )
  ) {
    throw new Error(
      `This replacement model cannot guarantee ${format.toUpperCase()} output matching the source. Choose a replacement model that declares ${format.toUpperCase()} output support.`
    );
  }
  return { key: "outputFormat", value: format, origin: "explicit" };
}
