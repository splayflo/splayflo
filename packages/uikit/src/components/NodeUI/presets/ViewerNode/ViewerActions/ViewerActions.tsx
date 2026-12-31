import * as React from "react";
import { Check, Copy, Download } from "@/icons";
import { Node } from "../../../Node";
import { triggerDownload } from "../utils/triggerDownload";
import { copyImageToClipboard } from "./copyImageToClipboard";
import { resolveViewerActions } from "./resolveViewerActions";
import { useCopiedFeedback } from "./useCopiedFeedback";

export type ViewerActionsProps = {
  datatype: string | null;
  value: unknown;
};

/** Renders the header actions supported by a viewer payload. */
export function ViewerActions({ datatype, value }: ViewerActionsProps) {
  const actions = React.useMemo(
    () => resolveViewerActions(datatype, value),
    [datatype, value]
  );
  const { copied, flagCopied } = useCopiedFeedback();

  const { copyText, copyImageSrc, download } = actions;
  const supportsCopy =
    datatype === "text" ||
    datatype === "markdown" ||
    datatype === "json" ||
    datatype === "image";
  const supportsDownload =
    datatype === "image" || datatype === "audio" || datatype === "video";
  const canCopy =
    typeof navigator !== "undefined" &&
    navigator.clipboard !== undefined &&
    (copyText !== undefined ||
      copyImageSrc !== undefined ||
      (value === undefined && supportsCopy));
  const canDownload =
    download !== undefined || (value === undefined && supportsDownload);

  const handleCopy = React.useCallback(async () => {
    if (copyText !== undefined) {
      try {
        await navigator.clipboard.writeText(copyText);
        flagCopied();
      } catch {
        // Clipboard access can be denied outside a user-granted browser context.
      }
      return;
    }

    if (
      copyImageSrc !== undefined &&
      (await copyImageToClipboard(copyImageSrc))
    ) {
      flagCopied();
    }
  }, [copyImageSrc, copyText, flagCopied]);

  if (!(canCopy || canDownload)) {
    return null;
  }

  return (
    <>
      {canCopy ? (
        <Node.Action
          aria-label="Copy content"
          disabled={value === undefined}
          onClick={handleCopy}
        >
          {copied ? <Check /> : <Copy />}
        </Node.Action>
      ) : null}
      {canDownload ? (
        <Node.Action
          aria-label="Download content"
          disabled={value === undefined}
          onClick={() => {
            if (download !== undefined) {
              triggerDownload(download.src, download.filename);
            }
          }}
        >
          <Download />
        </Node.Action>
      ) : null}
    </>
  );
}
