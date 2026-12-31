import { Node } from "@splayflo/uikit";
import * as React from "react";
import {
  CANCEL_TAKE_OVER_LABEL,
  CONFIRM_TAKE_OVER_LABEL,
  TAKE_OVER_BODY,
  TAKE_OVER_LABEL,
  TAKE_OVER_NOTICES_BODY,
  TAKE_OVER_NOTICES_TITLE,
  TAKE_OVER_TITLE,
} from "./constants";

type TakeOverPanelProps = {
  /** Writes this device's id into the batch, and drives it from here. */
  onTakeOver: () => Promise<void>;
  /**
   * The batch is still open: another device runs its jobs. False for a
   * finished batch whose notices it holds, which nothing writes again, so its
   * device may well be in use.
   */
  running: boolean;
};

/**
 * Shown in a node whose jobs another device drives, once that device has
 * gone quiet for `TAKE_OVER_AFTER_MS`, or whose finished batch another device
 * holds notices of for that long (sync spec §10, "Take over"). Taking over
 * moves them to this device, so it takes a second click.
 */
export function TakeOverPanel({ onTakeOver, running }: TakeOverPanelProps) {
  const [confirming, setConfirming] = React.useState(false);
  const [taking, setTaking] = React.useState(false);

  const take = async () => {
    setTaking(true);
    try {
      await onTakeOver();
    } finally {
      setTaking(false);
      setConfirming(false);
    }
  };

  return (
    <Node.StatusPanel tone="warning">
      <span className="block font-medium">
        {running ? TAKE_OVER_TITLE : TAKE_OVER_NOTICES_TITLE}
      </span>
      <span className="mt-1 block">
        {running ? TAKE_OVER_BODY : TAKE_OVER_NOTICES_BODY}
      </span>
      <span className="mt-2 flex gap-2">
        {confirming ? (
          <>
            <Node.Action
              disabled={taking}
              onClick={take}
              shape="text"
              tone="inherit"
            >
              {CONFIRM_TAKE_OVER_LABEL}
            </Node.Action>
            <Node.Action
              disabled={taking}
              onClick={() => setConfirming(false)}
              shape="text"
              tone="inherit"
            >
              {CANCEL_TAKE_OVER_LABEL}
            </Node.Action>
          </>
        ) : (
          <Node.Action
            onClick={() => setConfirming(true)}
            shape="text"
            tone="inherit"
          >
            {TAKE_OVER_LABEL}
          </Node.Action>
        )}
      </span>
    </Node.StatusPanel>
  );
}
