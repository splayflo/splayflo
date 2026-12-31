import type { NodeTypes } from "@xyflow/react";
import { withNodeFlag } from "@/registry/withNodeFlag/withNodeFlag";
import type {
  FlowNodeDefinition,
  FlowRegistry,
  FlowRegistryConfig,
} from "./types";

export function createNodeRegistry<TState extends Record<string, unknown>>(
  config: FlowRegistryConfig<TState>
): FlowRegistry<TState> {
  const definitions = new Map<string, FlowNodeDefinition<TState>>();
  const nodeTypes: NodeTypes = {};

  // Pre-pass: check for duplicate kinds before any other validation
  const seen = new Set<string>();
  for (const definition of config.definitions) {
    if (seen.has(definition.kind)) {
      throw new Error(
        `createNodeRegistry: duplicate kind "${definition.kind}"`
      );
    }
    seen.add(definition.kind);
  }

  for (const definition of config.definitions) {
    for (const output of definition.outputs) {
      if (!(output in config.handleDatatypes)) {
        throw new Error(
          `createNodeRegistry: output handle "${output}" of kind "${definition.kind}" has no datatype entry`
        );
      }
    }
    definitions.set(definition.kind, definition);
    nodeTypes[definition.kind] = withNodeFlag(definition.component, {
      allowReaderInspection: definition.allowReaderInspection,
    });
  }

  const requiredInputHandles: Record<string, readonly string[]> = {
    ...(config.requiredInputHandles ?? {}),
  };
  for (const definition of config.definitions) {
    if (definition.requiredInputs === undefined) {
      continue;
    }
    const merged = [...(requiredInputHandles[definition.kind] ?? [])];
    for (const handle of definition.requiredInputs) {
      if (!merged.includes(handle)) {
        merged.push(handle);
      }
    }
    requiredInputHandles[definition.kind] = merged;
  }
  for (const [kind, handles] of Object.entries(requiredInputHandles)) {
    const definition = definitions.get(kind);
    if (definition === undefined) {
      throw new Error(
        `createNodeRegistry: requiredInputHandles names unknown kind "${kind}"`
      );
    }

    for (const handle of handles) {
      if (!definition.inputs.includes(handle)) {
        throw new Error(
          `createNodeRegistry: required handle "${handle}" is not an input of kind "${kind}"`
        );
      }
    }
  }

  const mediaImportKind = config.mediaImportKind;
  if (mediaImportKind !== undefined && !definitions.has(mediaImportKind)) {
    throw new Error(
      `createNodeRegistry: mediaImportKind names unknown kind "${mediaImportKind}"`
    );
  }

  const textImportKind = config.textImportKind;
  if (textImportKind !== undefined && !definitions.has(textImportKind)) {
    throw new Error(
      `createNodeRegistry: textImportKind names unknown kind "${textImportKind}"`
    );
  }

  const modelImportKind = config.modelImportKind;
  if (modelImportKind !== undefined && !definitions.has(modelImportKind)) {
    throw new Error(
      `createNodeRegistry: modelImportKind names unknown kind "${modelImportKind}"`
    );
  }

  return {
    definitions,
    retiredNodeKinds: config.retiredNodeKinds,
    order: [...definitions.values()]
      .filter((definition) => definition.hidden !== true)
      .map((definition) => definition.kind),
    nodeTypes,
    isValidConnection: config.isValidConnection,
    prepareConnectionGraph: config.prepareConnectionGraph,
    handleDatatypes: config.handleDatatypes,
    dynamicOutputDatatypes: { ...(config.dynamicOutputDatatypes ?? {}) },
    requiredInputHandles,
    singleInputHandles: config.singleInputHandles ?? new Set<string>(),
    groupExcludedHandles: config.groupExcludedHandles ?? new Set<string>(),
    groupAllOutputs: config.groupAllOutputs ?? {},
    targetHandleAliases: { ...(config.targetHandleAliases ?? {}) },
    removedSourceHandles: config.removedSourceHandles ?? new Set<string>(),
    collectionOutputs: config.collectionOutputs ?? new Set<string>(),
    dynamicCollectionOutputs: { ...(config.dynamicCollectionOutputs ?? {}) },
    collectionRequiredInputs:
      config.collectionRequiredInputs ?? new Set<string>(),
    mediaImportKind,
    textImportKind,
    modelImportKind,
  };
}
