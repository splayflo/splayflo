import { Node, TextEditorNode } from "@splayflo/uikit";
import { useNodeConnections } from "@xyflow/react";
import * as React from "react";
import { useSavedNodeHistory } from "@/editor/useSavedNodeHistory/useSavedNodeHistory";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { socketStateForRow } from "@/utils/socketStateForRow";
import type { TextEditorFlowNodeProps } from "./TextEditorFlowNode";
import { getTextEditorNodeState } from "./textEditorNodeDefinition";
import { versionOriginLabel } from "./versionOriginLabel/versionOriginLabel";

export function SavedTextEditorNode({
  id,
  data,
  config: { handles },
}: TextEditorFlowNodeProps) {
  const read = useSavedNodeHistory("textEditor", id);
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
    timestamp: new Date(entry.createdAt).toLocaleString(),
    tag: index === 0 ? "Latest" : undefined,
    label: versionOriginLabel(entry.origin, []),
  }));
  const value =
    version?.markdown ?? (typeof data.value === "string" ? data.value : "");
  const imports = useNodeConnections({
    handleId: handles.input,
    handleType: "target",
  });
  const outputs = useNodeConnections({
    handleId: handles.out,
    handleType: "source",
  });
  return (
    <TextEditorNode
      hint={typeof data.helpText === "string" ? data.helpText : undefined}
      history={{
        versions,
        disabled: false,
        selectedId: version?.id ?? versions[0]?.id ?? null,
        onSelect: setInspectedId,
      }}
      importControl={{
        handleId: handles.input,
        socketState: socketStateForRow({
          isRunning: false,
          isWired: imports.length > 0,
        }),
        refreshVisible: false,
        refreshDisabled: true,
        refreshDisabledReason: "",
      }}
      naming={{
        kind: "Text Editor",
        name: typeof data.name === "string" ? data.name : undefined,
      }}
      readOnly
      state={getTextEditorNodeState(value)}
      title="Text Editor"
      value={value}
    >
      {read?.kind === "unreadable" ? (
        <Node.StatusPanel tone="warning">{read.reason}</Node.StatusPanel>
      ) : null}
      <Node.OutputRow
        {...DATATYPE_SOCKETS.markdown}
        handleId={handles.out}
        isConnectable={false}
        label="Markdown"
        socketState={socketStateForRow({
          isRunning: false,
          isWired: outputs.length > 0,
        })}
      />
    </TextEditorNode>
  );
}
