import type { NodeProps, NodeTypes } from "@xyflow/react";
import * as React from "react";
import { createLlmNameSource } from "@/nodes/nameSources/llmNameSource";
import {
  CHAT_SEQUENCE_OUT,
  VIDEO_CLIPS_OUT,
} from "@/nodes/sequences/constants";
import type { FlowNodeSpec } from "@/registry/types";
import { isExcludedLlmInput } from "./inputRouting/isExcludedLlmInput";
import { LlmNode } from "./LlmNode";
import { hasUserPromptOverride } from "./sequence/readGeneratorSequence";
import type { LlmNodeConfig, LlmNodeData } from "./types";

const LLM_UNDOABLE_DATA_KEYS = [
  "systemPrompt",
  "userPrompt",
  "modelRef",
  // The model picker writes `model: undefined` next to `modelRef`.
  "model",
  "settings",
  "settingIntent",
  "runCount",
  "labeledReferences",
] as const satisfies readonly (keyof LlmNodeData)[];

/** The prompts that are Yjs text when `promptFragments` is set. */
const LLM_PROMPT_KEYS = [
  "systemPrompt",
  "userPrompt",
] as const satisfies readonly (keyof LlmNodeData)[];

export function createLlmNodeDefinition<
  TState extends Record<string, unknown>,
  TKind extends string,
>(
  config: LlmNodeConfig<TState, TKind>
): FlowNodeSpec<TState, TKind> & { component: NodeTypes[string] } {
  function BoundLlmNode(props: NodeProps) {
    return React.createElement(LlmNode, {
      id: props.id,
      data: props.data,
      dragging: props.dragging,
      config,
    });
  }
  const excludedByRole = isExcludedLlmInput(config.handles.input);
  const videoSequence = config.sequence && config.modality === "video";
  const inputs = [
    config.handles.input,
    config.handles.system,
    config.handles.user,
    config.handles.model,
  ];

  return {
    kind: config.kind,
    title: config.title,
    ...(config.pickerLabel === undefined
      ? {}
      : { pickerLabel: config.pickerLabel }),
    ...(config.pickerGroup === undefined
      ? {}
      : { pickerGroup: config.pickerGroup }),
    defaultPosition: config.defaultPosition ?? { x: 520, y: 200 },
    nameSource: createLlmNameSource({
      inputHandle: config.handles.input,
      systemHandle: config.handles.system,
      userHandle: config.handles.user,
      handleDatatypes: config.handleDatatypes,
      resolveSourcePayload: config.resolveSourcePayload,
      resolveDatatype: config.resolveDatatype,
    }),
    initialModelModality: config.modality,
    createState: config.stateCreator,
    inputs,
    // An Excluded input is drawn but never part of a cascade.
    isExcludedInput: (edge, data, hasInputWire) =>
      excludedByRole(edge) ||
      Boolean(
        config.sequence &&
          config.modality === "image" &&
          edge.targetHandle === config.handles.input &&
          edge.sourceHandle === CHAT_SEQUENCE_OUT &&
          hasUserPromptOverride(
            data?.userPrompt,
            hasInputWire?.(config.handles.user) ?? false
          )
      ),
    outputs: videoSequence
      ? [config.handles.out, VIDEO_CLIPS_OUT]
      : [config.handles.out],
    ...(videoSequence
      ? {
          outputLabels: {
            [config.handles.out]: "Result",
            [VIDEO_CLIPS_OUT]: "Ordered clips",
          },
        }
      : {}),
    // A wired source that cannot produce blocks the run on any of these, in
    // every app. The camera path is not here: its node always has a path.
    requiredInputs: inputs,
    undoableDataKeys: videoSequence
      ? [
          ...LLM_UNDOABLE_DATA_KEYS,
          "cardLayout",
          "sequencePairPrompts",
          "clipTake",
          "clipOverrides",
        ]
      : config.sequence
        ? [...LLM_UNDOABLE_DATA_KEYS, "cardLayout"]
        : config.modality === "audio"
          ? [
              ...LLM_UNDOABLE_DATA_KEYS,
              "audioTakeChoices",
              "sunoMusicStyle",
              "sunoSoundsDescription",
              "sunoMusicSettings",
              "sunoSoundsSettings",
            ]
          : LLM_UNDOABLE_DATA_KEYS,
    localDataKeys: ["media", "settingsOpen"],
    llmHistoryModality: config.modality,
    ...(config.onInspectSavedMedia ? { allowReaderInspection: true } : {}),
    ...(config.promptFragments === true
      ? { fragmentDataKeys: LLM_PROMPT_KEYS }
      : {}),
    component: BoundLlmNode,
  };
}
