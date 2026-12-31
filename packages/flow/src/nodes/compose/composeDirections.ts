import { compositionDirections } from "@splayflo/uikit";
import { readComposeData } from "./readComposeData";

/**
 * The Directions output, from the node's own data. It is text, so it is free
 * and needs no render (spec, "Rendering and freshness"). Undefined when the
 * stored scene does not read or lists nothing.
 */
export function composeDirections(
  data: Record<string, unknown>
): string | undefined {
  const { fields } = readComposeData(data);
  return fields === null
    ? undefined
    : compositionDirections({ version: 1, layers: [], ...fields });
}
