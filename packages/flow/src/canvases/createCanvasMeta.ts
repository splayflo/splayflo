import type { FlowCanvasMeta } from "./types";

export function createCanvasMeta(name: string): FlowCanvasMeta {
  const now = Date.now();

  return {
    id: crypto.randomUUID(),
    name,
    createdAt: now,
    updatedAt: now,
  };
}
