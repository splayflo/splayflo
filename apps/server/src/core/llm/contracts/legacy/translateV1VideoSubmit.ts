import type { ContractRegistry, HostId } from "@splayflo/models";
import { translateV1MediaSubmit } from "./translateV1MediaSubmit";
export function translateV1VideoSubmit(args: {
  checkedFiles?: ReadonlyMap<
    number,
    import("@/core/llm/contracts/types").CheckedImage
  >;
  fields: unknown;
  files: readonly Blob[];
  registry: ContractRegistry;
  defaultHost: HostId;
}) {
  return translateV1MediaSubmit({ ...args, modality: "video" });
}
