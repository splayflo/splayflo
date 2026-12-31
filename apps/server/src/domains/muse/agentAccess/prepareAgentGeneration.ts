import {
  buildInputInventory,
  collectReferenceInputs,
  graphSequenceChildren,
  graphSequenceRows,
  kieReferenceName,
  type PreparedCard,
  pairInventory,
  planAudioSettings,
  prepareSpecializedCard,
  resolveReferencePrompt,
  type SequenceAction,
  type SequenceRow,
  type VideoSourceValue,
} from "@splayflo/flow/headless";
import type { NodeIncarnation } from "@splayflo/sync";

type PreparedFreeze = Extract<PreparedCard, { kind: "ready" }>["frozen"];

import {
  contractNodeKind,
  MODEL_HOST_IDS,
  parseModelRef,
  resolveOperation,
} from "@splayflo/models";
import { SAM_3D_OBJECTS_CONTRACT } from "@splayflo/models/contracts/models/fal/sam3dObjects";
import type {
  ContractRegistry,
  InputIntent,
  InventoryConnection,
  ResolvedSetting,
} from "@splayflo/models/contracts/types";
import { sharedCanvasRevision } from "@splayflo/sync";
import {
  freezeOperationSubmit,
  type GenerationInputRef,
  type GenerationPut,
  LLM_DATA_HANDLE,
  LLM_MODEL_HANDLE,
  LLM_SYSTEM_HANDLE,
  LLM_USER_HANDLE,
} from "@splayflo/wire";
import { isRecord } from "@/types/typeguards";
import { agentAvailabilityNotice } from "./agentAvailabilityNotice";
import { createAgentOutputs } from "./agentOutput";
import { agentSelectChoices } from "./agentSelectChoices";
import { unavailable } from "./createAgentToolContext";
import {
  dataOf,
  identityOf,
  nodesOf,
  readAgentWires,
  wiresOf,
} from "./graph/graphState";
import { inspectAgentGraph } from "./graph/inspectAgentGraph";
import { readAgentVideoInput } from "./readAgentVideoInput";
import type { AgentCanvasRead } from "./types";
import { unresolvedVideoReference } from "./unresolvedVideoReference";

const refusal = (code: string, message: string) => ({
  kind: "refused" as const,
  code,
  message,
});
function readIntent(value: unknown): InputIntent | null {
  if (!isRecord(value) || value.llmInputIntent === undefined) {
    return { kind: "automatic" };
  }
  const field = value.llmInputIntent;
  if (!isRecord(field) || field.version !== 1 || !isRecord(field.intent)) {
    return null;
  }
  const { kind, role } = field.intent;
  if (kind === "automatic" || kind === "excluded") {
    return { kind };
  }
  if (
    kind === "explicit" &&
    (role === "sourceImage" ||
      role === "references" ||
      role === "firstFrame" ||
      role === "lastFrame" ||
      role === "sourceVideo" ||
      role === "referenceVideos" ||
      role === "messageImages" ||
      role === "prompt" ||
      role === "context" ||
      role === "keyframes" ||
      role === "cameraPath")
  ) {
    return { kind, role };
  }
  return null;
}
export function prepareAgentGeneration(
  context: AgentCanvasRead,
  nodeId: string,
  registry: ContractRegistry,
  mock: boolean,
  batchId: string,
  sequenceAction?: SequenceAction
) {
  const { doc } = context.graph;
  const map = nodesOf(doc).get(nodeId);
  const identity = identityOf(nodeId, map);
  const data = map && dataOf(map);
  const type = map?.get("type");
  if ((type === "videoUpscale" || type === "model3d") && data && identity) {
    const model = data.get("modelRef");
    const projection =
      typeof model === "string"
        ? registry.lookupApprovedModel(model)
        : undefined;
    const inputs = readAgentWires(doc).filter((e) => e.target === nodeId);
    const targetHandle = type === "model3d" ? "model3d-in" : "video-upscale-in";
    const wire = inputs.find((edge) => edge.targetHandle === targetHandle);
    const prompt =
      type === "model3d"
        ? inputs.find((edge) => edge.targetHandle === "model3d-prompt")
        : undefined;
    if (!projection && typeof model === "string") {
      return {
        ...unavailable(),
        code: "invalid_input",
        ...agentAvailabilityNotice("model-unavailable", model),
      };
    }
    if (!(projection && wire) || inputs.length !== (prompt ? 2 : 1)) {
      return refusal("invalid_input", "Choose a model and connect one source.");
    }
    const readOutput = createAgentOutputs(context);
    const source = readOutput(wire.source, wire.sourceHandle);
    const fields = data.toJSON();
    // A model switch keeps the socket connected, but only SAM uses it.
    if (prompt && model === SAM_3D_OBJECTS_CONTRACT.modelRef) {
      const value = readOutput(prompt.source, prompt.sourceHandle);
      const object = value?.kind === "text" ? value.text.trim() : "";
      if (!object) {
        return refusal(
          "prompt_unavailable",
          "Connect a nonblank text prompt to What to cut out."
        );
      }
      const settings = fields.settings;
      fields.settings = { ...(isRecord(settings) ? settings : {}), object };
    }
    const result = prepareSpecializedCard(
      type,
      fields,
      source && source.kind !== "text" ? source : null,
      projection,
      mock
    );
    if (result.kind === "refused") {
      return result;
    }
    const frozen = result.frozen;
    if (
      result.generateSeed &&
      !frozen.manifest.settings.some((s) => s.key === "seed")
    ) {
      frozen.manifest = {
        ...frozen.manifest,
        settings: [
          ...frozen.manifest.settings,
          {
            key: "seed",
            origin: "generated",
            value: Math.floor(Number.parseInt(batchId.slice(0, 8), 16) / 2),
          },
        ],
      };
    }
    return ready(
      context,
      nodeId,
      identity.incarnation,
      type === "model3d" ? "model" : "video",
      frozen,
      1,
      batchId
    );
  }
  const upscale = type === "imageUpscale";
  const modality =
    type === "llmImage" || upscale
      ? "image"
      : type === "llmText"
        ? "text"
        : type === "llmVideo"
          ? "video"
          : type === "llmAudio"
            ? "audio"
            : null;
  if (!(data && identity && modality)) {
    return refusal(
      "unsupported_node",
      "Select a Generate Text, Image, Video or Sound card."
    );
  }
  if (data.get("labeledReferences") === true) {
    return refusal(
      "requires_editor",
      "Render labeled or sequence inputs in the editor."
    );
  }
  const wires = readAgentWires(doc);
  const inputs = wires.filter((e) => e.target === nodeId);
  const readOutput = createAgentOutputs(context);
  const modelWires = inputs.filter((e) => e.targetHandle === LLM_MODEL_HANDLE);
  if (modelWires.length > 1) {
    return refusal(
      "invalid_input",
      "Resolve the competing model wires in Muse."
    );
  }
  const [modelWire] = modelWires;
  const driven = modelWire
    ? readOutput(modelWire.source, modelWire.sourceHandle)
    : null;
  const modelRef = modelWire
    ? driven?.kind === "text"
      ? driven.text.trim()
      : null
    : (data.get("modelRef") ?? data.get("model"));
  if (typeof modelRef !== "string") {
    return refusal("missing_model", "Choose a model first.");
  }
  if (upscale && contractNodeKind(modelRef) !== "imageUpscale") {
    return {
      ...unavailable(),
      code: "invalid_model",
      ...agentAvailabilityNotice("model-unavailable", modelRef),
    };
  }
  const details = inspectAgentGraph({
    readOutput,
    doc,
    extended: true,
    focus: new Set([nodeId]),
    readTextHistory: (id) => context.tx.readHistory("text", id),
  }).details[0];
  const prompt = (field: string) =>
    details?.prompts.find((p) => p.field === field)?.effective;
  const user = upscale ? { markdown: "" } : prompt("user");
  const system = upscale ? { markdown: "" } : prompt("context");
  if (!(user && "markdown" in user && system && "markdown" in system)) {
    return refusal(
      "prompt_unavailable",
      "Resolve the prompt inputs before running."
    );
  }
  if (
    upscale &&
    (inputs.length !== 1 || inputs[0]?.targetHandle !== "image-upscale-in")
  ) {
    return refusal(
      "invalid_input",
      "Connect one source image to the upscaler."
    );
  }
  const connections: InventoryConnection[] = [];
  const sources: VideoSourceValue[] = [];
  const images = new Map<string, GenerationInputRef>();
  const videos = new Map<string, GenerationInputRef>();
  const sequenceHandle =
    type === "llmImage"
      ? "chat-sequence-out"
      : type === "llmVideo"
        ? "pair-neighbors-out"
        : undefined;
  const seqWires = inputs.filter(
    (e) =>
      e.targetHandle === LLM_DATA_HANDLE &&
      e.sourceHandle === sequenceHandle &&
      readIntent(wiresOf(doc).get(e.id)?.toJSON().data)?.kind !== "excluded"
  );
  const hasOverride =
    type === "llmImage" &&
    (user.markdown.trim() !== "" ||
      inputs.some((e) => e.targetHandle === LLM_USER_HANDLE));
  const [seqWire] = seqWires;
  if (!hasOverride && seqWires.length > 1) {
    return refusal("invalid_sequence", "Connect one sequence at a time.");
  }
  for (const edge of inputs) {
    if (
      edge.targetHandle === LLM_MODEL_HANDLE ||
      seqWires.includes(edge) ||
      edge.targetHandle === LLM_SYSTEM_HANDLE ||
      edge.targetHandle === LLM_USER_HANDLE
    ) {
      continue;
    }
    if (
      edge.targetHandle !== LLM_DATA_HANDLE &&
      !(upscale && edge.targetHandle === "image-upscale-in")
    ) {
      return refusal(
        "unsupported_input",
        "Resolve the connected socket in Muse."
      );
    }
    const wireData = wiresOf(doc).get(edge.id)?.toJSON().data;
    const intent = readIntent(wireData);
    if (!intent) {
      return refusal("invalid_input", "Unknown input role.");
    }
    if (intent.kind === "excluded") {
      continue;
    }
    if (modality === "video") {
      const items = readAgentVideoInput(
        context,
        edge,
        wires,
        readOutput,
        sources.length + 1
      );
      if (!items.length) {
        return refusal(
          "input_unavailable",
          "Resolve the connected video input in Muse."
        );
      }
      sources.push(...items);
      continue;
    }
    const resolved = readOutput(edge.source, edge.sourceHandle);
    const inputKey = upscale ? "source" : edge.id;
    const valueKey = `${inputKey}:0`;
    const media = resolved;
    if (media && upscale && media.kind !== "image") {
      return refusal(
        "invalid_input",
        "Connect the socket carrying the selected file."
      );
    }
    if (media && (media.kind === "image" || media.kind === "video")) {
      const datatype = media.kind;
      (datatype === "image" ? images : videos).set(valueKey, media);
      const facts = {
        mime: media.mime,
        bytes: media.size,
        width: media.width,
        height: media.height,
      };
      connections.push({
        inputKey,
        intent,
        datatype,
        shape: "scalar",
        materialization: "resolved",
        values: [
          {
            valueKey,
            datatype,
            ...(media.kind === "image"
              ? { imageFacts: facts }
              : { videoFacts: { ...facts, durationMs: media.durationMs } }),
          },
        ],
      });
    } else if (resolved?.kind === "text") {
      connections.push({
        inputKey,
        intent,
        datatype: "text",
        shape: "scalar",
        materialization: "resolved",
        values: [{ valueKey, datatype: "text", text: resolved.text }],
      });
    } else {
      return refusal(
        "input_unavailable",
        "This source needs an editor render or a retained result."
      );
    }
  }
  const model = registry.lookupApprovedModel(modelRef);
  const upscaleSettings = upscale
    ? model?.operations.find(({ operationId }) => operationId === "upscale")
        ?.settings
    : undefined;
  const raw = data.get("settings");
  const scoped = upscale ? raw : isRecord(raw) ? raw[modality] : null;
  const settings: ResolvedSetting[] = [];
  const intent = data.get("settingIntent");
  const keys =
    isRecord(intent) && isRecord(intent.explicitKeys)
      ? intent.explicitKeys[modality]
      : null;
  if (isRecord(scoped)) {
    for (const [key, value] of Object.entries(scoped)) {
      if (upscale && !Object.hasOwn(upscaleSettings ?? {}, key)) {
        return refusal(
          "invalid_settings",
          "Reset the unsupported upscale setting."
        );
      }
      if (Array.isArray(keys) && !keys.includes(key)) {
        continue;
      }
      if (
        typeof value === "number" ||
        typeof value === "string" ||
        typeof value === "boolean"
      ) {
        settings.push({ key, value, origin: "explicit" });
      }
    }
  }
  const audio =
    modality === "audio" && model
      ? planAudioSettings(
          model,
          data.toJSON(),
          user.markdown,
          inputs.some((e) => e.targetHandle === LLM_USER_HANDLE)
        )
      : null;
  if (audio?.issues.length) {
    return refusal("invalid_settings", audio.issues.join(" "));
  }
  const userText = audio?.prompt ?? user.markdown;
  const baseInventory =
    modality === "video"
      ? buildInputInventory(
          sources,
          inputs.map((edge) => ({
            id: edge.id,
            data: wiresOf(doc).get(edge.id)?.toJSON().data,
          })),
          false,
          Boolean(
            model?.selectionPolicy.outputs.find(
              (output) => output.modality === "video"
            )?.keyframesOperationId
          )
        )
      : { connections, images, videos };
  const freeze = (prompt: string, row?: SequenceRow) => {
    const inventory = pairInventory(
      baseInventory,
      row?.kind === "pair" ? row : undefined
    );
    const resolveWith = (userPrompt: string) =>
      resolveOperation(registry, {
        modelRef,
        outputModality: modality,
        user: userPrompt,
        context: system.markdown,
        connections: inventory.connections,
        settings: audio?.settings ?? settings,
      });
    const draft = resolveWith(prompt);
    let providerPrompt = prompt;
    if (
      modality === "video" &&
      !inputs.some((edge) => edge.targetHandle === LLM_USER_HANDLE)
    ) {
      const strategy = model?.operations.find(
        (op) => op.operationId === draft.operationId
      )?.strategy.id;
      const named = strategy === "reference-images";
      const references =
        named || strategy === "reference-video"
          ? collectReferenceInputs(sources, inputs, inventory, named)
          : [];
      const resolved = resolveReferencePrompt(
        prompt,
        references,
        draft.assignments,
        undefined,
        named,
        parseModelRef(modelRef)?.host === MODEL_HOST_IDS.kie
          ? kieReferenceName
          : undefined
      );
      if (resolved.missing) {
        return refusal(
          "missing_reference",
          `Reconnect, replace, or remove @${resolved.missing.name} in User.`
        );
      }
      providerPrompt = resolved.text;
    }
    const plan =
      providerPrompt === prompt ? draft : resolveWith(providerPrompt);
    if (plan.state !== "ready") {
      return {
        ...refusal(
          plan.state,
          "Muse could not resolve the inputs and settings."
        ),
        ...(model
          ? {}
          : agentAvailabilityNotice("model-unavailable", modelRef)),
        issues: plan.issues,
      };
    }
    if (
      row?.kind === "pair" &&
      !["firstFrame", "lastFrame"].every((role) =>
        plan.assignments.some(
          (a) => a.connectionKey === `pair:${role}` && a.role === role
        )
      )
    ) {
      return refusal(
        "invalid_sequence",
        "Choose a video model that accepts a first frame and a last frame."
      );
    }
    const value = freezeOperationSubmit(plan, inventory, mock, {
      outputModality: modality,
      user: providerPrompt,
      context: system.markdown,
    });
    const missing = unresolvedVideoReference(value.manifest);
    if (missing !== undefined) {
      return refusal(
        "missing_reference",
        `Resolve @${missing} before running this video.`
      );
    }
    return { kind: "frozen" as const, value };
  };
  const count = data.get("runCount") ?? 1;
  if (
    typeof count !== "number" ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 8
  ) {
    return refusal(
      "invalid_run_count",
      "Set the run count from one through eight."
    );
  }
  if (seqWire && !hasOverride) {
    const src = nodesOf(doc).get(seqWire.source),
      fields = src && dataOf(src);
    const kind = src?.get("type");
    if (!fields || (kind !== "chat" && kind !== "pairNeighbors")) {
      return refusal("invalid_sequence", "The source is unavailable.");
    }
    const chatHistory =
      kind === "chat" ? context.tx.readHistory("chat", seqWire.source) : null;
    const rows = graphSequenceRows({
      kind,
      source: seqWire.source,
      node: nodeId,
      mode: fields.get("mode"),
      overrides: data.get("sequencePairPrompts"),
      history: chatHistory?.kind === "present" ? chatHistory.record : null,
      images:
        kind === "pairNeighbors"
          ? agentSelectChoices(
              context,
              seqWire.source,
              "pair-neighbors-in"
            ).map((p) => p.item)
          : [],
    });
    if (rows.error) {
      return refusal("invalid_sequence", rows.error);
    }
    const h = context.tx.readHistory("llm", nodeId);
    if (h.kind !== "absent" && h.kind !== "present") {
      return refusal(
        "history_unavailable",
        "The sequence History is unavailable."
      );
    }
    const jobs = graphSequenceChildren(
      rows.rows,
      count,
      h.kind === "present" ? h.record : null,
      (row) => {
        const out = freeze(row.prompt ?? userText, row);
        return out.kind === "frozen" ? out.value : out.message;
      },
      sequenceAction
    );
    if (!jobs.ok) {
      return refusal("invalid_sequence", jobs.error);
    }
    const [first] = jobs.children;
    if (!first) {
      return refusal(
        "nothing_missing",
        "Every requested row already has its takes."
      );
    }
    const batch = ready(
      context,
      nodeId,
      identity.incarnation,
      modality,
      first.frozen,
      1,
      batchId
    );
    const children = jobs.children.map(({ frozen, sequence }, launchIndex) => {
      const part = ready(
        context,
        nodeId,
        identity.incarnation,
        modality,
        frozen,
        1,
        batchId
      ).command.children[0];
      if (!part) {
        throw new Error("Missing prepared sequence row");
      }
      return { ...part, launchIndex, gen: { ...part.gen, sequence } };
    });
    return {
      ...batch,
      count: children.length,
      revision: sharedCanvasRevision([
        batch.revision,
        jobs.children,
        sequenceAction ?? null,
      ]),
      command: { ...batch.command, children },
    };
  }
  if (sequenceAction) {
    return refusal(
      "invalid_sequence",
      "A row action requires a connected sequence."
    );
  }
  const out = freeze(userText);
  return out.kind === "frozen"
    ? ready(
        context,
        nodeId,
        identity.incarnation,
        modality,
        out.value,
        count,
        batchId
      )
    : out;
}

function ready(
  context: AgentCanvasRead,
  nodeId: string,
  incarnation: NodeIncarnation,
  modality: GenerationPut["kind"],
  frozen: PreparedFreeze,
  count: number,
  batchId: string
) {
  const modelRef = frozen.manifest.modelRef;
  const target = {
    canvasId: context.canvas.canvasId,
    nodeId,
    incarnation,
    kind: modality,
  } satisfies Pick<
    GenerationPut,
    "canvasId" | "nodeId" | "incarnation" | "kind"
  >;
  const assetMap = Object.fromEntries(
    frozen.assets.map((a) => [a.fileIndex, a.ref.assetId])
  );
  const command: GenerationPut = {
    ...target,
    version: 1,
    batchId,
    firstAttemptStoreId: context.canvas.storeId,
    startedAt: Date.now(),
    timeZone: "UTC",
    children: Array.from({ length: count }, (_, launchIndex) => ({
      launchIndex,
      runId:
        { model: "mj_", image: "ij_", text: "tj_", video: "vj_", audio: "aj_" }[
          modality
        ] + crypto.randomUUID(),
      assets: assetMap,
      originals: [],
      requirements: {},
      submission: frozen.manifest,
      gen: {
        modality,
        modelRef,
        modelName: modelRef,
        operation: frozen.manifest.operationId,
        settings: Object.fromEntries(
          frozen.manifest.settings.map((s) => [s.key, s.value])
        ),
        operationSettings: frozen.manifest.settings,
        ...(modality === "text"
          ? {}
          : {
              request: {
                version: 2,
                manifest: frozen.manifest,
                assets: frozen.assets,
              },
              inputAssetIds: Object.values(assetMap),
            }),
      },
    })),
  };
  return {
    kind: "ready" as const,
    command,
    revision: sharedCanvasRevision([target, frozen, count]),
    modelRef,
    count,
    operation: frozen.manifest.operationId,
  };
}
