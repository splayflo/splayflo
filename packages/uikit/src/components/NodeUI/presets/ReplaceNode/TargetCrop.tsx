import type { Region, ReplaceSourceImage } from "./types";

export function TargetCrop({
  region,
  source,
}: {
  region: Region;
  source: ReplaceSourceImage;
}) {
  const size = Math.max(region.width, region.height) + 24;
  const x = Math.min(
    Math.max(
      region.x + (region.width - size) / 2,
      Math.min(0, source.width - size)
    ),
    Math.max(0, source.width - size)
  );
  const y = Math.min(
    Math.max(
      region.y + (region.height - size) / 2,
      Math.min(0, source.height - size)
    ),
    Math.max(0, source.height - size)
  );

  return (
    <svg
      aria-label={`${region.name} in the source image`}
      className="size-6 shrink-0 rounded"
      role="img"
      viewBox={`${x} ${y} ${size} ${size}`}
    >
      <image height={source.height} href={source.src} width={source.width} />
    </svg>
  );
}
