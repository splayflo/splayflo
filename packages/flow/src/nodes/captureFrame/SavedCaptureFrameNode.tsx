import { ExpandBlock, Node, VersionPicker } from "@splayflo/uikit";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import type { MediaRef } from "@/assets/types";
import { useSavedNodeHistory } from "@/editor/useSavedNodeHistory/useSavedNodeHistory";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { captureVersionOptions } from "./captureVersionOptions";
import {
  CAPTURE_FRAME_IN,
  CAPTURE_FRAME_OUT,
  CAPTURE_FRAME_TITLE,
} from "./constants";

export function SavedCaptureFrameNode({
  id,
  data,
  inspect,
}: {
  id: string;
  data: Record<string, unknown>;
  inspect: (ref: MediaRef) => void;
}) {
  const read = useSavedNodeHistory("llm", id);
  const history = read?.kind === "present" ? read.value : undefined;
  const [inspected, setInspected] = React.useState<string | number>();
  const selected = history?.versions.find(
    (entry) => entry.id === (inspected ?? history.selectedVersionId)
  );
  const media = selected?.media;
  const versions = captureVersionOptions(history?.versions ?? []);
  return (
    <Node
      className="w-80"
      state={history?.selectedVersionId ? "complete" : "idle"}
    >
      <Node.Header>
        <Node.Status />
        <Node.Title
          kind={CAPTURE_FRAME_TITLE}
          name={typeof data.name === "string" ? data.name : undefined}
        />
      </Node.Header>
      <Node.Section>
        <Node.Row
          {...DATATYPE_SOCKETS.video}
          binding="wired"
          handleId={CAPTURE_FRAME_IN}
          isConnectable={false}
          label="Video"
        />
        <Node.OutputRow
          {...DATATYPE_SOCKETS.image}
          handleId={CAPTURE_FRAME_OUT}
          isConnectable={false}
          label="Image"
        />
        <AnimatePresence initial={false}>
          {read?.kind === "unreadable" && (
            <ExpandBlock key="unreadable-history">
              <Node.StatusPanel tone="warning">{read.reason}</Node.StatusPanel>
            </ExpandBlock>
          )}
        </AnimatePresence>
      </Node.Section>
      <AnimatePresence initial={false}>
        {versions.length > 0 && (
          <ExpandBlock key="saved-versions">
            <Node.Footer>
              <VersionPicker
                onChange={setInspected}
                value={selected?.id ?? ""}
                versions={versions}
              />
              {media?.kind === "image" && (
                <Node.Action onClick={() => inspect(media)} shape="text">
                  Preview saved media
                </Node.Action>
              )}
            </Node.Footer>
          </ExpandBlock>
        )}
      </AnimatePresence>
    </Node>
  );
}
