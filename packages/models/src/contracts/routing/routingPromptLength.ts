import type { RoutingRequest } from "@splayflo/models/contracts/types";
import { composeOperationPrompt } from "./composeOperationPrompt";

/** Measure the compiled provider prompt in Unicode code points or UTF-8 bytes. */
export function routingPromptLength(
  request: RoutingRequest,
  unit: "characters" | "bytes" = "characters"
): number {
  const prompt =
    request.composedPrompt ??
    composeOperationPrompt({
      user: request.user,
      context: request.context,
      groups: request.connections.flatMap((row, index) =>
        row.datatype === "text" &&
        row.intent.kind !== "excluded" &&
        row.materialization === "resolved"
          ? [
              {
                label: `Input ${index + 1}`,
                texts: row.values.flatMap((value) => value.text ?? []),
              },
            ]
          : []
      ),
    });
  return unit === "bytes"
    ? new TextEncoder().encode(prompt).length
    : Array.from(prompt).length;
}
