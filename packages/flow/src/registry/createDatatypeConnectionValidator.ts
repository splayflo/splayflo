import { resolveOutputDatatype } from "./resolveOutputDatatype";
import type { IsValidFlowConnectionFn } from "./types";

export type CollectionValidationConfig = {
  collectionOutputs?: ReadonlySet<string>;
  dynamicCollectionOutputs?: Readonly<
    Record<string, (data: Record<string, unknown>) => boolean>
  >;
  collectionRequiredInputs?: ReadonlySet<string>;
};

/**
 * Builds a connection validator from datatype metadata: a wire is valid iff the
 * source output handle's datatype appears in the target input handle's accepted
 * datatype list. Keys purely on handle id (globally unique per role), so node
 * kinds are ignored. Replaces per-app hand-written rule lists — any node accepts
 * inputs of a given type from any node that produces that type.
 *
 * When `collections` is given, a target handle listed in
 * `collectionRequiredInputs` additionally requires the source to be
 * collection-capable — either statically via `collectionOutputs` or
 * dynamically via `dynamicCollectionOutputs` against the source's live data.
 */
export function createDatatypeConnectionValidator(
  outputDatatypes: Readonly<Record<string, string>>,
  inputAccepts: Readonly<Record<string, readonly string[]>>,
  dynamicOutputDatatypes?: Readonly<
    Record<string, (data: Record<string, unknown>) => string | undefined>
  >,
  collections?: CollectionValidationConfig
): IsValidFlowConnectionFn {
  const registry = {
    handleDatatypes: outputDatatypes,
    dynamicOutputDatatypes: dynamicOutputDatatypes ?? {},
  };
  return (_sourceKind, sourceHandle, _targetKind, targetHandle, context) => {
    if (!(sourceHandle && targetHandle)) {
      return false;
    }
    const sourceDatatype =
      resolveOutputDatatype(registry, sourceHandle, context?.sourceData) ??
      outputDatatypes[sourceHandle];
    const accepted = inputAccepts[targetHandle];
    if (sourceDatatype === undefined || accepted === undefined) {
      return false;
    }
    if (!accepted.includes(sourceDatatype)) {
      return false;
    }
    if (collections?.collectionRequiredInputs?.has(targetHandle) !== true) {
      return true;
    }
    const dynamicCollection =
      collections.dynamicCollectionOutputs?.[sourceHandle];
    if (dynamicCollection) {
      return context?.sourceData
        ? dynamicCollection(context.sourceData)
        : false;
    }
    return collections.collectionOutputs?.has(sourceHandle) === true;
  };
}
