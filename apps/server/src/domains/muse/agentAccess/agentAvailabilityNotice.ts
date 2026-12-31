import type { OperationAvailability } from "@splayflo/models";
import type { MuseAction } from "@splayflo/models/contracts/routing/supportsMuseAction";

type Reason =
  | Extract<OperationAvailability, { state: "unavailable" }>["reason"]
  | "off"
  | "invalid"
  | "model-unavailable"
  | "catalog-unavailable";

/** Describe a new request only. Existing runs keep their original receipts. */
export function agentAvailabilityNotice(
  reason: Reason,
  model?: string,
  action?: MuseAction
) {
  const message = {
    off: "Disabled by the Muse owner. Ask the owner to enable this action in provider setup.",
    invalid:
      "No compatible model is configured. Ask the Muse owner to choose a reviewed operation in provider setup.",
    "host-unconfigured":
      "This provider is missing from server setup. Ask the Muse owner to configure it.",
    "person-denied":
      "Execution is not allowed in this mode. Ask the owner to check account and agent permissions.",
    "route-unavailable":
      "This operation cannot run in this mode. Ask the owner to check server support and refresh model_catalog.",
    "model-unavailable":
      "No compatible operation matches this model. Check model_catalog and get approval before changing the selection.",
    "catalog-unavailable":
      "The model catalog is temporarily unavailable. Refresh model_catalog before preparing another request.",
  }[reason];
  const manual =
    action &&
    {
      nameText: "Rename the card manually.",
      nameImage: "Rename the card manually.",
      findObjects: "Draw regions manually in Replace.",
      replace: "Keep the marked regions for later.",
    }[action];
  return {
    reason,
    message: manual ? `${message} ${manual}` : message,
    ...(model ? { model } : {}),
  };
}
