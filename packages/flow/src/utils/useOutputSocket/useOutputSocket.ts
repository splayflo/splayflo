import type { NodeSocketModality } from "@splayflo/uikit";
import { ANY_DATATYPE_SOCKET } from "@/registry/datatypeSockets.constants";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { resolveOutputDatatype } from "@/registry/resolveOutputDatatype";
import { socketForDatatype } from "@/registry/socketForDatatype";

/**
 * The socket an output draws: the one for the datatype it carries right now,
 * resolved exactly as its wires resolve it, so a socket and its wires always
 * agree. An output holding nothing (an empty reduce or coalesce) draws the
 * "any" hexagon, and its wires stay neutral.
 */
export function useOutputSocket(
  handleId: string,
  data: Record<string, unknown>
): NodeSocketModality {
  const registry = useFlowRegistry();
  return (
    socketForDatatype(resolveOutputDatatype(registry, handleId, data)) ??
    ANY_DATATYPE_SOCKET
  );
}
