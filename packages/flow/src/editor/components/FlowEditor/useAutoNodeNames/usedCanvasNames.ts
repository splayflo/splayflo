export function usedCanvasNames(
  nodes: readonly { data: Record<string, unknown> }[]
): string[] {
  return nodes
    .map((node) =>
      typeof node.data.name === "string" ? node.data.name.trim() : ""
    )
    .filter((name) => name !== "")
    .slice(-20);
}
