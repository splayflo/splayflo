import type { ReferenceImage } from "./types";

export function ReferenceThumbnail({
  reference,
}: {
  reference: ReferenceImage;
}) {
  return (
    <img
      alt=""
      className="size-6 shrink-0 rounded object-cover"
      height={24}
      src={reference.src}
      width={24}
    />
  );
}
