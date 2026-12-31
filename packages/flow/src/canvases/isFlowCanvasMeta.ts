import { isRecord } from "../utils/isRecord";
import type { FlowCanvasMeta } from "./types";

export function isFlowCanvasMeta(value: unknown): value is FlowCanvasMeta {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.createdAt === "number" &&
    typeof value.updatedAt === "number"
  );
}
