import {
  approvedFallbackModels,
  type ContractRegistry,
  createContractRegistry,
  type HostedModelContract,
  type ModelSummary,
  REVIEWED_CONTRACTS,
} from "@splayflo/models";

export type CatalogGrant = {
  registry: ContractRegistry;
  records: readonly HostedModelContract[];
  /** Display rows of the approved records, for hosts discovery did not answer. */
  fallback: readonly ModelSummary[];
};

const reviewed: Promise<CatalogGrant> = createContractRegistry(
  REVIEWED_CONTRACTS
).then((registry) => ({
  registry,
  records: REVIEWED_CONTRACTS,
  fallback: approvedFallbackModels(REVIEWED_CONTRACTS),
}));

/**
 * The records a request may be served and, after activation, admitted against.
 * One reviewed registry serves every identity and every mode; who may run a
 * paid call is decided by access checks, not by a different grant.
 */
export function catalogGrant(): Promise<CatalogGrant> {
  return reviewed;
}
