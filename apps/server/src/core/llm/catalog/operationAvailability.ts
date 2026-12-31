import type { HostId, OperationAvailability } from "@splayflo/models";
import { checkAccess } from "@/core/auth/checkAccess";
import type { Person } from "@/core/auth/types";
import { isHostConfigured } from "@/core/llm/isHostConfigured";
import type { ProviderId } from "@/core/llm/provider";

/**
 * Whether this request could run an approved operation right now. Approval is
 * decided elsewhere and is never inferred from the answer. A mock request runs
 * the real contract's admission and swaps only the network call, so it needs no
 * host key; a mock-only account may run nothing else.
 */
export function operationAvailability(input: {
  host: HostId;
  /** The mode chosen by the caller, independent of server configuration. */
  mock: boolean;
  route?: { ok: true; provider: ProviderId } | { ok: false };
  person: Person | undefined;
}): OperationAvailability {
  if (
    input.person &&
    !checkAccess(input.person, {
      kind: "generate",
      mock: input.mock,
    })
  ) {
    return { state: "unavailable", reason: "person-denied" };
  }
  // A local server can resolve any model to its sample adapter. Advertising
  // that as live would make the editor and agent prepare the wrong request.
  if (!input.mock && input.route?.ok && input.route.provider === "mock") {
    return { state: "unavailable", reason: "route-unavailable" };
  }
  const available =
    input.route?.ok ?? (input.mock || isHostConfigured(input.host));
  if (!available) {
    return { state: "unavailable", reason: "host-unconfigured" };
  }
  return { state: "available" };
}
