import { decodeGenerationAction } from "@splayflo/wire";
import { isRecord } from "@/utils/isRecord";
import { isGenerationStoreId } from "./readGenerationCommand";
import type { GenerationActionReceipt } from "./types";

/** The injected port's normalized, command-specific result action receipt. */
export function readGenerationActionReceipt(
  value: unknown
): GenerationActionReceipt | null {
  if (
    !isRecord(value) ||
    value.status !== "action" ||
    !isGenerationStoreId(value.batchId) ||
    typeof value.receipt !== "string" ||
    value.receipt.trim() === ""
  ) {
    return null;
  }
  const action = decodeGenerationAction({
    commandId: value.commandId,
    runId: value.runId,
    action: value.action,
  });
  return (
    action && {
      ...action,
      status: "action",
      batchId: value.batchId,
      receipt: value.receipt,
    }
  );
}
