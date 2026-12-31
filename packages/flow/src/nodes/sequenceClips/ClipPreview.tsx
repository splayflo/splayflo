import { useAssetUrl } from "@/nodes/image/useAssetUrl/useAssetUrl";

export function ClipPreview({
  assetId,
  label,
}: {
  assetId: string;
  label: string;
}) {
  const { src, blobPending } = useAssetUrl(assetId);
  return (
    <div className="grid h-40 w-full place-items-center rounded-media bg-muted/40">
      {src ? (
        <video
          aria-label={label}
          autoPlay
          className="nodrag nopan h-40 w-full rounded-media object-contain"
          controls
          playsInline
          preload="metadata"
          src={src}
        >
          <track
            kind="captions"
            label="Captions"
            src="data:text/vtt,WEBVTT"
            srcLang="en"
          />
        </video>
      ) : (
        <p className="text-muted-foreground text-xs">
          {blobPending ? "Loading clip…" : "Clip unavailable"}
        </p>
      )}
    </div>
  );
}
