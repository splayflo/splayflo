import * as React from "react";
import { triggerDownload } from "../../utils/triggerDownload";
import { encodeSvgDataUrl } from "./encodeSvgDataUrl";

export type SvgBlockProps = {
  source: string;
};

/**
 * Renders model-authored SVG as a passive `<img>` data URL. That context is the
 * security boundary: scripts don't run, external subresources don't load, and
 * the markup can't reach the host document. Never swap this for inline markup.
 */
export function SvgBlock({ source }: SvgBlockProps): React.ReactNode {
  const [failed, setFailed] = React.useState(false);
  const dataUrl = React.useMemo(() => encodeSvgDataUrl(source), [source]);

  React.useEffect(() => {
    setFailed(false);
  }, [source]);

  const handleDownload = React.useCallback(() => {
    const url = URL.createObjectURL(
      new Blob([source], { type: "image/svg+xml" })
    );
    triggerDownload(url, "viewer-image.svg");
    URL.revokeObjectURL(url);
  }, [source]);

  return (
    <div className="group relative" data-slot="viewer-svg">
      {failed ? (
        <pre
          className="overflow-x-auto rounded-md bg-glass-inset-bg p-2 font-mono text-xs"
          data-slot="viewer-svg-fallback"
        >
          {source}
        </pre>
      ) : (
        <>
          {/* The source determines its intrinsic dimensions; this handler only detects decode failure. */}
          {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: Image errors are not user interactions. */}
          {/* biome-ignore lint/correctness/useImageSize: Untrusted SVG dimensions are unknown until decoded. */}
          <img
            alt="Rendered SVG"
            className="max-h-96 w-full rounded object-contain"
            onError={() => setFailed(true)}
            src={dataUrl}
          />
        </>
      )}
      <div className="absolute top-1 right-1 flex gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button
          aria-label="Copy SVG source"
          className="rounded bg-glass-inset-bg p-1 text-muted-foreground hover:text-foreground"
          onClick={() => navigator.clipboard.writeText(source)}
          type="button"
        >
          Copy
        </button>
        <button
          aria-label="Download SVG"
          className="rounded bg-glass-inset-bg p-1 text-muted-foreground hover:text-foreground"
          onClick={handleDownload}
          type="button"
        >
          Download
        </button>
      </div>
    </div>
  );
}
