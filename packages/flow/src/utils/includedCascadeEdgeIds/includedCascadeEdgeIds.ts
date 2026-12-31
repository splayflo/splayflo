import type { FlowNodeSpec } from "@/registry/types";
import { isRecord } from "@/utils/isRecord";

type ExcludingSpec = Pick<
  FlowNodeSpec<Record<string, unknown>>,
  "isExcludedInput"
>;

/** The wires a cascade walks: every wire except those its target sets aside. */
export function includedCascadeEdgeIds(
  nodes: readonly { id: string; type?: string; data?: unknown }[],
  edges: readonly {
    id: string;
    target: string;
    sourceHandle?: string | null;
    targetHandle?: string | null;
    data?: unknown;
  }[],
  definitions: ReadonlyMap<string, ExcludingSpec>
): Set<string> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return new Set(
    edges
      .filter((edge) => {
        const target = byId.get(edge.target);
        const definition =
          target?.type === undefined ? undefined : definitions.get(target.type);
        return !(
          definition?.isExcludedInput?.(
            edge,
            isRecord(target?.data) ? target.data : undefined,
            (handle) =>
              edges.some(
                (wire) =>
                  wire.target === edge.target && wire.targetHandle === handle
              )
          ) ?? false
        );
      })
      .map((edge) => edge.id)
  );
}
