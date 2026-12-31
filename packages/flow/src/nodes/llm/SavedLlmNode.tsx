import {
  ExpandableTextarea,
  ExpandBlock,
  Node,
  VersionPicker,
} from "@splayflo/uikit";
import { useNodeConnections, useNodesData } from "@xyflow/react";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { toMediaRef } from "@/assets/toMediaRef";
import { useSavedNodeHistory } from "@/editor/useSavedNodeHistory/useSavedNodeHistory";
import { effectiveLlmVersionMedia } from "@/llmHistory/effectiveLlmVersionMedia";
import { SequenceClipOutput } from "@/nodes/sequenceClips/SequenceClipOutput";
import {
  CHAT_SEQUENCE_OUT,
  PAIR_OUT,
  VIDEO_CLIPS_OUT,
} from "@/nodes/sequences/constants";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { isRecord } from "@/utils/isRecord";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useOutputSocket } from "@/utils/useOutputSocket/useOutputSocket";
import type { LlmNodeRuntimeProps } from "./LlmNode";
import { readModelRef } from "./readModelRef";
import { readGeneratorSequence } from "./sequence/readGeneratorSequence";
import { audioDirectionKey, readAudioDirection } from "./sunoDrafts";
import type { LlmNodeConfig } from "./types";
import { versionDetailsFor } from "./versionDetailsFor";

export function SavedLlmNode({
  id,
  data,
  config,
}: LlmNodeRuntimeProps & { config: LlmNodeConfig<Record<string, unknown>> }) {
  const { handles } = config;
  const read = useSavedNodeHistory("llm", id);
  const history = read?.kind === "present" ? read.value : null;
  const [inspectedId, setInspectedId] = React.useState<string | number | null>(
    null
  );
  const selectedId = inspectedId ?? history?.selectedVersionId;
  const version =
    history?.versions.find((entry) => entry.id === selectedId) ?? null;
  const versions = (history?.versions ?? []).map((entry, index) => ({
    id: entry.id,
    displayId: entry.number,
    timestamp: new Date(entry.finishedAt).toLocaleString(),
    tag: index === 0 ? "Latest" : undefined,
    details: versionDetailsFor(entry),
  }));
  const viewingSavedCursor =
    inspectedId === null || inspectedId === history?.selectedVersionId;
  const savedMedia =
    effectiveLlmVersionMedia(version, data.audioTakeChoices) ??
    (read !== null && viewingSavedCursor
      ? toMediaRef(data.media ?? data.image)
      : undefined);
  const media = savedMedia?.kind === "model" ? undefined : savedMedia;
  const modelRef = readModelRef(data);
  const directionKey =
    config.modality === "audio" ? audioDirectionKey(modelRef) : "userPrompt";
  const directionLabel =
    directionKey === "sunoMusicStyle"
      ? "Style"
      : directionKey === "sunoSoundsDescription"
        ? "Description"
        : "User";
  const legacySettings = isRecord(data.settings) ? data.settings : null;
  const settings =
    directionKey === "sunoMusicStyle"
      ? (data.sunoMusicSettings ?? legacySettings?.sunoMusic)
      : directionKey === "sunoSoundsDescription"
        ? (data.sunoSoundsSettings ?? legacySettings?.sunoSounds)
        : legacySettings;
  const output = useOutputSocket(handles.out, data);
  const usedInputs = useNodeConnections({
    handleId: handles.input,
    handleType: "target",
  });
  const sequenceSource = config.sequence
    ? config.modality === "video"
      ? PAIR_OUT
      : CHAT_SEQUENCE_OUT
    : undefined;
  const clipsWired =
    useNodeConnections({ handleType: "source", handleId: VIDEO_CLIPS_OUT })
      .length > 0;
  const source = useNodesData(
    usedInputs.find((wire) => wire.sourceHandle === sequenceSource)?.source ??
      ""
  );
  const sequence = readGeneratorSequence(
    handles.input,
    sequenceSource,
    id,
    source ? [source] : [],
    usedInputs,
    data.sequencePairPrompts
  );
  return (
    <Node className="w-96" state={media || version ? "complete" : "idle"}>
      <Node.Header>
        <Node.Status
          hint={typeof data.helpText === "string" ? data.helpText : undefined}
        />
        <Node.Title
          kind={config.title}
          name={typeof data.name === "string" ? data.name : undefined}
        />
      </Node.Header>
      <Node.Section>
        <Node.Row
          binding="inline"
          handleId={handles.model}
          isConnectable={false}
          label="Model"
          shape="circle"
          subtype="text"
        >
          <span className="break-all font-mono text-sm">
            {readModelRef(data)}
          </span>
        </Node.Row>
        <Node.Row
          binding="wired"
          handleId={handles.input}
          isConnectable={false}
          label="Inputs"
          shape="hexagon"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: usedInputs.length > 0,
          })}
          subtype="polymorphic"
        />
      </Node.Section>
      <Node.Section>
        <Node.SectionTitle>Prompts</Node.SectionTitle>
        <Node.Row
          binding="inline"
          handleId={handles.system}
          isConnectable={false}
          label="Context"
          shape="circle"
          subtype="text"
        >
          <ExpandableTextarea
            autoGrow
            className="nopan nowheel"
            label="Context"
            readOnly
            value={
              typeof data.systemPrompt === "string" ? data.systemPrompt : ""
            }
          />
        </Node.Row>
        <Node.Row
          binding="inline"
          handleId={handles.user}
          isConnectable={false}
          label={directionLabel}
          {...DATATYPE_SOCKETS.markdown}
        >
          <ExpandableTextarea
            autoGrow
            className="nopan nowheel"
            label={directionLabel}
            readOnly
            value={
              config.modality === "audio"
                ? readAudioDirection(data, modelRef)
                : typeof data.userPrompt === "string"
                  ? data.userPrompt
                  : ""
            }
          />
        </Node.Row>
      </Node.Section>
      {isRecord(settings) && Object.keys(settings).length > 0 ? (
        <Node.Section>
          <Node.SectionTitle>Settings</Node.SectionTitle>
          <pre className="whitespace-pre-wrap break-words font-mono text-sm">
            {JSON.stringify(settings, null, 2)}
          </pre>
        </Node.Section>
      ) : null}
      {sequence && (
        <Node.Section>
          <Node.SectionTitle>
            {sequence.kind === "pair" ? "Frame pairs" : "Prompts"}
          </Node.SectionTitle>
          {sequence.error ??
            sequence.rows.map((row) => (
              <p className="text-xs" key={row.key}>
                {row.label}
              </p>
            ))}
        </Node.Section>
      )}
      {version?.text ? (
        <Node.Section>
          <Node.SectionTitle>Result</Node.SectionTitle>
          <ExpandableTextarea
            autoGrow
            className="nopan nowheel"
            label="Result"
            readOnly
            value={version.text}
          />
        </Node.Section>
      ) : null}
      <AnimatePresence initial={false}>
        {read?.kind === "unreadable" ? (
          <ExpandBlock key="unreadable-history">
            <Node.Section>
              <Node.StatusPanel tone="warning">{read.reason}</Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <Node.Section>
        <Node.OutputRow
          {...output}
          handleId={handles.out}
          isConnectable={false}
          label="Output"
        />
        {sequenceSource === PAIR_OUT && (sequence || clipsWired) && (
          <SequenceClipOutput
            data={data}
            history={history}
            nodeId={id}
            pairs={sequence?.pairs ?? []}
            readOnly
          />
        )}
      </Node.Section>
      <AnimatePresence initial={false}>
        {versions.length > 0 || media ? (
          <ExpandBlock key="saved-history">
            <Node.Footer className="justify-between">
              {versions.length > 0 ? (
                <VersionPicker
                  onChange={setInspectedId}
                  value={version?.id ?? versions[0]?.id ?? ""}
                  versions={versions}
                />
              ) : null}
              {media ? (
                <Node.Action
                  onClick={() => config.onInspectSavedMedia?.(media)}
                  shape="text"
                >
                  Preview saved media
                </Node.Action>
              ) : null}
            </Node.Footer>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
    </Node>
  );
}
