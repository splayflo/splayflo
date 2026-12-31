import { Button } from "@splayflo/uikit";
import { Box } from "@splayflo/uikit/icons";
import * as React from "react";
import { cn } from "@/utils/cn";
import { OBJECT3D_FILE_ACCEPT, OBJECT3D_MESSAGES } from "./constants";

/**
 * Where a file goes before the card holds one: a drop, or Pick file. The drop
 * is the card's own, so the canvas does not import the file a second time.
 */
export function Object3dDropzone({
  storing,
  disabled,
  onFile,
}: {
  storing: boolean;
  /** A reader tab takes no file. */
  disabled: boolean;
  onFile: (file: File) => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = React.useState(false);
  const take = (files: FileList | null | undefined) => {
    const file = files?.[0];
    if (file !== undefined && !disabled && !storing) {
      onFile(file);
    }
  };
  return (
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: drop is a passive event; the section holds the picker button
    <section
      aria-label="3D model dropzone"
      className={cn(
        "nodrag nopan flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-md border border-border border-dashed p-3 text-center",
        dragActive && "border-primary bg-primary/5"
      )}
      data-slot="object3d-dropzone"
      onDragLeave={() => setDragActive(false)}
      onDragOver={(event) => {
        event.preventDefault();
        // As the media card's dropzone: without this the canvas's own
        // dragover answers "none" for a card that is not a media node, and
        // the browser never fires the drop below.
        event.stopPropagation();
        setDragActive(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setDragActive(false);
        take(event.dataTransfer?.files);
      }}
    >
      {storing ? (
        <p className="text-muted-foreground text-xs">
          {OBJECT3D_MESSAGES.storing}
        </p>
      ) : (
        <>
          <p className="text-muted-foreground text-xs">
            {OBJECT3D_MESSAGES.dropHint}
          </p>
          <Button
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            size="sm"
            variant="outline"
          >
            <Box aria-hidden className="size-4" />
            {OBJECT3D_MESSAGES.pick}
          </Button>
        </>
      )}
      <input
        accept={OBJECT3D_FILE_ACCEPT}
        aria-label={OBJECT3D_MESSAGES.pick}
        className="hidden"
        onChange={(event) => {
          take(event.target.files);
          event.target.value = "";
        }}
        ref={inputRef}
        type="file"
      />
    </section>
  );
}
