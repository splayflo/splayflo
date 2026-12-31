import { readInputIntent } from "./readInputIntent";

/** A generate node sets aside a wire into its Inputs socket whose role is Exclude. */
export function isExcludedLlmInput(
  inputHandle: string
): (edge: { targetHandle?: string | null; data?: unknown }) => boolean {
  return (edge) =>
    edge.targetHandle === inputHandle &&
    readInputIntent(edge.data).kind === "excluded";
}
