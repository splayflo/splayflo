import type { FlowRegistry } from "../registry/types";

export type DragOrigin = {
  kind: string;
  handleId: string;
  fromSource: boolean;
  /** Live data of the dragged node, when it exists (fromSource drags). */
  sourceData?: Record<string, unknown>;
};

export type CompatibleTarget = {
  kind: string;
  sourceHandle: string;
  targetHandle: string;
};

export function findCompatibleNodeTargets(
  registry: FlowRegistry<Record<string, unknown>>,
  origin: DragOrigin
): CompatibleTarget[] {
  const results: CompatibleTarget[] = [];

  for (const kind of registry.order) {
    const def = registry.definitions.get(kind);
    if (!def) {
      continue;
    }

    if (origin.fromSource) {
      for (const inputHandle of def.inputs) {
        if (
          registry.isValidConnection(
            origin.kind,
            origin.handleId,
            kind,
            inputHandle,
            { sourceData: origin.sourceData }
          )
        ) {
          results.push({
            kind,
            sourceHandle: origin.handleId,
            targetHandle: inputHandle,
          });
          break;
        }
      }
    } else {
      for (const outputHandle of def.outputs) {
        if (
          registry.isValidConnection(
            kind,
            outputHandle,
            origin.kind,
            origin.handleId
          )
        ) {
          results.push({
            kind,
            sourceHandle: outputHandle,
            targetHandle: origin.handleId,
          });
          break;
        }
      }
    }
  }

  return results;
}
