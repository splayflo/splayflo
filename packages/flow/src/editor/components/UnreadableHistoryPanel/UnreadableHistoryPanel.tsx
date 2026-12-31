import { Node } from "@splayflo/uikit";
import * as React from "react";
import {
  CANCEL_LABEL,
  CONFIRM_START_NEW_HISTORY_LABEL,
  HISTORY_UNREADABLE_BODY,
  HISTORY_UNREADABLE_TITLE,
  START_NEW_HISTORY_LABEL,
} from "./constants";

type UnreadableHistoryPanelProps = {
  /** Why storage could not read the history. */
  reason: string;
  /** Deletes the unreadable history and opens an empty one. */
  onStartNew: () => Promise<void>;
};

/**
 * Shown in a node whose stored history could not be read (D12). Nothing
 * writes that history until the person starts a new one, which takes a
 * second click: it deletes the versions that could not be read.
 */
export function UnreadableHistoryPanel({
  reason,
  onStartNew,
}: UnreadableHistoryPanelProps) {
  const [confirming, setConfirming] = React.useState(false);
  const [starting, setStarting] = React.useState(false);

  const start = async () => {
    setStarting(true);
    try {
      await onStartNew();
    } finally {
      setStarting(false);
      setConfirming(false);
    }
  };

  return (
    <Node.StatusPanel tone="danger">
      <span className="block font-medium">{HISTORY_UNREADABLE_TITLE}</span>
      <span className="mt-1 block">{HISTORY_UNREADABLE_BODY}</span>
      <span className="mt-1 block text-xs">{reason}</span>
      <span className="mt-2 flex gap-2">
        {confirming ? (
          <>
            <Node.Action
              disabled={starting}
              onClick={start}
              shape="text"
              tone="inherit"
            >
              {CONFIRM_START_NEW_HISTORY_LABEL}
            </Node.Action>
            <Node.Action
              disabled={starting}
              onClick={() => setConfirming(false)}
              shape="text"
              tone="inherit"
            >
              {CANCEL_LABEL}
            </Node.Action>
          </>
        ) : (
          <Node.Action
            onClick={() => setConfirming(true)}
            shape="text"
            tone="inherit"
          >
            {START_NEW_HISTORY_LABEL}
          </Node.Action>
        )}
      </span>
    </Node.StatusPanel>
  );
}
