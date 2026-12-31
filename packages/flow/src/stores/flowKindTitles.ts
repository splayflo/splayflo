import { atom } from "nanostores";

export const $flowKindTitles = atom<Record<string, string>>({});

export function resetFlowKindTitles(): void {
  $flowKindTitles.set({});
}

/**
 * Published next to the editor mount, never from `createNodeRegistry`.
 * Threading catalogs through the registry rebuilds `nodeTypes` and remounts
 * every node on the canvas.
 */
export function publishKindTitles(registry: {
  definitions: ReadonlyMap<string, { title: string }>;
}): void {
  const titles: Record<string, string> = {};
  for (const [kind, definition] of registry.definitions) {
    titles[kind] = definition.title;
  }
  $flowKindTitles.set(titles);
}

export function kindTitleFor(kind: string | undefined): string {
  if (kind === undefined) {
    return "";
  }
  return $flowKindTitles.get()[kind] ?? "";
}
