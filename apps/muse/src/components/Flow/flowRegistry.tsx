import {
  $modelCatalog,
  CHAT_SEQUENCE_OUT,
  createAudioSpeedNodeDefinition,
  createCameraMoveNodeDefinition,
  createCameraPathNodeDefinition,
  createCaptureFrameNodeDefinition,
  createChatNodeDefinition,
  createCoalesceNodeDefinition,
  createComposeNodeDefinition,
  createDatatypeConnectionValidator,
  createDepthLightNodeDefinition,
  createEditVideoNodeDefinition,
  createGroupNodeDefinition,
  createImageTransitionNodeDefinition,
  createImageUpscaleNodeDefinition,
  createLlmNodeDefinition,
  createMediaNodeDefinition,
  createMediaNodeState,
  createMergeNodeDefinition,
  createMergeVideoNodeDefinition,
  createModel3dNodeDefinition,
  createModelViewNodeDefinition,
  createNodeRegistry,
  createObject3dNodeDefinition,
  createPairNeighborsNodeDefinition,
  createParallaxSceneNodeDefinition,
  createReduceNodeDefinition,
  createReplaceNodeDefinition,
  createSegmentImageNodeDefinition,
  createSelectNodeDefinition,
  createVideoUpscaleNodeDefinition,
  createViewerNode,
  createViewerNodeDefinition,
  defaultModelForModality,
  type FlowStorage,
  findReplaceObjects,
  type GenerationNodeTransport,
  generativeOutDatatype,
  IMAGE_SEQUENCE_IN,
  isRecord,
  type LlmStreamAdapter,
  type MediaJobAdapter,
  type MediaRef,
  PAIR_IN,
  PAIR_OUT,
  readReduceSelectorKind,
  reduceSelectorArity,
  resolveOutputDatatype,
  SELECT_IN,
  SELECT_OUT,
  VIDEO_CLIPS_OUT,
  VIDEO_PAIRS_IN,
} from "@splayflo/flow";
import {
  isSunoAudioModelRef,
  SUNO_MUSIC_MODEL_REF,
} from "@splayflo/models/contracts/models/kie/sunoAudio";
import { llmMockEnabled, TRIM_IN, TRIM_OUT, toast } from "@splayflo/uikit";
import { museGenerationTransport } from "@/flowStorage/museStorage";
import { CINEMATIC_STYLE_DEFINITION } from "./cinematicStyle/definition";
import {
  AUDIO_SPEED_AUDIO,
  AUDIO_SPEED_VIDEO,
  CAMERA_MOVE_IMAGE_HANDLE,
  CAMERA_MOVE_TEXT_OUT_HANDLE,
  CAMERA_PATH_IMAGE_HANDLE,
  CAMERA_PATH_OUT_HANDLE,
  CAMERA_PATH_TEXT_OUT_HANDLE,
  CAPTURE_FRAME_IN,
  CAPTURE_FRAME_OUT,
  CHAT_CONTEXT_HANDLE,
  CHAT_INPUT_HANDLE,
  CINEMATIC_STYLE_IMAGE_HANDLE,
  CINEMATIC_STYLE_RETIRED_REFS_OUT_HANDLE,
  COALESCE_FALLBACK_HANDLE,
  COALESCE_OUT_HANDLE,
  COALESCE_PRIMARY_HANDLE,
  COMPOSE_CLEAN_OUT_HANDLE,
  COMPOSE_DIRECTIONS_OUT_HANDLE,
  COMPOSE_IN_HANDLE,
  COMPOSE_OUT_HANDLE,
  DEPTH_LIGHT_DEPTH_HANDLE,
  DEPTH_LIGHT_END_FRAME_HANDLE,
  DEPTH_LIGHT_OUT_HANDLE,
  DEPTH_LIGHT_PICTURE_HANDLE,
  DEPTH_LIGHT_START_FRAME_HANDLE,
  DEPTH_PREVIEW_DEPTH_HANDLE,
  DEPTH_PREVIEW_ORIGINAL_HANDLE,
  EDIT_VIDEO_IN_HANDLE,
  EDIT_VIDEO_OUT_HANDLE,
  HANDLE_DATATYPES,
  IMAGE_TRANSITION_END_FRAME_HANDLE,
  IMAGE_TRANSITION_IN_HANDLE,
  IMAGE_TRANSITION_OUT_HANDLE,
  IMAGE_TRANSITION_START_FRAME_HANDLE,
  IMAGE_UPSCALE_IN_HANDLE,
  IMAGE_UPSCALE_OUT_HANDLE,
  LLM_DATA_HANDLE,
  LLM_MODEL_HANDLE,
  LLM_OUT_HANDLE,
  LLM_SYSTEM_HANDLE,
  LLM_USER_HANDLE,
  MEDIA_AUDIO_OUT_HANDLE,
  MEDIA_IMAGE_OUT_HANDLE,
  MEDIA_VIDEO_OUT_HANDLE,
  MERGE_IN_HANDLE,
  MERGE_OUT_HANDLE,
  MERGE_VIDEO_IN_HANDLE,
  MERGE_VIDEO_OUT_HANDLE,
  MODEL_VIEW_IN_HANDLE,
  MODEL_VIEW_MODEL_OUT_HANDLE,
  MODEL_VIEW_OUT_HANDLE,
  MODEL3D_IN_HANDLE,
  MODEL3D_OUT_HANDLE,
  MODEL3D_PROMPT_HANDLE,
  OBJECT3D_MODEL_OUT_HANDLE,
  OBJECT3D_VIEW_OUT_HANDLE,
  PARALLAX_SCENE_DEPTH_HANDLE,
  PARALLAX_SCENE_END_FRAME_HANDLE,
  PARALLAX_SCENE_LAYERS_HANDLE,
  PARALLAX_SCENE_OBJECTS_HANDLE,
  PARALLAX_SCENE_OUT_HANDLE,
  PARALLAX_SCENE_START_FRAME_HANDLE,
  REDUCE_IN_HANDLE,
  REDUCE_OUT_HANDLE,
  REPLACE_IN_HANDLE,
  REPLACE_OUT_HANDLE,
  SEGMENT_IMAGE_CUTOUT,
  SEGMENT_IMAGE_IN,
  SEGMENT_IMAGE_MASK,
  TEXT_EDITOR_IMPORT_HANDLE,
  TEXT_EDITOR_OUT_HANDLE,
  VIDEO_UPSCALE_IN_HANDLE,
  VIDEO_UPSCALE_OUT_HANDLE,
  VIEWER_DATA_HANDLE,
  VIEWER_OUT_HANDLE,
  WEB_PAGE_DEPTH_HANDLE,
  WEB_PAGE_PICTURE_HANDLE,
} from "./constants";
import { createMuseTextNodeDefinitions } from "./createMuseTextNodeDefinitions";
import { DEPTH_PREVIEW_DEFINITION } from "./depthPreview/definition";
import { VideoTimeline } from "./editVideo/VideoTimeline";
import { frameReference } from "./labeledReferences/frameReference";
import { labelFits } from "./labeledReferences/labelFits";
import { displayName } from "./labeledReferences/utils/displayName";
import { labelText } from "./labeledReferences/utils/labelText";
import { referenceSentences } from "./labeledReferences/utils/referenceSentences";
import { museFansOutSource } from "./llm/museFansOutSource";
import { readMuseChatTurn } from "./llm/museLlmStreamAdapter";
import { createMuseResolveCollectionItemPayload } from "./llm/museResolveCollectionItemPayload";
import { createMuseResolveCollectionItemThumb } from "./llm/museResolveCollectionItemThumb";
import { createMuseResolveSourceCollection } from "./llm/museResolveSourceCollection";
import { museResolveSourcePayload } from "./llm/museResolveSourcePayload";
import { createMuseResolveViewerPayload } from "./llm/museResolveViewerPayload";
import {
  canSelectCollectionItem,
  museSelectCollectionItem,
} from "./llm/museSelectCollectionItem";
import { createMuseGenerativeAdapter } from "./media/museGenerativeAdapter";
import { joinVideos } from "./mergeVideo/joinVideos";
import { createReplaceCoalesceEntry } from "./replace/createReplaceCoalesceEntry";
import { prepareReplaceConnectionGraph } from "./replace/prepareReplaceConnectionGraph";
import {
  MUSE_TEXT_GROUP_EXCLUDED_HANDLES,
  MUSE_TEXT_INPUT_DATATYPES,
  MUSE_TEXT_SINGLE_INPUT_HANDLES,
} from "./textPromptConnectionRules";
import { TRIM_DEFINITION } from "./trim/definition";
import { readTrimResult } from "./trim/readTrimResult";
import { readVideoFrameRate } from "./videoUpscale/readVideoFrameRate";
import { WEB_PAGE_DEFINITION } from "./webPage/definition";

export { VIEWER_DATA_HANDLE } from "./constants";

const INPUT_DATATYPES: Record<string, readonly string[]> = {
  [REPLACE_IN_HANDLE]: ["image"],
  ...MUSE_TEXT_INPUT_DATATYPES,
  [LLM_DATA_HANDLE]: [
    ...MUSE_TEXT_INPUT_DATATYPES[LLM_DATA_HANDLE],
    "image-collection",
  ],
  [SELECT_IN]: ["image", "image-collection"],
  [PAIR_IN]: ["image-collection"],
  [COALESCE_PRIMARY_HANDLE]: ["markdown", "image", "audio", "video"],
  [COALESCE_FALLBACK_HANDLE]: ["markdown", "image", "audio", "video"],
  [VIEWER_DATA_HANDLE]: [
    "markdown",
    "image",
    "audio",
    "video",
    "image-collection",
    "video-collection",
  ],
  [MERGE_IN_HANDLE]: ["markdown"],
  [EDIT_VIDEO_IN_HANDLE]: ["video"],
  [AUDIO_SPEED_AUDIO]: ["audio"],
  [AUDIO_SPEED_VIDEO]: ["video"],
  [TRIM_IN]: ["audio", "video"],
  [CAPTURE_FRAME_IN]: ["video"],
  [MERGE_VIDEO_IN_HANDLE]: ["video", "video-collection"],
  [VIDEO_UPSCALE_IN_HANDLE]: ["video"],
  [IMAGE_UPSCALE_IN_HANDLE]: ["image"],
  [SEGMENT_IMAGE_IN]: ["image"],
  [MODEL3D_IN_HANDLE]: ["image"],
  [MODEL3D_PROMPT_HANDLE]: ["markdown"],
  [MODEL_VIEW_IN_HANDLE]: ["model3d"],
  [PARALLAX_SCENE_LAYERS_HANDLE]: ["image"],
  [PARALLAX_SCENE_OBJECTS_HANDLE]: ["image"],
  [PARALLAX_SCENE_DEPTH_HANDLE]: ["image"],
  [DEPTH_LIGHT_PICTURE_HANDLE]: ["image"],
  [DEPTH_LIGHT_DEPTH_HANDLE]: ["image"],
  [IMAGE_TRANSITION_IN_HANDLE]: ["image"],
  [COMPOSE_IN_HANDLE]: ["image"],
  [REDUCE_IN_HANDLE]: [
    "markdown",
    "image",
    "audio",
    "video",
    "image-collection",
    "video-collection",
  ],
  [CAMERA_PATH_IMAGE_HANDLE]: ["image"],
  [CAMERA_MOVE_IMAGE_HANDLE]: ["image"],
  [CINEMATIC_STYLE_IMAGE_HANDLE]: ["image"],
  [DEPTH_PREVIEW_ORIGINAL_HANDLE]: ["image"],
  [DEPTH_PREVIEW_DEPTH_HANDLE]: ["image"],
  [WEB_PAGE_PICTURE_HANDLE]: ["image"],
  [WEB_PAGE_DEPTH_HANDLE]: ["image"],
  [CHAT_INPUT_HANDLE]: ["markdown", "image"],
  [CHAT_CONTEXT_HANDLE]: ["markdown"],
};

const createGenerateState = (
  kind: "llmText" | "llmImage" | "llmVideo" | "llmAudio",
  helpText: string,
  modelRef: string
) => ({
  kind,
  name: "",
  nameCleared: false,
  helpText,
  modelRef,
  systemPrompt: "",
  userPrompt: "",
  settings: {},
  settingsOpen: false,
  ...(isSunoAudioModelRef(modelRef)
    ? { sunoMusicStyle: "", sunoSoundsDescription: "" }
    : {}),
  runId: 0,
  runCount: 1,
  media: null,
  jobIds: [],
});

const LLM_HANDLES = {
  model: LLM_MODEL_HANDLE,
  input: LLM_DATA_HANDLE,
  system: LLM_SYSTEM_HANDLE,
  user: LLM_USER_HANDLE,
  out: LLM_OUT_HANDLE,
};

const generativeAdapter = createMuseGenerativeAdapter(
  undefined,
  undefined,
  undefined,
  undefined,
  (personId) => museGenerationTransport.utilityProtocol(personId)
);
const SAVED_COPY_RUN_ERROR = "Reconnect to run nodes.";
const refuseSavedCopyRequest = async (): Promise<never> => {
  throw new Error(SAVED_COPY_RUN_ERROR);
};
const savedCopyAdapter = {
  streamText: async () => ({ ok: false, error: SAVED_COPY_RUN_ERROR }),
  jobs: {
    submit: refuseSavedCopyRequest,
    status: refuseSavedCopyRequest,
    result: refuseSavedCopyRequest,
    cancel: refuseSavedCopyRequest,
    changeMark: () => ({ job: 0, opens: 0 }),
    waitForChange: refuseSavedCopyRequest,
  },
} satisfies {
  streamText: LlmStreamAdapter;
  jobs: MediaJobAdapter;
};

const resolveLlmOutDatatype = (
  data: Record<string, unknown>
): string | undefined =>
  generativeOutDatatype(typeof data.kind === "string" ? data.kind : undefined);

/** Reduce, coalesce and the viewer's pass-through record the element
 *  datatype they materialized. */
const resolveMaterializedDatatype = (
  data: Record<string, unknown>
): string | undefined =>
  typeof data.datatype === "string" ? data.datatype : undefined;

/**
 * Output handles whose datatype follows the source node's own data. One map
 * feeds wire validation, wire colour and every resolver below, so they cannot
 * disagree about what a wire carries.
 */
const DYNAMIC_OUTPUT_DATATYPES: Readonly<
  Record<string, (data: Record<string, unknown>) => string | undefined>
> = {
  [LLM_OUT_HANDLE]: resolveLlmOutDatatype,
  [COALESCE_OUT_HANDLE]: resolveMaterializedDatatype,
  [REDUCE_OUT_HANDLE]: resolveMaterializedDatatype,
  [VIEWER_OUT_HANDLE]: resolveMaterializedDatatype,
  [TRIM_OUT]: (data) => readTrimResult(data)?.kind,
};

const OUTPUT_DATATYPES = {
  handleDatatypes: HANDLE_DATATYPES,
  dynamicOutputDatatypes: DYNAMIC_OUTPUT_DATATYPES,
};

const resolveSourceDatatype = (
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string
): string | undefined =>
  resolveOutputDatatype(OUTPUT_DATATYPES, sourceHandle, sourceNode.data);

export function isLlmTextSource(sourceNode: { data: unknown }): boolean {
  const sourceData = sourceNode.data;
  return isRecord(sourceData) && sourceData.kind === "llmText";
}

/**
 * Assembled once per app, never per catalog update: taking models as a
 * registry argument rebuilt React Flow's `nodeTypes` on each of the four
 * per-modality catalog responses, remounting every node on the canvas.
 * `media` is the app storage's, one per app, so the canvas route builds
 * this once; the viewer's resolvers read blobs through it.
 */
export function createMuseFlowRegistry({
  media,
  generation,
  localReader,
}: { media: FlowStorage["media"] } & (
  | {
      generation?: GenerationNodeTransport;
      localReader?: never;
    }
  | {
      generation?: never;
      localReader: { onInspectSavedMedia: (ref: MediaRef) => void };
    }
)) {
  const adapter = localReader ? savedCopyAdapter : generativeAdapter;
  const readerInspection = localReader !== undefined;
  const generativeMedia = { adapter: { jobs: adapter.jobs } };
  const resolveSourceCollection = createMuseResolveSourceCollection();
  const { textEditor, llmText } = createMuseTextNodeDefinitions({
    allowReaderInspection: readerInspection,
    generation,
    streamAdapter: adapter.streamText,
    resolveDatatype: resolveSourceDatatype,
    onInspectSavedMedia: localReader?.onInspectSavedMedia,
  });

  const collectionOutputs = new Set([
    SELECT_OUT,
    VIDEO_CLIPS_OUT,
    LLM_OUT_HANDLE,
    TEXT_EDITOR_OUT_HANDLE,
    REPLACE_OUT_HANDLE,
    IMAGE_UPSCALE_OUT_HANDLE,
    CAPTURE_FRAME_OUT,
    SEGMENT_IMAGE_MASK,
    SEGMENT_IMAGE_CUTOUT,
  ]);
  const dynamicCollectionOutputs = {
    [VIEWER_OUT_HANDLE]: (data: Record<string, unknown>) =>
      data.datatype === "image-collection" ||
      data.datatype === "video-collection",
    // Arity is the reduce node's own rule — call it, never restate it here.
    [REDUCE_OUT_HANDLE]: (data: Record<string, unknown>) =>
      reduceSelectorArity(readReduceSelectorKind(data.selector)) === "many",
  };
  const collectionRequiredInputs = new Set([REDUCE_IN_HANDLE]);

  const llmShared = {
    generation,
    pickerGroup: "Generate",
    handles: LLM_HANDLES,
    streamAdapter: adapter.streamText,
    onInspectSavedMedia: localReader?.onInspectSavedMedia,
    resolveSourcePayload: museResolveSourcePayload,
    resolveDatatype: resolveSourceDatatype,
    handleDatatypes: HANDLE_DATATYPES,
    resolveSourceCollection,
    fansOutSource: museFansOutSource,
    notify: toast.error,
    // Prompts are Yjs text inside the editor, markdown everywhere else.
    promptFragments: true,
    // The Labeled switch: references framed with their names at Run.
    labeledReferences: {
      frame: frameReference,
      fits: labelFits,
      labelKey: labelText,
      displayName,
      sentences: referenceSentences,
    },
  };

  // Built once: useLlmHistory's hydration depends on notify's identity.
  const videoUpscaleDefinition = createVideoUpscaleNodeDefinition({
    generation,
    inHandle: VIDEO_UPSCALE_IN_HANDLE,
    outHandle: VIDEO_UPSCALE_OUT_HANDLE,
    adapter: adapter.jobs,
    resolveSourcePayload: museResolveSourcePayload,
    readVideoFrameRate,
    notify: toast.error,
  });

  const imageUpscaleDefinition = createImageUpscaleNodeDefinition({
    adapter: adapter.jobs,
    resolveSourcePayload: museResolveSourcePayload,
    notify: toast.error,
  });

  const segmentImageDefinition = createSegmentImageNodeDefinition({
    generation,
    resolveSourcePayload: museResolveSourcePayload,
    notify: toast.error,
  });

  const replaceDefinition = createReplaceNodeDefinition({
    generation,
    inHandle: REPLACE_IN_HANDLE,
    outHandle: REPLACE_OUT_HANDLE,
    adapter: adapter.jobs,
    resolveSourcePayload: museResolveSourcePayload,
    notify: toast.error,
    findObjects: localReader
      ? refuseSavedCopyRequest
      : (source, signal) =>
          findReplaceObjects({
            source,
            signal,
            media,
            models: $modelCatalog.get().models,
            stream: adapter.streamText,
            mock: llmMockEnabled(),
            currentMock: llmMockEnabled,
          }),
  });

  const model3dDefinition = createModel3dNodeDefinition({
    generation,
    inHandle: MODEL3D_IN_HANDLE,
    outHandle: MODEL3D_OUT_HANDLE,
    adapter: adapter.jobs,
    resolveSourcePayload: museResolveSourcePayload,
    notify: toast.error,
  });

  const modelViewDefinition = createModelViewNodeDefinition({
    inHandle: MODEL_VIEW_IN_HANDLE,
    outHandle: MODEL_VIEW_OUT_HANDLE,
    passHandle: MODEL_VIEW_MODEL_OUT_HANDLE,
    resolveSourcePayload: museResolveSourcePayload,
  });

  const object3dDefinition = createObject3dNodeDefinition({
    modelOutHandle: OBJECT3D_MODEL_OUT_HANDLE,
    viewOutHandle: OBJECT3D_VIEW_OUT_HANDLE,
    notify: toast.error,
  });

  const coalesceDefinition = createCoalesceNodeDefinition({
    primaryHandle: COALESCE_PRIMARY_HANDLE,
    fallbackHandle: COALESCE_FALLBACK_HANDLE,
    outHandle: COALESCE_OUT_HANDLE,
    resolveSourcePayload: museResolveSourcePayload,
    resolveDatatype: resolveSourceDatatype,
    handleDatatypes: HANDLE_DATATYPES,
  });
  const coalesceEntry = createReplaceCoalesceEntry(
    coalesceDefinition.component
  );
  const prepareConnections = prepareReplaceConnectionGraph({
    replaceKind: replaceDefinition.kind,
    replaceIn: REPLACE_IN_HANDLE,
    replaceOut: REPLACE_OUT_HANDLE,
    coalesce: coalesceDefinition,
    primary: COALESCE_PRIMARY_HANDLE,
    fallback: COALESCE_FALLBACK_HANDLE,
    out: COALESCE_OUT_HANDLE,
    isImageSource: (node, handle) =>
      resolveSourceDatatype(node, handle) === "image",
  });
  const acceptsDatatype = createDatatypeConnectionValidator(
    HANDLE_DATATYPES,
    INPUT_DATATYPES,
    DYNAMIC_OUTPUT_DATATYPES,
    {
      collectionOutputs,
      dynamicCollectionOutputs,
      collectionRequiredInputs,
    }
  );
  return createNodeRegistry<Record<string, unknown>>({
    retiredNodeKinds: new Set(["proceduralMotion"]),
    prepareConnectionGraph: (graph, addedIds) => {
      const next = prepareConnections(graph, addedIds);
      const existing = new Set(graph.nodes.map((node) => node.id));
      for (const node of next.nodes) {
        if (
          !existing.has(node.id) &&
          node.data.kind === coalesceDefinition.kind
        ) {
          coalesceEntry.mark(node.id);
        }
      }
      return next;
    },
    definitions: [
      {
        ...createMediaNodeDefinition(
          {
            image: MEDIA_IMAGE_OUT_HANDLE,
            audio: MEDIA_AUDIO_OUT_HANDLE,
            video: MEDIA_VIDEO_OUT_HANDLE,
          },
          createMediaNodeState
        ),
        pickerGroup: "Sources",
      },
      {
        ...object3dDefinition,
        pickerGroup: "Sources",
      },
      llmText,
      createChatNodeDefinition({
        kind: "chat",
        title: "Chat",
        pickerGroup: "Generate",
        handles: {
          input: CHAT_INPUT_HANDLE,
          context: CHAT_CONTEXT_HANDLE,
          sequence: CHAT_SEQUENCE_OUT,
        },
        streamAdapter: adapter.streamText,
        readSharedTurn: localReader ? undefined : readMuseChatTurn,
        resolveSourcePayload: museResolveSourcePayload,
        resolveDatatype: resolveSourceDatatype,
        handleDatatypes: HANDLE_DATATYPES,
        notify: toast.error,
        promptFragments: true,
        textEditorKind: "textEditor",
      }),
      createLlmNodeDefinition({
        ...llmShared,
        kind: "llmImage",
        sequence: true,
        title: "Generate Image",
        pickerLabel: "Image",
        modality: "image",
        stateCreator: () =>
          createGenerateState(
            "llmImage",
            "Generate an image.",
            defaultModelForModality("image")
          ),
        media: generativeMedia,
      }),
      createLlmNodeDefinition({
        ...llmShared,
        kind: "llmVideo",
        sequence: true,
        title: "Generate Video",
        pickerLabel: "Video",
        modality: "video",
        handles: LLM_HANDLES,
        stateCreator: () =>
          createGenerateState(
            "llmVideo",
            "Generate a video.",
            defaultModelForModality("video")
          ),
        media: generativeMedia,
      }),
      {
        ...createLlmNodeDefinition({
          ...llmShared,
          kind: "llmAudio",
          title: "Generate Sound",
          pickerLabel: "Sound",
          modality: "audio",
          handles: LLM_HANDLES,
          stateCreator: () =>
            createGenerateState(
              "llmAudio",
              "Generate a sound effect.",
              defaultModelForModality("audio")
            ),
          media: generativeMedia,
        }),
        pickerPresets: [
          {
            label: "Music",
            modelRef: SUNO_MUSIC_MODEL_REF,
            createState: () =>
              createGenerateState(
                "llmAudio",
                "Generate a music cue or song.",
                SUNO_MUSIC_MODEL_REF
              ),
          },
        ],
      },
      {
        ...replaceDefinition,
        pickerGroup: "Generate",
      },
      {
        ...videoUpscaleDefinition,
        pickerGroup: "Generate",
      },
      {
        ...imageUpscaleDefinition,
        pickerGroup: "Generate",
      },
      {
        ...segmentImageDefinition,
        pickerGroup: "Generate",
      },
      {
        ...model3dDefinition,
        pickerGroup: "Generate",
      },
      {
        ...coalesceDefinition,
        component: coalesceEntry.component,
        pickerGroup: "Combine",
        // The stored Image seeds the loop; generated/Replace outputs keep
        // the first compatible input (Primary) for later iterations.
        wiresFromDrag: ({ from }) =>
          from.handle === MEDIA_IMAGE_OUT_HANDLE
            ? [
                {
                  source: from.nodeId,
                  sourceHandle: from.handle,
                  targetHandle: COALESCE_FALLBACK_HANDLE,
                },
              ]
            : [],
      },
      {
        ...createMergeNodeDefinition({
          inHandle: MERGE_IN_HANDLE,
          outHandle: MERGE_OUT_HANDLE,
          resolveSourcePayload: museResolveSourcePayload,
          resolveDatatype: resolveSourceDatatype,
          handleDatatypes: HANDLE_DATATYPES,
        }),
        pickerGroup: "Combine",
      },
      {
        ...createMergeVideoNodeDefinition({
          inHandle: MERGE_VIDEO_IN_HANDLE,
          outHandle: MERGE_VIDEO_OUT_HANDLE,
          joinVideos,
          resolveSourcePayload: museResolveSourcePayload,
          resolveDatatype: resolveSourceDatatype,
          handleDatatypes: HANDLE_DATATYPES,
        }),
        pickerGroup: "Combine",
      },
      {
        ...createEditVideoNodeDefinition({
          inHandle: EDIT_VIDEO_IN_HANDLE,
          outHandle: EDIT_VIDEO_OUT_HANDLE,
          joinVideos,
          Timeline: VideoTimeline,
          resolveSourcePayload: museResolveSourcePayload,
          resolveDatatype: resolveSourceDatatype,
          handleDatatypes: HANDLE_DATATYPES,
        }),
        allowReaderInspection: !readerInspection,
        pickerGroup: "Combine",
      },
      {
        ...createParallaxSceneNodeDefinition({
          layersHandle: PARALLAX_SCENE_LAYERS_HANDLE,
          objectsHandle: PARALLAX_SCENE_OBJECTS_HANDLE,
          depthHandle: PARALLAX_SCENE_DEPTH_HANDLE,
          outHandle: PARALLAX_SCENE_OUT_HANDLE,
          startFrameHandle: PARALLAX_SCENE_START_FRAME_HANDLE,
          endFrameHandle: PARALLAX_SCENE_END_FRAME_HANDLE,
          resolveSourcePayload: museResolveSourcePayload,
          resolveDatatype: resolveSourceDatatype,
          handleDatatypes: HANDLE_DATATYPES,
        }),
        pickerGroup: "Combine",
      },
      {
        ...createDepthLightNodeDefinition({
          pictureHandle: DEPTH_LIGHT_PICTURE_HANDLE,
          depthHandle: DEPTH_LIGHT_DEPTH_HANDLE,
          outHandle: DEPTH_LIGHT_OUT_HANDLE,
          startFrameHandle: DEPTH_LIGHT_START_FRAME_HANDLE,
          endFrameHandle: DEPTH_LIGHT_END_FRAME_HANDLE,
          resolveSourcePayload: museResolveSourcePayload,
          resolveDatatype: resolveSourceDatatype,
          handleDatatypes: HANDLE_DATATYPES,
        }),
        pickerGroup: "Combine",
      },
      {
        ...createImageTransitionNodeDefinition({
          inHandle: IMAGE_TRANSITION_IN_HANDLE,
          outHandle: IMAGE_TRANSITION_OUT_HANDLE,
          startFrameHandle: IMAGE_TRANSITION_START_FRAME_HANDLE,
          endFrameHandle: IMAGE_TRANSITION_END_FRAME_HANDLE,
          resolveSourcePayload: museResolveSourcePayload,
          resolveDatatype: resolveSourceDatatype,
          handleDatatypes: HANDLE_DATATYPES,
        }),
        pickerGroup: "Combine",
      },
      {
        ...createComposeNodeDefinition({
          inHandle: COMPOSE_IN_HANDLE,
          outHandle: COMPOSE_OUT_HANDLE,
          cleanOutHandle: COMPOSE_CLEAN_OUT_HANDLE,
          directionsOutHandle: COMPOSE_DIRECTIONS_OUT_HANDLE,
          resolveSourcePayload: museResolveSourcePayload,
          resolveDatatype: resolveSourceDatatype,
          handleDatatypes: HANDLE_DATATYPES,
        }),
        pickerGroup: "Combine",
      },
      {
        ...createAudioSpeedNodeDefinition(museResolveSourcePayload),
        pickerGroup: "Combine",
      },
      TRIM_DEFINITION,
      createCaptureFrameNodeDefinition({
        resolveSourcePayload: museResolveSourcePayload,
        notify: toast.error,
        onInspectSavedMedia: localReader?.onInspectSavedMedia,
      }),
      {
        ...createReduceNodeDefinition({
          inHandle: REDUCE_IN_HANDLE,
          outHandle: REDUCE_OUT_HANDLE,
          resolveSourceCollection,
        }),
        pickerGroup: "Combine",
      },
      {
        ...createSelectNodeDefinition({ resolveSourceCollection }),
        pickerGroup: "Combine",
      },
      {
        ...createPairNeighborsNodeDefinition({ resolveSourceCollection }),
        pickerGroup: "Combine",
      },
      {
        ...createCameraPathNodeDefinition({
          outHandle: CAMERA_PATH_OUT_HANDLE,
          textOutHandle: CAMERA_PATH_TEXT_OUT_HANDLE,
          imageHandle: CAMERA_PATH_IMAGE_HANDLE,
          resolveSourcePayload: museResolveSourcePayload,
        }),
        pickerGroup: "Sources",
      },
      {
        ...createCameraMoveNodeDefinition({
          textOutHandle: CAMERA_MOVE_TEXT_OUT_HANDLE,
          imageHandle: CAMERA_MOVE_IMAGE_HANDLE,
          resolveSourcePayload: museResolveSourcePayload,
        }),
        pickerGroup: "Sources",
      },
      CINEMATIC_STYLE_DEFINITION,
      textEditor,
      {
        ...createViewerNodeDefinition(
          VIEWER_DATA_HANDLE,
          () => ({
            kind: "viewer",
            name: "",
            nameCleared: false,
            helpText: "Renders the wired output.",
            mode: "cursor",
          }),
          VIEWER_OUT_HANDLE
        ),
        allowReaderInspection: readerInspection,
        component: createViewerNode({
          allowReaderInspection: readerInspection,
          viewerDataHandle: VIEWER_DATA_HANDLE,
          handleDatatypes: HANDLE_DATATYPES,
          resolvePayload: createMuseResolveViewerPayload(media.get),
          resolveDatatype: resolveSourceDatatype,
          collectionItemDatatypes: {
            "image-collection": "image",
            "video-collection": "video",
          },
          resolveCollection: resolveSourceCollection,
          resolveComparisonOrigin: readerInspection
            ? undefined
            : resolveReplaceComparisonOrigin,
          resolveCollectionItemPayload: createMuseResolveCollectionItemPayload(
            media.get,
            undefined,
            !readerInspection
          ),
          ...(readerInspection
            ? {}
            : {
                resolveCollectionItemThumb:
                  createMuseResolveCollectionItemThumb(media.get),
                canSelectCollectionItem,
                selectCollectionItem: museSelectCollectionItem,
              }),
          passThrough: {
            outHandle: VIEWER_OUT_HANDLE,
            resolveSourcePayload: museResolveSourcePayload,
          },
        }),
        pickerGroup: "Output",
      },
      {
        ...modelViewDefinition,
        pickerGroup: "Output",
      },
      DEPTH_PREVIEW_DEFINITION,
      WEB_PAGE_DEFINITION,
      createGroupNodeDefinition(),
    ],
    isValidConnection: (
      sourceKind,
      sourceHandle,
      targetKind,
      targetHandle,
      context
    ) =>
      sourceHandle === CHAT_SEQUENCE_OUT
        ? targetKind === "llmImage" && targetHandle === LLM_DATA_HANDLE
        : sourceHandle === PAIR_OUT
          ? targetKind === "llmVideo" && targetHandle === LLM_DATA_HANDLE
          : acceptsDatatype(
              sourceKind,
              sourceHandle,
              targetKind,
              targetHandle,
              context
            ),
    handleDatatypes: { ...HANDLE_DATATYPES },
    dynamicOutputDatatypes: DYNAMIC_OUTPUT_DATATYPES,
    singleInputHandles: new Set([
      SELECT_IN,
      PAIR_IN,
      ...MUSE_TEXT_SINGLE_INPUT_HANDLES,
      COALESCE_PRIMARY_HANDLE,
      COALESCE_FALLBACK_HANDLE,
      VIEWER_DATA_HANDLE,
      VIDEO_UPSCALE_IN_HANDLE,
      AUDIO_SPEED_AUDIO,
      AUDIO_SPEED_VIDEO,
      TRIM_IN,
      CAPTURE_FRAME_IN,
      IMAGE_UPSCALE_IN_HANDLE,
      SEGMENT_IMAGE_IN,
      MODEL3D_IN_HANDLE,
      MODEL3D_PROMPT_HANDLE,
      MODEL_VIEW_IN_HANDLE,
      REDUCE_IN_HANDLE,
      CAMERA_PATH_IMAGE_HANDLE,
      CAMERA_MOVE_IMAGE_HANDLE,
      CINEMATIC_STYLE_IMAGE_HANDLE,
      DEPTH_PREVIEW_ORIGINAL_HANDLE,
      DEPTH_PREVIEW_DEPTH_HANDLE,
      PARALLAX_SCENE_DEPTH_HANDLE,
      DEPTH_LIGHT_PICTURE_HANDLE,
      DEPTH_LIGHT_DEPTH_HANDLE,
      WEB_PAGE_PICTURE_HANDLE,
      WEB_PAGE_DEPTH_HANDLE,
      CHAT_CONTEXT_HANDLE,
    ]),
    // A generator's data socket routes every kind it takes, prompt text
    // included, so a group wires everything there.
    // Compose's three outputs are usually wanted together in a generator.
    groupAllOutputs: { compose: new Set([LLM_DATA_HANDLE]) },
    groupExcludedHandles: new Set([
      ...MUSE_TEXT_GROUP_EXCLUDED_HANDLES,
      MODEL3D_PROMPT_HANDLE,
      PARALLAX_SCENE_DEPTH_HANDLE,
      DEPTH_LIGHT_DEPTH_HANDLE,
      WEB_PAGE_DEPTH_HANDLE,
      CHAT_CONTEXT_HANDLE,
    ]),
    collectionOutputs,
    dynamicCollectionOutputs,
    collectionRequiredInputs,
    targetHandleAliases: {
      [IMAGE_SEQUENCE_IN]: LLM_DATA_HANDLE,
      [VIDEO_PAIRS_IN]: LLM_DATA_HANDLE,
      [LLM_USER_HANDLE]: { [CHAT_SEQUENCE_OUT]: LLM_DATA_HANDLE },
      "text-editor-seed": TEXT_EDITOR_IMPORT_HANDLE,
    },
    removedSourceHandles: new Set([CINEMATIC_STYLE_RETIRED_REFS_OUT_HANDLE]),
    ...(readerInspection
      ? {}
      : {
          mediaImportKind: "media",
          textImportKind: "textEditor",
          modelImportKind: "object3d",
        }),
  });
}

import { resolveReplaceComparisonOrigin } from "./replace/resolveReplaceComparisonOrigin";
