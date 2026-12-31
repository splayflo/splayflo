import type { NodeSocketModality } from "@splayflo/uikit";
import { DATATYPE_SOCKETS } from "./datatypeSockets.constants";

/** The socket a datatype is drawn with, or undefined for one with none. */
export function socketForDatatype(
  datatype: string | undefined
): NodeSocketModality | undefined {
  return Object.entries(DATATYPE_SOCKETS).find(
    ([name]) => name === datatype
  )?.[1];
}
