import { formatModelRef, type HostId } from "@splayflo/models";
import type { Node } from "@xyflow/react";
import { getNodeKind } from "@/utils/getNodeKind";
import { isGenerativeNodeKind } from "./isGenerativeNodeKind";
import { upgradeModelRef } from "./upgradeModelRef";

/** Only the old kind and unqualified model IDs need live catalog facts to migrate. */
export function needsCatalogForMigration({ data }: Node): boolean {
  return (
    data.kind === "llm" ||
    (typeof data.kind === "string" &&
      isGenerativeNodeKind(data.kind) &&
      typeof data.modelRef !== "string" &&
      typeof data.model === "string")
  );
}

export function migrateModelRefs(
  nodes: readonly Node[],
  defaultHost: HostId | undefined
): { nodes: Node[]; changed: boolean } {
  let changed = false;
  const next = nodes.map((node) => {
    if (!isGenerativeNodeKind(getNodeKind(node))) {
      return node;
    }
    const saved = node.data.modelRef;
    if (typeof saved === "string") {
      const upgraded = upgradeModelRef(saved);
      if (upgraded === saved) {
        return node;
      }
      changed = true;
      return { ...node, data: { ...node.data, modelRef: upgraded } };
    }
    const legacy = node.data.model;
    if (defaultHost === undefined || typeof legacy !== "string") {
      return node;
    }
    changed = true;
    const { model: _model, ...data } = node.data;
    return {
      ...node,
      data: {
        ...data,
        modelRef: legacy === "" ? "" : formatModelRef(defaultHost, legacy),
      },
    };
  });
  return { nodes: next, changed };
}
