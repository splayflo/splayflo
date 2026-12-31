import { canonicalizeJson } from "./canonicalizeJson";
import { normalizeContractSets } from "./normalizeContractSets";
import type { OperationContract, RoutingIssue } from "./types";
import { isOperationContract } from "./validation/isOperationContract";

export function validateOperationContract(
  value: unknown
):
  | { ok: true; contract: OperationContract }
  | { ok: false; issues: readonly RoutingIssue[] } {
  try {
    canonicalizeJson(value);
    if (isOperationContract(value)) {
      return { ok: true, contract: normalizeContractSets(value) };
    }
  } catch (error) {
    return {
      ok: false,
      issues: [
        {
          code: "operation_unapproved",
          inputKeys: [],
          message: `Invalid contract JSON or declaration sets: ${error instanceof Error ? error.message : "unknown error"}`,
        },
      ],
    };
  }
  return {
    ok: false,
    issues: [
      {
        code: "operation_unapproved",
        inputKeys: [],
        message:
          "Invalid operation declaration: check identity, versions, closed fields, strategy/input/text compatibility, scoped constraints, settings/defaults, codec/route/output bindings and review evidence",
      },
    ],
  };
}
