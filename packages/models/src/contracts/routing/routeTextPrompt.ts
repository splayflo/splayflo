import type {
  RoutingOperation,
  RoutingRequest,
} from "@splayflo/models/contracts/types";
import { routeMessageContent } from "./routeMessageContent";

/** Text-only prompt composition shares conservation checks, never image routing. */
export function routeTextPrompt(
  request: RoutingRequest,
  operation: RoutingOperation
) {
  return routeMessageContent(request, operation);
}
