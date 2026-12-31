import type { NodeSocketModality } from "@splayflo/uikit";
import { resolveOutputDatatype } from "@/registry/resolveOutputDatatype";
import { socketForDatatype } from "@/registry/socketForDatatype";
import type { FlowRegistry } from "@/registry/types";

/**
 * The socket a wire leaves, as the datatype it carries resolves right now —
 * never the target's: a polymorphic input accepts several datatypes, so only
 * the source says what a wire holds. Undefined draws the neutral wire.
 */
export function sourceSocket(
  registry: Pick<
    FlowRegistry<Record<string, unknown>>,
    "handleDatatypes" | "dynamicOutputDatatypes"
  >,
  sourceHandle: string | null | undefined,
  sourceData: Record<string, unknown> | undefined
): NodeSocketModality | undefined {
  return socketForDatatype(
    resolveOutputDatatype(registry, sourceHandle, sourceData)
  );
}
