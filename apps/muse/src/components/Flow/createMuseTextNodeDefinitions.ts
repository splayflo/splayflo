import {
  createLlmNodeDefinition,
  createTextEditorNodeDefinition,
  createTextEditorNodeState,
  createTextImportCandidateResolver,
  defaultModelForModality,
  fingerprintText,
  isRecord,
  type LlmNodeConfig,
} from "@splayflo/flow";
import { toast } from "@splayflo/uikit";
import { createMuseGenerateTextState } from "@splayflo/wire";
import {
  CAMERA_MOVE_TEXT_OUT_HANDLE,
  CAMERA_PATH_TEXT_OUT_HANDLE,
  CINEMATIC_STYLE_OUT_HANDLE,
  COMPOSE_DIRECTIONS_OUT_HANDLE,
  HANDLE_DATATYPES,
  LLM_DATA_HANDLE,
  LLM_MODEL_HANDLE,
  LLM_OUT_HANDLE,
  LLM_SYSTEM_HANDLE,
  LLM_USER_HANDLE,
  MERGE_OUT_HANDLE,
  TEXT_EDITOR_IMPORT_HANDLE,
  TEXT_EDITOR_OUT_HANDLE,
  VIEWER_OUT_HANDLE,
} from "./constants";
import { frameReference } from "./labeledReferences/frameReference";
import { labelFits } from "./labeledReferences/labelFits";
import { displayName } from "./labeledReferences/utils/displayName";
import { labelText } from "./labeledReferences/utils/labelText";
import { referenceSentences } from "./labeledReferences/utils/referenceSentences";
import { museFansOutSource } from "./llm/museFansOutSource";
import { museResolveCameraMoveTextImport } from "./llm/museResolveCameraMoveTextImport";
import { museResolveCameraTextImport } from "./llm/museResolveCameraTextImport";
import { museResolveComposeTextImport } from "./llm/museResolveComposeTextImport";
import { createMuseResolveSourceCollection } from "./llm/museResolveSourceCollection";
import { museResolveSourcePayload } from "./llm/museResolveSourcePayload";

/** The production Text Editor and Generate Text definitions, without session or transport imports. */
export function createMuseTextNodeDefinitions(
  ports: Pick<
    LlmNodeConfig<Record<string, unknown>, "llmText">,
    "generation" | "streamAdapter" | "resolveDatatype" | "onInspectSavedMedia"
  > & { allowReaderInspection?: boolean }
) {
  const isLlmTextSource = (sourceNode: { data: unknown }) =>
    isRecord(sourceNode.data) && sourceNode.data.kind === "llmText";
  const textEditor = {
    ...createTextEditorNodeDefinition({
      allowReaderInspection: ports.allowReaderInspection,
      handles: {
        input: TEXT_EDITOR_IMPORT_HANDLE,
        out: TEXT_EDITOR_OUT_HANDLE,
      },
      resolveCandidate: createTextImportCandidateResolver({
        llmOutHandle: LLM_OUT_HANDLE,
        textEditorOutHandle: TEXT_EDITOR_OUT_HANDLE,
        valueOutHandles: [
          MERGE_OUT_HANDLE,
          CINEMATIC_STYLE_OUT_HANDLE,
          VIEWER_OUT_HANDLE,
        ],
        textRevisionKey: fingerprintText,
        isLlmTextSource,
        extraBranches: {
          [CAMERA_PATH_TEXT_OUT_HANDLE]: ({ sourceNode }) =>
            museResolveCameraTextImport(sourceNode),
          [CAMERA_MOVE_TEXT_OUT_HANDLE]: ({ sourceNode }) =>
            museResolveCameraMoveTextImport(sourceNode),
          [COMPOSE_DIRECTIONS_OUT_HANDLE]: ({ sourceNode }) =>
            museResolveComposeTextImport(sourceNode),
        },
      }),
      stateCreator: createTextEditorNodeState,
    }),
    pickerGroup: "Sources",
  };
  const llmText = createLlmNodeDefinition({
    kind: "llmText",
    title: "Generate Text",
    pickerLabel: "Text",
    pickerGroup: "Generate",
    modality: "text",
    handles: {
      model: LLM_MODEL_HANDLE,
      input: LLM_DATA_HANDLE,
      system: LLM_SYSTEM_HANDLE,
      user: LLM_USER_HANDLE,
      out: LLM_OUT_HANDLE,
    },
    generation: ports.generation,
    streamAdapter: ports.streamAdapter,
    onInspectSavedMedia: ports.onInspectSavedMedia,
    resolveDatatype: ports.resolveDatatype,
    resolveSourcePayload: museResolveSourcePayload,
    handleDatatypes: HANDLE_DATATYPES,
    resolveSourceCollection: createMuseResolveSourceCollection(),
    fansOutSource: museFansOutSource,
    notify: toast.error,
    promptFragments: true,
    labeledReferences: {
      frame: frameReference,
      fits: labelFits,
      labelKey: labelText,
      displayName,
      sentences: referenceSentences,
    },
    stateCreator: () =>
      createMuseGenerateTextState(defaultModelForModality("text")),
  });
  return { textEditor, llmText };
}
