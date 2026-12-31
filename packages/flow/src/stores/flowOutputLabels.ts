import { atom } from "nanostores";

/** Node kind → its output handles' names, for kinds that declare `outputLabels`. */
export const $flowOutputLabels = atom<
  Record<string, Readonly<Record<string, string>>>
>({});

export function resetFlowOutputLabels(): void {
  $flowOutputLabels.set({});
}

/**
 * Published next to the editor mount, like the kind titles, never from
 * `createNodeRegistry` (see `publishKindTitles`).
 */
export function publishOutputLabels(registry: {
  definitions: ReadonlyMap<
    string,
    { outputLabels?: Readonly<Record<string, string>> }
  >;
}): void {
  const labels: Record<string, Readonly<Record<string, string>>> = {};
  for (const [kind, definition] of registry.definitions) {
    if (definition.outputLabels !== undefined) {
      labels[kind] = definition.outputLabels;
    }
  }
  $flowOutputLabels.set(labels);
}

/**
 * The name of one output of a kind with more than one named output, else "":
 * a one-output source needs no output name to be told apart.
 */
export function outputLabelFor(
  kind: string | undefined,
  handle: string
): string {
  if (kind === undefined) {
    return "";
  }
  const labels = $flowOutputLabels.get()[kind];
  if (labels === undefined || Object.keys(labels).length < 2) {
    return "";
  }
  return labels[handle] ?? "";
}
