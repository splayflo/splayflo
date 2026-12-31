import * as React from "react";
import { FolderOpen } from "@/icons";
import { IconButton } from "../../../Button/IconButton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../../../Tooltip";
import type { TextEditorNodeOpenFileProps } from "./TextEditorNode.types";

/** Footer control that picks one text file for the editor to load. */
export function OpenFileButton({
  accept,
  disabled,
  disabledReason,
  onFile,
}: TextEditorNodeOpenFileProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);

  return (
    <>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex">
              <IconButton
                aria-description={disabledReason}
                disabled={disabled}
                icon={FolderOpen}
                label="Open file"
                onClick={() => inputRef.current?.click()}
                size="xs"
                variant="outline"
              />
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {disabledReason ?? "Open a text file as a new version"}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <input
        accept={accept}
        aria-label="Choose text file"
        className="hidden"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Reset first, so picking the same file again still fires a change.
          event.target.value = "";
          if (file && !disabled) {
            onFile(file);
          }
        }}
        ref={inputRef}
        type="file"
      />
    </>
  );
}
