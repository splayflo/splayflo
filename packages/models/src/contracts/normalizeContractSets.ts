import { normalizeContractSet } from "./normalizeContractSet";
import type { OperationContract } from "./types";

export function normalizeContractSets(
  contract: OperationContract
): OperationContract {
  const normalized = structuredClone(contract);
  const modalities = normalizeContractSet(
    normalized.selectionPolicy.outputs.map((output) => output.modality)
  );
  normalized.selectionPolicy = {
    outputs: [...normalized.selectionPolicy.outputs].sort(
      (a, b) => modalities.indexOf(a.modality) - modalities.indexOf(b.modality)
    ),
  };
  const profiles = normalizeContractSet(
    normalized.profileRefs.map((profile) => profile.id)
  );
  normalized.profileRefs = [...normalized.profileRefs].sort(
    (a, b) => profiles.indexOf(a.id) - profiles.indexOf(b.id)
  );
  for (const domain of Object.values(normalized.settings)) {
    domain.allowedOrigins = normalizeContractSet(domain.allowedOrigins);
    if (domain.values) {
      domain.values = normalizeContractSet(domain.values);
    }
  }
  for (const role of [
    "sourceVideo",
    "referenceVideos",
    "sourceImage",
    "references",
    "firstFrame",
    "lastFrame",
    "messageImages",
    "keyframes",
  ] satisfies readonly (keyof OperationContract["constraints"])[]) {
    const constraint = normalized.constraints[role];
    if (!constraint) {
      continue;
    }
    for (const scope of [
      constraint.provider,
      constraint.host,
      constraint.application,
    ]) {
      if (scope?.mimeTypes?.kind === "known") {
        scope.mimeTypes = {
          kind: "known",
          value: normalizeContractSet(scope.mimeTypes.value),
        };
      }
    }
  }
  if (normalized.routePolicy.kind === "reviewed-set") {
    normalized.routePolicy.providers = normalizeContractSet(
      normalized.routePolicy.providers
    );
    normalizeContractSet(normalized.routePolicy.fallbackOrder);
  }
  for (const conversion of normalized.binding.conversions) {
    conversion.roles = normalizeContractSet(conversion.roles);
  }
  return normalized;
}
