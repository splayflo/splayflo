import { REVIEWED_CONTRACTS } from "./reviewedContracts";

/**
 * The canvas node kind that runs a granted model, when it has a node of its
 * own. The Generate node offers only models this answers `undefined` for.
 */
export function contractNodeKind(modelRef: string): string | undefined {
  return REVIEWED_CONTRACTS.find((record) => record.modelRef === modelRef)
    ?.node;
}
