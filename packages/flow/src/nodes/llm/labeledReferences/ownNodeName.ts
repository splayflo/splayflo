import { isRecord } from "@/utils/isRecord";

/** A node's own name (`data.name`, trimmed), or undefined when it has none. */
export function ownNodeName(
  node: { data: unknown } | undefined
): string | undefined {
  const name = isRecord(node?.data) ? node.data.name : undefined;
  if (typeof name !== "string") {
    return;
  }
  const trimmed = name.trim();
  return trimmed === "" ? undefined : trimmed;
}
