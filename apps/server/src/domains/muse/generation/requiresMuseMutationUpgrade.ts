import {
  GENERATION_PROTOCOL,
  type GenerationCapability,
  MUSE_PROTOCOL_HEADER,
} from "@splayflo/wire";

/** Called after session authorization on routes that can change Muse state. */
export function requiresMuseMutationUpgrade(
  capability: GenerationCapability | undefined,
  { headers }: Request
): boolean {
  return (
    (capability?.mode === "server" ||
      capability?.minimumMutationProtocol === GENERATION_PROTOCOL) &&
    headers.get(MUSE_PROTOCOL_HEADER) !== String(GENERATION_PROTOCOL)
  );
}
