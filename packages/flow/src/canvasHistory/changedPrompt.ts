import * as Y from "yjs";

export type ChangedPrompt = {
  nodeId: string;
  key: string;
  fragment: Y.XmlFragment;
};

/**
 * The prompt a transaction's changes sit in: a `Y.XmlFragment` held by a data
 * key of a node in `nodes` (Yjs editor model spec §3, "Prompt typing"). Read
 * from the transaction's changed parent types, which hold every ancestor of
 * a change. Null when no prompt changed (a caret move writes nothing).
 */
export function changedPrompt(
  changedParentTypes: ReadonlyMap<unknown, unknown>,
  nodes: Y.Map<unknown>
): ChangedPrompt | null {
  for (const type of changedParentTypes.keys()) {
    if (!(type instanceof Y.XmlFragment)) {
      continue;
    }
    const key = type._item?.parentSub;
    const element = type.parent?.parent;
    const nodeId = element?._item?.parentSub;
    if (
      typeof key === "string" &&
      typeof nodeId === "string" &&
      Object.is(element?.parent, nodes)
    ) {
      return { nodeId, key, fragment: type };
    }
  }
  return null;
}
